import { getCollection, saveDocument, updateDocument, generateUUID } from './db.js';
import { logAction, createNotification } from './logService.js';

export const maintenanceService = {
  async getMaintenanceRequests() {
    const maintenance = await getCollection('maintenance');
    const assets = await getCollection('assets');
    const users = await getCollection('users');

    return maintenance.map(m => {
      const asset = assets.find(a => a.id === m.assetId);
      const requester = users.find(u => u.id === m.requestedBy);
      return {
        ...m,
        assetName: asset ? asset.name : 'Unknown Asset',
        assetTag: asset ? asset.tag : '',
        assetStatus: asset ? asset.status : '',
        requesterName: requester ? requester.name : 'Unknown User',
        requesterEmail: requester ? requester.email : ''
      };
    });
  },

  async raiseRequest(assetId, description, priority, photoUrl = '') {
    const assets = await getCollection('assets');
    const users = await getCollection('users');
    const asset = assets.find(a => a.id === assetId);
    if (!asset) throw new Error('Asset not found');

    const currentUser = JSON.parse(localStorage.getItem('assetflow_session') || '{}');
    const newRequest = {
      id: generateUUID('mnt'),
      assetId,
      requestedBy: currentUser.id || 'usr-4',
      description,
      priority, // Low, Medium, High
      status: 'Pending',
      technicianName: '',
      photoUrl,
      requestedAt: new Date().toISOString(),
      resolvedAt: null
    };

    await saveDocument('maintenance', newRequest.id, newRequest);

    logAction(currentUser.id || 'usr-4', 'MAINTENANCE_RAISE', `Raised maintenance request for ${asset.tag} (Priority: ${priority})`);

    // Notify managers
    const managers = users.filter(u => u.role === 'Asset Manager' || u.role === 'Admin');
    managers.forEach(mgr => {
      createNotification(mgr.id, 'New Maintenance Request', `A maintenance request was raised for ${asset.name} (${asset.tag}).`);
    });

    return newRequest;
  },

  async approveRequest(requestId) {
    const maintenance = await getCollection('maintenance');
    const assets = await getCollection('assets');
    
    const request = maintenance.find(m => m.id === requestId);
    if (!request) throw new Error('Maintenance request not found');

    const asset = assets.find(a => a.id === request.assetId);
    if (!asset) throw new Error('Asset not found');

    await updateDocument('maintenance', requestId, { status: 'Approved' });
    
    // Auto-update asset lifecycle state to Under Maintenance on approval
    await updateDocument('assets', request.assetId, {
      status: 'Under Maintenance',
      allocatedTo: null // de-allocate if any
    });

    const currentUser = JSON.parse(localStorage.getItem('assetflow_session') || '{}');
    logAction(currentUser.id || 'usr-2', 'MAINTENANCE_APPROVE', `Approved maintenance request for asset ${asset.tag}`);
    createNotification(request.requestedBy, 'Maintenance Request Approved', `Your maintenance request for ${asset.name} was approved. Asset is now Under Maintenance.`);
  },

  async rejectRequest(requestId) {
    const maintenance = await getCollection('maintenance');
    const request = maintenance.find(m => m.id === requestId);
    if (!request) throw new Error('Maintenance request not found');

    await updateDocument('maintenance', requestId, { status: 'Rejected' });

    const currentUser = JSON.parse(localStorage.getItem('assetflow_session') || '{}');
    logAction(currentUser.id || 'usr-2', 'MAINTENANCE_REJECT', `Rejected maintenance request for request ID: ${requestId}`);
    createNotification(request.requestedBy, 'Maintenance Request Rejected', `Your maintenance request was rejected.`);
  },

  async assignTechnician(requestId, technicianName) {
    const maintenance = await getCollection('maintenance');
    const request = maintenance.find(m => m.id === requestId);
    if (!request) throw new Error('Maintenance request not found');

    await updateDocument('maintenance', requestId, {
      technicianName,
      status: 'Technician Assigned'
    });

    const currentUser = JSON.parse(localStorage.getItem('assetflow_session') || '{}');
    logAction(currentUser.id || 'usr-2', 'MAINTENANCE_ASSIGN', `Assigned technician "${technicianName}" to request ID: ${requestId}`);
  },

  async startWork(requestId) {
    const maintenance = await getCollection('maintenance');
    const request = maintenance.find(m => m.id === requestId);
    if (!request) throw new Error('Maintenance request not found');

    await updateDocument('maintenance', requestId, { status: 'In Progress' });

    const currentUser = JSON.parse(localStorage.getItem('assetflow_session') || '{}');
    logAction(currentUser.id || 'usr-2', 'MAINTENANCE_START', `Set maintenance request ${requestId} to In Progress`);
  },

  async resolveRequest(requestId) {
    const maintenance = await getCollection('maintenance');
    const assets = await getCollection('assets');
    
    const request = maintenance.find(m => m.id === requestId);
    if (!request) throw new Error('Maintenance request not found');

    const asset = assets.find(a => a.id === request.assetId);
    if (!asset) throw new Error('Asset not found');

    await updateDocument('maintenance', requestId, {
      status: 'Resolved',
      resolvedAt: new Date().toISOString()
    });
    
    // Auto-update asset lifecycle back to Available on resolution
    await updateDocument('assets', request.assetId, {
      status: 'Available',
      condition: 'Good' // Restored condition
    });

    const currentUser = JSON.parse(localStorage.getItem('assetflow_session') || '{}');
    logAction(currentUser.id || 'usr-2', 'MAINTENANCE_RESOLVED', `Resolved maintenance for ${asset.tag}. Status reverted to Available.`);
    createNotification(request.requestedBy, 'Maintenance Completed', `Repairs are complete on ${asset.name} (${asset.tag}). The asset is back in service.`);
  }
};
