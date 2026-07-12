import { getCollection, saveDocument, updateDocument, generateUUID } from './db.js';

export async function logAction(userId, action, details) {
  try {
    const newLog = {
      id: generateUUID('log'),
      userId,
      action, // e.g. USER_LOGIN, ASSET_REGISTRATION, ASSET_ALLOCATION, MAINTENANCE_REQUEST, etc.
      details,
      timestamp: new Date().toISOString()
    };
    await saveDocument('logs', newLog.id, newLog);
    return newLog;
  } catch (e) {
    console.error('Failed to log action:', e);
  }
}

export async function createNotification(userId, title, message) {
  try {
    const newNtf = {
      id: generateUUID('ntf'),
      userId,
      title,
      message,
      read: false,
      timestamp: new Date().toISOString()
    };
    await saveDocument('notifications', newNtf.id, newNtf);
    
    // Dispatch a custom event to notify components if listening
    window.dispatchEvent(new CustomEvent('new_notification', { detail: newNtf }));
    
    return newNtf;
  } catch (e) {
    console.error('Failed to create notification:', e);
  }
}

export const logService = {
  async getLogs(page = 1, pageSize = 20) {
    const logs = await getCollection('logs');
    const users = await getCollection('users');
    
    // Sort logs descending (latest first)
    const sortedLogs = logs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    
    const resolvedLogs = sortedLogs.map(log => {
      const user = users.find(u => u.id === log.userId);
      return {
        ...log,
        userName: user ? user.name : 'Unknown User',
        userEmail: user ? user.email : ''
      };
    });
    
    const total = resolvedLogs.length;
    const items = resolvedLogs.slice((page - 1) * pageSize, page * pageSize);
    
    return {
      items,
      total,
      pages: Math.ceil(total / pageSize)
    };
  },

  async getNotifications(userId) {
    const notifications = await getCollection('notifications');
    // Sort descending by timestamp
    const sorted = notifications.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    return sorted.filter(n => n.userId === userId);
  },

  async getUnreadCount(userId) {
    const notifications = await getCollection('notifications');
    return notifications.filter(n => n.userId === userId && !n.read).length;
  },

  async markAsRead(notificationId) {
    await updateDocument('notifications', notificationId, { read: true });
  },

  async markAllAsRead(userId) {
    const notifications = await getCollection('notifications');
    const userNotifications = notifications.filter(n => n.userId === userId && !n.read);
    for (const n of userNotifications) {
      await updateDocument('notifications', n.id, { read: true });
    }
  }
};

