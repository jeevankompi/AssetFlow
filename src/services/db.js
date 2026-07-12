import { db, isFirebaseConfigured } from './firebase.js';
import { 
  collection, 
  getDocs, 
  setDoc, 
  doc, 
  updateDoc, 
  deleteDoc, 
  writeBatch 
} from 'firebase/firestore';

const DB_KEY = 'assetflow_db';

// Helper to encrypt/hash password simply for demonstration
function mockHash(password) {
  return btoa(password); // Simple encoding for mock db
}

const DEFAULT_DB = {
  users: [
    {
      id: 'usr-1',
      name: 'System Admin',
      email: 'admin@assetflow.com',
      password: mockHash('password123'),
      role: 'Admin',
      departmentId: 'dept-3', // Operations
      status: 'Active',
      createdAt: new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString()
    },
    {
      id: 'usr-2',
      name: 'Sarah Jenkins',
      email: 'manager@assetflow.com',
      password: mockHash('password123'),
      role: 'Asset Manager',
      departmentId: 'dept-3', // Operations
      status: 'Active',
      createdAt: new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString()
    },
    {
      id: 'usr-3',
      name: 'David Kim',
      email: 'head@assetflow.com',
      password: mockHash('password123'),
      role: 'Department Head',
      departmentId: 'dept-1', // Engineering
      status: 'Active',
      createdAt: new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString()
    },
    {
      id: 'usr-4',
      name: 'John Doe',
      email: 'employee@assetflow.com',
      password: mockHash('password123'),
      role: 'Employee',
      departmentId: 'dept-1', // Engineering
      status: 'Active',
      createdAt: new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString()
    },
    {
      id: 'usr-5',
      name: 'Emma Watson',
      email: 'emma@assetflow.com',
      password: mockHash('password123'),
      role: 'Employee',
      departmentId: 'dept-2', // Marketing
      status: 'Active',
      createdAt: new Date(Date.now() - 15 * 24 * 3600 * 1000).toISOString()
    }
  ],
  departments: [
    { id: 'dept-1', name: 'Engineering', headId: 'usr-3', parentId: null, status: 'Active' },
    { id: 'dept-2', name: 'Marketing', headId: null, parentId: null, status: 'Active' },
    { id: 'dept-3', name: 'Operations', headId: 'usr-2', parentId: null, status: 'Active' },
    { id: 'dept-4', name: 'Human Resources', headId: null, parentId: 'dept-3', status: 'Active' }
  ],
  categories: [
    { id: 'cat-1', name: 'Electronics', fields: ['Warranty (Months)', 'Manufacturer', 'Model Number'] },
    { id: 'cat-2', name: 'Vehicles', fields: ['License Plate', 'Next Service Date', 'Insurance Policy'] },
    { id: 'cat-3', name: 'Office Furniture', fields: ['Material', 'Ergonomic Rating'] },
    { id: 'cat-4', name: 'Shared Spaces', fields: ['Capacity', 'AV Projector (Y/N)'] }
  ],
  assets: [
    {
      id: 'ast-1',
      name: 'MacBook Pro 16"',
      category: 'Electronics',
      tag: 'AF-0001',
      serialNumber: 'SN-MBP16-9021',
      acquisitionDate: '2026-01-15',
      acquisitionCost: 2499,
      condition: 'New',
      location: 'HQ Floor 3',
      sharedBookable: false,
      status: 'Available',
      departmentId: 'dept-1',
      allocatedTo: null,
      expectedReturnDate: null,
      customFields: { 'Warranty (Months)': '36', 'Manufacturer': 'Apple', 'Model Number': 'A2780' }
    },
    {
      id: 'ast-2',
      name: 'Dell XPS 15',
      category: 'Electronics',
      tag: 'AF-0002',
      serialNumber: 'SN-DELL-8832',
      acquisitionDate: '2026-02-10',
      acquisitionCost: 1899,
      condition: 'Good',
      location: 'HQ Floor 3',
      sharedBookable: false,
      status: 'Allocated',
      departmentId: 'dept-1',
      allocatedTo: 'usr-4', // John Doe
      expectedReturnDate: '2026-12-31',
      customFields: { 'Warranty (Months)': '24', 'Manufacturer': 'Dell', 'Model Number': 'XPS-9530' }
    },
    {
      id: 'ast-3',
      name: 'HQ Conference Room A',
      category: 'Shared Spaces',
      tag: 'AF-0003',
      serialNumber: 'CR-HQ-A',
      acquisitionDate: '2025-08-01',
      acquisitionCost: 0,
      condition: 'Excellent',
      location: 'HQ Floor 1',
      sharedBookable: true,
      status: 'Available',
      departmentId: 'dept-3',
      allocatedTo: null,
      expectedReturnDate: null,
      customFields: { 'Capacity': '12', 'AV Projector (Y/N)': 'Yes' }
    },
    {
      id: 'ast-4',
      name: 'Toyota Prius (Company Car)',
      category: 'Vehicles',
      tag: 'AF-0004',
      serialNumber: 'VEH-PRIUS-01',
      acquisitionDate: '2025-10-20',
      acquisitionCost: 28500,
      condition: 'Good',
      location: 'HQ Parking Lot B',
      sharedBookable: true,
      status: 'Available',
      departmentId: 'dept-3',
      allocatedTo: null,
      expectedReturnDate: null,
      customFields: { 'License Plate': 'CA-902-XYZ', 'Next Service Date': '2026-09-15', 'Insurance Policy': 'POL-9938' }
    },
    {
      id: 'ast-5',
      name: 'Herman Miller Aeron Chair',
      category: 'Office Furniture',
      tag: 'AF-0005',
      serialNumber: 'SN-AERON-1029',
      acquisitionDate: '2025-05-12',
      acquisitionCost: 1200,
      condition: 'Fair',
      location: 'HQ Floor 2',
      sharedBookable: false,
      status: 'Under Maintenance',
      departmentId: 'dept-2',
      allocatedTo: null,
      expectedReturnDate: null,
      customFields: { 'Material': 'Mesh', 'Ergonomic Rating': 'High' }
    }
  ],
  allocations: [
    {
      id: 'alc-1',
      assetId: 'ast-2',
      userId: 'usr-4',
      allocatedAt: '2026-03-01T09:00:00.000Z',
      expectedReturnDate: '2026-12-31',
      returnedAt: null,
      returnCondition: null,
      status: 'Active'
    }
  ],
  transfers: [
    // Seed an empty array, can add request history later
  ],
  bookings: [
    {
      id: 'bkg-1',
      resourceId: 'ast-3', // HQ Conference Room A
      userId: 'usr-4', // John Doe
      startTime: '2026-07-12T11:00:00.000Z',
      endTime: '2026-07-12T12:00:00.000Z',
      status: 'Upcoming'
    },
    {
      id: 'bkg-2',
      resourceId: 'ast-3',
      userId: 'usr-5', // Emma Watson
      startTime: '2026-07-12T14:00:00.000Z',
      endTime: '2026-07-12T15:30:00.000Z',
      status: 'Upcoming'
    }
  ],
  maintenance: [
    {
      id: 'mnt-1',
      assetId: 'ast-5', // Aeron Chair
      requestedBy: 'usr-5',
      description: 'The hydraulic lift mechanism is slipping and won\'t hold height.',
      priority: 'Medium',
      status: 'Approved', // Pending -> Approved -> TechnicianAssigned -> InProgress -> Resolved
      technicianName: 'Mike the Handyman',
      photoUrl: '',
      requestedAt: '2026-07-10T14:30:00.000Z',
      resolvedAt: null
    }
  ],
  audits: [
    {
      id: 'aud-1',
      name: 'Q3 Electronics Audit - Engineering',
      departmentId: 'dept-1',
      location: 'HQ Floor 3',
      startDate: '2026-07-01',
      endDate: '2026-07-31',
      auditorIds: ['usr-2'],
      status: 'Active',
      createdAt: '2026-07-01T09:00:00.000Z',
      closedAt: null,
      discrepancies: []
    }
  ],
  audit_items: [
    {
      id: 'adi-1',
      auditId: 'aud-1',
      assetId: 'ast-1',
      status: 'Verified',
      notes: 'Asset located on Desk 401. Condition good.',
      updatedAt: '2026-07-02T10:30:00.000Z'
    }
  ],
  logs: [
    {
      id: 'log-1',
      userId: 'usr-1',
      action: 'USER_ROLE_PROMOTION',
      details: 'Promoted David Kim to Department Head of Engineering',
      timestamp: '2026-06-12T09:00:00.000Z'
    },
    {
      id: 'log-2',
      userId: 'usr-2',
      action: 'ASSET_REGISTRATION',
      details: 'Registered MacBook Pro 16" (AF-0001)',
      timestamp: '2026-06-15T10:15:00.000Z'
    },
    {
      id: 'log-3',
      userId: 'usr-2',
      action: 'ASSET_ALLOCATION',
      details: 'Allocated Dell XPS 15 (AF-0002) to John Doe',
      timestamp: '2026-07-01T11:00:00.000Z'
    }
  ],
  notifications: [
    {
      id: 'ntf-1',
      userId: 'usr-4', // John Doe
      title: 'New Asset Allocated',
      message: 'Dell XPS 15 (AF-0002) has been allocated to you. Expected return is 2026-12-31.',
      read: false,
      timestamp: '2026-07-01T11:00:00.000Z'
    },
    {
      id: 'ntf-2',
      userId: 'usr-3', // David Kim (Head of Eng)
      title: 'Audit Cycle Started',
      message: 'A new audit cycle "Q3 Electronics Audit - Engineering" has started for your department.',
      read: false,
      timestamp: '2026-07-01T09:05:00.000Z'
    }
  ]
};

