import { getCollection, saveDocument, updateDocument, generateUUID } from './db.js';
import { logAction } from './logService.js';

export const assetService = {
  async getAssets(filters = {}) {
    const assets = await getCollection('assets');
    const departments = await getCollection('departments');
    const users = await getCollection('users');

    let results = assets.map(asset => {
      const dept = asset.departmentId ? departments.find(d => d.id === asset.departmentId) : null;
      const allocatedUser = asset.allocatedTo ? users.find(u => u.id === asset.allocatedTo) : null;
      return {
        ...asset,
        departmentName: dept ? dept.name : 'Global / Operations',
        allocatedUserName: allocatedUser ? allocatedUser.name : '',
        allocatedUserEmail: allocatedUser ? allocatedUser.email : ''
      };
    });

    if (filters.search) {
      const searchLower = filters.search.toLowerCase();
      results = results.filter(a => 
        a.name.toLowerCase().includes(searchLower) ||
        a.tag.toLowerCase().includes(searchLower) ||
        a.serialNumber.toLowerCase().includes(searchLower) ||
        a.location.toLowerCase().includes(searchLower)
      );
    }

    if (filters.category) {
      results = results.filter(a => a.category === filters.category);
    }

    if (filters.status) {
      results = results.filter(a => a.status === filters.status);
    }

    if (filters.departmentId) {
      results = results.filter(a => a.departmentId === filters.departmentId);
    }

    if (filters.sharedBookable !== undefined) {
      results = results.filter(a => a.sharedBookable === filters.sharedBookable);
    }

    return results;
  },

  async registerAsset(data) {
    const assets = await getCollection('assets');
    
    // Auto-generate asset tag (e.g., AF-0006)
    const existingTags = assets.map(a => {
      const match = a.tag.match(/AF-(\d+)/);
      return match ? parseInt(match[1], 10) : 0;
    });
    const maxNum = existingTags.length > 0 ? Math.max(...existingTags) : 0;
    const nextNum = maxNum + 1;
    const tag = `AF-${String(nextNum).padStart(4, '0')}`;

    const newAsset = {
      id: generateUUID('ast'),
      name: data.name,
      category: data.category,
      tag,
      serialNumber: data.serialNumber || `SN-${Math.random().toString(36).substring(2, 8).toUpperCase()}`,
      acquisitionDate: data.acquisitionDate || new Date().toISOString().split('T')[0],
      acquisitionCost: parseFloat(data.acquisitionCost) || 0,
      condition: data.condition || 'New',
      location: data.location || 'HQ Office',
      sharedBookable: data.sharedBookable || false,
      status: 'Available', // Initially available
      departmentId: data.departmentId || null,
      allocatedTo: null,
      expectedReturnDate: null,
      customFields: data.customFields || {}
    };

    await saveDocument('assets', newAsset.id, newAsset);

    const currentUser = JSON.parse(localStorage.getItem('assetflow_session') || '{}');
    logAction(currentUser.id || 'usr-2', 'ASSET_REGISTRATION', `Registered new asset: ${data.name} (${tag})`);
    
    return newAsset;
  },

  async updateAsset(id, updates) {
    const assets = await getCollection('assets');
    const asset = assets.find(a => a.id === id);
    if (!asset) throw new Error('Asset not found');

    // Keep tracking changes for logs
    const changes = [];
    if (updates.name && updates.name !== asset.name) changes.push(`name to ${updates.name}`);
    if (updates.condition && updates.condition !== asset.condition) changes.push(`condition to ${updates.condition}`);
    if (updates.status && updates.status !== asset.status) changes.push(`status to ${updates.status}`);
    if (updates.location && updates.location !== asset.location) changes.push(`location to ${updates.location}`);

    await updateDocument('assets', id, updates);

    const currentUser = JSON.parse(localStorage.getItem('assetflow_session') || '{}');
    if (changes.length > 0) {
      logAction(currentUser.id || 'usr-2', 'ASSET_UPDATE', `Updated asset ${asset.tag}: Changed ${changes.join(', ')}`);
    }
  },

  async getAssetHistory(assetId) {
    const allocations = await getCollection('allocations');
    const users = await getCollection('users');
    const maintenance = await getCollection('maintenance');
    const audits = await getCollection('audits');
    const auditItems = await getCollection('audit_items');
    
    const history = [];

    // 1. Resolve allocations
    const assetAllocations = allocations.filter(a => a.assetId === assetId);
    assetAllocations.forEach(alc => {
      const user = users.find(u => u.id === alc.userId);
      const name = user ? user.name : 'Unknown Employee';
      
      history.push({
        type: 'allocation',
        date: alc.allocatedAt,
        title: 'Asset Allocated',
        description: `Allocated to ${name}. Expected return: ${alc.expectedReturnDate || 'N/A'}`,
        status: alc.status
      });

      if (alc.returnedAt) {
        history.push({
          type: 'return',
          date: alc.returnedAt,
          title: 'Asset Returned',
          description: `Returned by ${name}. Condition check notes: "${alc.returnCondition || 'Good'}"`,
          status: 'Returned'
        });
      }
    });

    // 2. Resolve maintenance requests
    const assetMaintenance = maintenance.filter(m => m.assetId === assetId);
    assetMaintenance.forEach(m => {
      history.push({
        type: 'maintenance_request',
        date: m.requestedAt,
        title: 'Maintenance Raised',
        description: `Priority: ${m.priority}. Description: "${m.description}"`,
        status: m.status
      });

      if (m.resolvedAt) {
        history.push({
          type: 'maintenance_resolution',
          date: m.resolvedAt,
          title: 'Maintenance Resolved',
          description: `Fixed by ${m.technicianName || 'Technician'}. Status set to Available.`,
          status: 'Resolved'
        });
      }
    });

    // 3. Resolve audit actions
    audits.forEach(audit => {
      const item = auditItems.find(i => i.auditId === audit.id && i.assetId === assetId);
      if (item) {
        history.push({
          type: 'audit_check',
          date: item.updatedAt,
          title: 'Audit Verification',
          description: `Cycle "${audit.name}". Asset marked as ${item.status}. Notes: "${item.notes || 'None'}"`,
          status: item.status
        });
      }
    });

    // Sort history by date descending (latest first)
    return history.sort((a, b) => new Date(b.date) - new Date(a.date));
  }
};

