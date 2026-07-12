import { getCollection, saveDocument, updateDocument, generateUUID } from './db.js';
import { logAction, createNotification } from './logService.js';

export const allocationService = {
  async getAllocations() {
    const allocations = await getCollection('allocations');
    const assets = await getCollection('assets');
    const users = await getCollection('users');

    return allocations.map(alc => {
      const asset = assets.find(a => a.id === alc.assetId);
      const user = users.find(u => u.id === alc.userId);
      return {
        ...alc,
        assetName: asset ? asset.name : 'Unknown Asset',
        assetTag: asset ? asset.tag : '',
        employeeName: user ? user.name : 'Unknown Employee',
        employeeEmail: user ? user.email : ''
      };
    });
  },

  async allocateAsset(assetId, userId, expectedReturnDate) {
    const assets = await getCollection('assets');
    const users = await getCollection('users');
    const asset = assets.find(a => a.id === assetId);
    const targetUser = users.find(u => u.id === userId);
    
    if (!asset) throw new Error('Asset not found');
    if (!targetUser) throw new Error('Employee not found');

    // CONFLICT RULE: Check if asset is not available
    if (asset.status !== 'Available') {
      let holderName = 'another employee';
      if (asset.allocatedTo) {
        const holder = users.find(u => u.id === asset.allocatedTo);
        if (holder) holderName = holder.name;
      }
      throw new Error(`Conflict: Asset ${asset.tag} is already allocated. Currently held by ${holderName}.`);
    }

    // Update Asset Status
    await updateDocument('assets', assetId, {
      status: 'Allocated',
      allocatedTo: userId,
      expectedReturnDate: expectedReturnDate || null
    });

    // Create Allocation Record
    const newAllocation = {
      id: generateUUID('alc'),
      assetId,
      userId,
      allocatedAt: new Date().toISOString(),
      expectedReturnDate: expectedReturnDate || null,
      returnedAt: null,
      returnCondition: null,
      status: 'Active'
    };

    await saveDocument('allocations', newAllocation.id, newAllocation);

    const currentUser = JSON.parse(localStorage.getItem('assetflow_session') || '{}');
    logAction(currentUser.id || 'usr-2', 'ASSET_ALLOCATION', `Allocated ${asset.name} (${asset.tag}) to ${targetUser.name}`);
    createNotification(userId, 'Asset Allocated', `Asset ${asset.name} (${asset.tag}) has been allocated to you. Expected return: ${expectedReturnDate || 'N/A'}`);

    return newAllocation;
  },

  async requestTransfer(assetId, targetUserId) {
    const assets = await getCollection('assets');
    const users = await getCollection('users');
    const asset = assets.find(a => a.id === assetId);
    const requester = JSON.parse(localStorage.getItem('assetflow_session') || '{}');
    
    if (!asset) throw new Error('Asset not found');
    if (!asset.allocatedTo) throw new Error('Asset is not currently allocated to anyone, allocate it directly.');
    if (asset.allocatedTo === targetUserId) throw new Error('Employee already holds this asset.');

    const currentHolderId = asset.allocatedTo;

    const newTransfer = {
      id: generateUUID('trf'),
      assetId,
      fromUserId: currentHolderId,
      toUserId: targetUserId,
      requestedBy: requester.id || 'usr-4',
      status: 'Pending',
      requestedAt: new Date().toISOString(),
      approvedBy: null
    };

    await saveDocument('transfers', newTransfer.id, newTransfer);

    logAction(requester.id || 'usr-4', 'TRANSFER_REQUEST', `Requested transfer of asset ${asset.tag} to user ID: ${targetUserId}`);

    // Notify current holder and asset managers
    createNotification(currentHolderId, 'Transfer Request Raised', `A transfer request has been initiated for your asset ${asset.name} (${asset.tag}).`);
    
    const managers = users.filter(u => u.role === 'Asset Manager' || u.role === 'Admin');
    managers.forEach(mgr => {
      createNotification(mgr.id, 'New Transfer Request', `Transfer requested for ${asset.tag} from current holder to target employee.`);
    });

    return newTransfer;
  },

  async getPendingTransfers() {
    const transfers = await getCollection('transfers');
    const assets = await getCollection('assets');
    const users = await getCollection('users');

    return transfers.filter(t => t.status === 'Pending').map(t => {
      const asset = assets.find(a => a.id === t.assetId);
      const fromUser = users.find(u => u.id === t.fromUserId);
      const toUser = users.find(u => u.id === t.toUserId);
      const requester = users.find(u => u.id === t.requestedBy);
      return {
        ...t,
        assetName: asset ? asset.name : 'Unknown Asset',
        assetTag: asset ? asset.tag : '',
        fromUserName: fromUser ? fromUser.name : 'Unknown',
        toUserName: toUser ? toUser.name : 'Unknown',
        requesterName: requester ? requester.name : 'Unknown'
      };
    });
  },

  async approveTransfer(transferId) {
    const transfers = await getCollection('transfers');
    const assets = await getCollection('assets');
    const allocations = await getCollection('allocations');
    
    const transfer = transfers.find(t => t.id === transferId);
    if (!transfer) throw new Error('Transfer request not found');

    const asset = assets.find(a => a.id === transfer.assetId);
    if (!asset) throw new Error('Asset not found');

    const approver = JSON.parse(localStorage.getItem('assetflow_session') || '{}');

    // 1. Close current holder's active allocation
    const activeAlloc = allocations.find(a => a.assetId === transfer.assetId && a.userId === transfer.fromUserId && a.status === 'Active');
    if (activeAlloc) {
      await updateDocument('allocations', activeAlloc.id, {
        returnedAt: new Date().toISOString(),
        returnCondition: 'Transferred',
        status: 'Returned'
      });
    }

    // 2. Create new allocation for target user
    const newAllocation = {
      id: generateUUID('alc'),
      assetId: transfer.assetId,
      userId: transfer.toUserId,
      allocatedAt: new Date().toISOString(),
      expectedReturnDate: asset.expectedReturnDate || null, // carry over
      returnedAt: null,
      returnCondition: null,
      status: 'Active'
    };
    await saveDocument('allocations', newAllocation.id, newAllocation);

    // 3. Update asset allocation pointer
    await updateDocument('assets', transfer.assetId, {
      allocatedTo: transfer.toUserId,
      status: 'Allocated'
    });

    // 4. Update transfer request status
    await updateDocument('transfers', transferId, {
      status: 'Approved',
      approvedBy: approver.id || 'usr-2'
    });

    logAction(approver.id || 'usr-2', 'TRANSFER_APPROVAL', `Approved transfer of ${asset.tag} to user ID: ${transfer.toUserId}`);
    createNotification(transfer.fromUserId, 'Transfer Completed', `Your asset ${asset.name} (${asset.tag}) was successfully transferred.`);
    createNotification(transfer.toUserId, 'Asset Transferred to You', `Asset ${asset.name} (${asset.tag}) has been transferred to you.`);
  },

  async rejectTransfer(transferId) {
    const transfers = await getCollection('transfers');
    const transfer = transfers.find(t => t.id === transferId);
    if (!transfer) throw new Error('Transfer request not found');

    const approver = JSON.parse(localStorage.getItem('assetflow_session') || '{}');
    await updateDocument('transfers', transferId, { status: 'Rejected' });

    logAction(approver.id || 'usr-2', 'TRANSFER_REJECTION', `Rejected transfer of asset ID: ${transfer.assetId}`);
    createNotification(transfer.requestedBy, 'Transfer Request Rejected', `Your transfer request was rejected.`);
  },

  async returnAsset(assetId, conditionNotes) {
    const assets = await getCollection('assets');
    const allocations = await getCollection('allocations');
    const asset = assets.find(a => a.id === assetId);
    if (!asset) throw new Error('Asset not found');

    const currentHolderId = asset.allocatedTo;
    if (!currentHolderId) throw new Error('Asset is not currently allocated');

    // 1. Close allocation
    const activeAlloc = allocations.find(a => a.assetId === assetId && a.userId === currentHolderId && a.status === 'Active');
    if (activeAlloc) {
      await updateDocument('allocations', activeAlloc.id, {
        returnedAt: new Date().toISOString(),
        returnCondition: conditionNotes || 'Good',
        status: 'Returned'
      });
    }

    // 2. Revert Asset status
    const assetUpdates = {
      status: 'Available',
      allocatedTo: null,
      expectedReturnDate: null
    };
    if (conditionNotes) {
      assetUpdates.condition = conditionNotes;
    }
    await updateDocument('assets', assetId, assetUpdates);

    const currentUser = JSON.parse(localStorage.getItem('assetflow_session') || '{}');
    logAction(currentUser.id || 'usr-2', 'ASSET_RETURN', `Returned ${asset.name} (${asset.tag}). Condition: ${conditionNotes || 'Good'}`);
    createNotification(currentHolderId, 'Asset Return Processed', `Your return of ${asset.name} (${asset.tag}) has been processed.`);
  }
};