// Initial database load/seed
export function initDB() {
  const data = localStorage.getItem(DB_KEY);
  if (!data) {
    localStorage.setItem(DB_KEY, JSON.stringify(DEFAULT_DB));
    return DEFAULT_DB;
  }
  try {
    return JSON.parse(data);
  } catch (e) {
    localStorage.setItem(DB_KEY, JSON.stringify(DEFAULT_DB));
    return DEFAULT_DB;
  }
}

// Get the entire DB
export function getDB() {
  return initDB();
}

// Write the entire DB back to localStorage
export function saveDB(db) {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}

// Simple unique ID generator
export function generateUUID(prefix = 'id') {
  return `${prefix}-${Math.random().toString(36).substring(2, 11)}`;
}

// --- Firebase Adapter Layer ---

// In-memory cache to keep reads instantaneous
const collectionCache = {};

// Helper to race Firestore fetch against a timeout to avoid hangs in offline/sandboxed environments
async function getDocsWithTimeout(colRef, colName, ms = 2000) {
  try {
    const fetchPromise = getDocs(colRef);
    const timeoutPromise = new Promise((resolve) => setTimeout(() => resolve('timeout'), ms));
    const result = await Promise.race([fetchPromise, timeoutPromise]);
    if (result === 'timeout') {
      console.warn(`Firestore read query for "${colName}" timed out (${ms}ms). Falling back to Local Storage.`);
      return null;
    }
    return result;
  } catch (err) {
    console.error(`Firestore read query failed for "${colName}":`, err);
    return null;
  }
}

