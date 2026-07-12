import { getCollection, saveDocument, updateDocument, generateUUID } from './db.js';
import { logAction, createNotification } from './logService.js';

export const auditService = {
  async getAudits() {
    const audits = await getCollection('audits');
    const departments = await getCollection('departments');
    return audits.map(aud => {
      const dept = aud.departmentId ? departments.find(d => d.id === aud.departmentId) : null;
      return {
        ...aud,
        departmentName: dept ? dept.name : 'All Departments'
      };
    });
  },

  async createAuditCycle(name, departmentId, categoryId, location, startDate, endDate, auditorIds = []) {
    const assets = await getCollection('assets');
    const users = await getCollection('users');
    const auditId = generateUUID('aud');

    const newAudit = {
      id: auditId,
      name,
      departmentId: departmentId || null,
      categoryId: categoryId || null,
      location: location || '',
      startDate,
      endDate,
      auditorIds,
      status: 'Active', // Active, Closed
      createdAt: new Date().toISOString(),
      closedAt: null,
      discrepancies: []
    };

    // Auto-populate cycle items based on scope
    let scopedAssets = assets;
    if (departmentId) {
      scopedAssets = scopedAssets.filter(a => a.departmentId === departmentId);
    }
    if (categoryId) {
      scopedAssets = scopedAssets.filter(a => a.category === categoryId);
    }
    if (location) {
      scopedAssets = scopedAssets.filter(a => a.location.toLowerCase().includes(location.toLowerCase()));
    }

    // Filter out retired/disposed assets
    scopedAssets = scopedAssets.filter(a => a.status !== 'Retired' && a.status !== 'Disposed');

    // Create item checkpoints
    const items = scopedAssets.map(asset => ({
      id: generateUUID('adi'),
      auditId,
      assetId: asset.id,
      status: 'Pending', // Pending, Verified, Missing, Damaged
      notes: '',
      updatedAt: new Date().toISOString()
    }));

    await saveDocument('audits', newAudit.id, newAudit);
    
    // Create item checkpoints individually in Firestore
    for (const item of items) {
      await saveDocument('audit_items', item.id, item);
    }
    
    const currentUser = JSON.parse(localStorage.getItem('assetflow_session') || '{}');
    logAction(currentUser.id || 'usr-1', 'AUDIT_CREATE', `Created audit cycle: ${name} with ${items.length} assets`);

    // Notify assigned auditors
    auditorIds.forEach(auditorId => {
      createNotification(auditorId, 'Assigned as Auditor', `You have been assigned as an auditor for cycle "${name}".`);
    });

    return newAudit;
  },

  async getAuditItems(auditId) {
    const auditItems = await getCollection('audit_items');
    const assets = await getCollection('assets');
    const users = await getCollection('users');
    
    const items = auditItems.filter(item => item.auditId === auditId);
    return items.map(item => {
      const asset = assets.find(a => a.id === item.assetId);
      const holder = asset && asset.allocatedTo ? users.find(u => u.id === asset.allocatedTo) : null;
      return {
        ...item,
        assetName: asset ? asset.name : 'Unknown Asset',
        assetTag: asset ? asset.tag : '',
        assetSerial: asset ? asset.serialNumber : '',
        assetCondition: asset ? asset.condition : '',
        assetLocation: asset ? asset.location : '',
        assetStatus: asset ? asset.status : '',
        holderName: holder ? holder.name : 'Unallocated'
      };
    });
  },

  async markAuditItem(auditId, assetId, status, notes = '') {
    const auditItems = await getCollection('audit_items');
    const item = auditItems.find(i => i.auditId === auditId && i.assetId === assetId);
    if (!item) throw new Error('Audit item not found');

    await updateDocument('audit_items', item.id, {
      status,
      notes,
      updatedAt: new Date().toISOString()
    });

    const currentUser = JSON.parse(localStorage.getItem('assetflow_session') || '{}');
    logAction(currentUser.id || 'usr-2', 'AUDIT_MARK_ITEM', `Marked asset ID ${assetId} as ${status} in audit ${auditId}`);
  },

  async closeAuditCycle(auditId) {
    const audits = await getCollection('audits');
    const auditItems = await getCollection('audit_items');
    const assets = await getCollection('assets');
    const users = await getCollection('users');
    
    const audit = audits.find(a => a.id === auditId);
    if (!audit) throw new Error('Audit cycle not found');
    if (audit.status === 'Closed') throw new Error('Audit cycle is already closed');

    const items = auditItems.filter(i => i.auditId === auditId);
    
    // Automatically compile discrepancies
    const discrepancies = [];
    
    for (const item of items) {
      const asset = assets.find(a => a.id === item.assetId);
      if (!asset) continue;

      if (item.status === 'Missing') {
        // CONFLICT & lifecycle update: auto update status to Lost
        await updateDocument('assets', asset.id, { status: 'Lost' });
        discrepancies.push({
          assetId: asset.id,
          tag: asset.tag,
          name: asset.name,
          issue: 'Asset is Missing/Lost',
          notes: item.notes
        });
      } else if (item.status === 'Damaged') {
        await updateDocument('assets', asset.id, { condition: 'Damaged' });
        discrepancies.push({
          assetId: asset.id,
          tag: asset.tag,
          name: asset.name,
          issue: 'Asset is Damaged',
          notes: item.notes
        });
      } else if (item.status === 'Pending') {
        discrepancies.push({
          assetId: asset.id,
          tag: asset.tag,
          name: asset.name,
          issue: 'Asset was Unverified (Skipped)',
          notes: 'No check performed'
        });
      }
    }

    await updateDocument('audits', auditId, {
      status: 'Closed',
      closedAt: new Date().toISOString(),
      discrepancies
    });

    const currentUser = JSON.parse(localStorage.getItem('assetflow_session') || '{}');
    logAction(currentUser.id || 'usr-1', 'AUDIT_CLOSE', `Closed audit cycle "${audit.name}" with ${discrepancies.length} discrepancy flags`);

    // Notify asset managers about discrepancy counts
    const managers = users.filter(u => u.role === 'Asset Manager' || u.role === 'Admin');
    managers.forEach(mgr => {
      createNotification(mgr.id, 'Audit Completed with Discrepancies', `Audit cycle "${audit.name}" has closed with ${discrepancies.length} discrepancy flags.`);
    });
  }
};