export async function getCollection(colName) {
  // Serve from in-memory cache if already loaded
  if (collectionCache[colName]) {
    return collectionCache[colName];
  }

  let data = null;
  if (isFirebaseConfigured && db) {
    try {
      const colRef = collection(db, colName);
      const snapshot = await getDocsWithTimeout(colRef, colName, 2000);
      if (snapshot) {
        data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      }
    } catch (e) {
      console.error(`Error reading collection ${colName} from Firebase:`, e);
    }
  }

  const localDB = initDB();
  const localItems = localDB[colName] || [];
  if (data === null || (data.length === 0 && localItems.length > 0)) {
    // Fallback to localStorage replica if Firebase returned nothing or failed
    data = localItems;
  }

  // Cache the retrieved data
  collectionCache[colName] = data;
  return data;
}

export async function saveDocument(colName, docId, data) {
  const updatedDoc = { id: docId, ...data };
  
  // Invalidate the cache to force a fresh reload from database/localStorage on next read
  delete collectionCache[colName];

  // ALWAYS save to localStorage first as a local replica/cache
  const localDB = initDB();
  if (!localDB[colName]) localDB[colName] = [];
  const localIdx = localDB[colName].findIndex(d => d.id === docId);
  if (localIdx !== -1) {
    localDB[colName][localIdx] = updatedDoc;
  } else {
    localDB[colName].push(updatedDoc);
  }
  saveDB(localDB);

  if (isFirebaseConfigured && db) {
    const docRef = doc(db, colName, docId);
    setDoc(docRef, data).catch(e => {
      console.error(`Error saving doc ${docId} to collection ${colName} in Firebase:`, e);
    });
  }
}

export async function updateDocument(colName, docId, updates) {
  // Invalidate the cache
  delete collectionCache[colName];

  // ALWAYS save to localStorage first as a local replica/cache
  const localDB = initDB();
  if (!localDB[colName]) return;
  const idx = localDB[colName].findIndex(d => d.id === docId);
  if (idx !== -1) {
    localDB[colName][idx] = { ...localDB[colName][idx], ...updates };
    saveDB(localDB);
  }

  if (isFirebaseConfigured && db) {
    const docRef = doc(db, colName, docId);
    updateDoc(docRef, updates).catch(e => {
      console.error(`Error updating doc ${docId} in collection ${colName} in Firebase:`, e);
    });
  }
}

export async function deleteDocument(colName, docId) {
  // Invalidate the cache
  delete collectionCache[colName];

  // ALWAYS delete from localStorage first as a local replica/cache
  const localDB = initDB();
  if (localDB[colName]) {
    localDB[colName] = localDB[colName].filter(d => d.id !== docId);
    saveDB(localDB);
  }

  if (isFirebaseConfigured && db) {
    const docRef = doc(db, colName, docId);
    deleteDoc(docRef).catch(e => {
      console.error(`Error deleting doc ${docId} from collection ${colName} in Firebase:`, e);
    });
  }
}


// Check if Firebase is empty, and seed default collections if so
export async function seedFirebaseIfNeeded() {
  if (!isFirebaseConfigured || !db) return;
  try {
    const usersCol = collection(db, 'users');
    const snapshot = await getDocsWithTimeout(usersCol, 'users', 2500);
    if (snapshot && snapshot.empty) {
      console.log('Firebase DB is empty. Seeding default collections...');
      const batch = writeBatch(db);
      for (const [colName, items] of Object.entries(DEFAULT_DB)) {
        items.forEach(item => {
          const docRef = doc(db, colName, item.id);
          batch.set(docRef, item);
        });
      }
      await batch.commit();
      console.log('Firebase seeding complete.');
    }
  } catch (e) {
    console.error('Error seeding Firebase:', e);
  }
}

// Auto-seed Firebase on load
if (isFirebaseConfigured) {
  seedFirebaseIfNeeded();
}


