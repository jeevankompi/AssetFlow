// Setup global mocks for Node environment execution
const store = {};
global.localStorage = {
  getItem: (key) => store[key] || null,
  setItem: (key, value) => { store[key] = String(value); },
  removeItem: (key) => { delete store[key]; },
  clear: () => { for (const k in store) delete store[k]; }
};

global.window = {
  dispatchEvent: () => {}
};

// Import services to test
import { initDB, getDB } from '../services/db.js';
import { authService } from '../services/authService.js';
import { assetService } from '../services/assetService.js';
import { allocationService } from '../services/allocationService.js';
import { bookingService } from '../services/bookingService.js';
import { maintenanceService } from '../services/maintenanceService.js';
import { auditService } from '../services/auditService.js';

let passedTests = 0;
let failedTests = 0;

function assert(condition, message) {
  if (condition) {
    passedTests++;
    console.log(`[PASS] ${message}`);
  } else {
    failedTests++;
    console.error(`[FAIL] ${message}`);
  }
}

async function runTests() {
  console.log('--- STARTING ASSETFLOW LOGIC TESTS ---');
  
  // Initialize Database
  initDB();
  
  // Test Case 1: Double Allocation Prevention
  try {
    console.log('\nRunning Test Case 1: Double Allocation...');
    
    // Register a new test laptop
    const asset = await assetService.registerAsset({
      name: 'Test QA Laptop',
      category: 'Electronics',
      serialNumber: 'SN-TEST-QA-001'
    });
    
    assert(asset.status === 'Available', 'New asset is Available by default');
    
    // Allocate to John Doe (usr-4)
    await allocationService.allocateAsset(asset.id, 'usr-4', '2026-12-31');
    
    // Check asset status updated
    const db = getDB();
    const updatedAsset = db.assets.find(a => a.id === asset.id);
    assert(updatedAsset.status === 'Allocated' && updatedAsset.allocatedTo === 'usr-4', 'Asset is marked Allocated to usr-4');
    
    // Try to allocate the same asset to Emma Watson (usr-5)
    try {
      await allocationService.allocateAsset(asset.id, 'usr-5', '2026-12-31');
      assert(false, 'Should block allocation of already allocated asset');
    } catch (e) {
      assert(e.message.includes('Conflict: Asset'), `Successfully blocked double-allocation: "${e.message}"`);
    }
  } catch (err) {
    console.error('Test Case 1 Error:', err);
    failedTests++;
  }

  // Test Case 2: Overlapping Resource Bookings
  try {
    console.log('\nRunning Test Case 2: Resource Bookings Overlap Check...');
    
    // Create a shared room asset (sharedBookable: true)
    const room = await assetService.registerAsset({
      name: 'QA Room B1',
      category: 'Shared Spaces',
      sharedBookable: true,
      serialNumber: 'CR-QA-B1'
    });
    
    assert(room.sharedBookable === true, 'Room registered as bookable');
    
    // Book 10:00 AM to 11:00 AM today
    const start1 = '2026-07-12T10:00:00.000Z';
    const end1 = '2026-07-12T11:00:00.000Z';
    await bookingService.createBooking(room.id, 'usr-4', start1, end1);
    assert(true, 'Booked slot 10:00 - 11:00 successfully');
    
    // Try to book overlapping slot: 10:30 AM to 11:30 AM (Overlap)
    const start2 = '2026-07-12T10:30:00.000Z';
    const end2 = '2026-07-12T11:30:00.000Z';
    try {
      await bookingService.createBooking(room.id, 'usr-5', start2, end2);
      assert(false, 'Should block overlapping booking (10:30 - 11:30)');
    } catch (e) {
      assert(e.message.includes('Booking Conflict: This resource is already booked'), `Blocked overlapping slot: "${e.message}"`);
    }
    
    // Book non-overlapping slot starting immediately after: 11:00 AM to 12:00 PM
    const start3 = '2026-07-12T11:00:00.000Z';
    const end3 = '2026-07-12T12:00:00.000Z';
    await bookingService.createBooking(room.id, 'usr-5', start3, end3);
    assert(true, 'Booked subsequent slot 11:00 - 12:00 successfully without conflict');
  } catch (err) {
    console.error('Test Case 2 Error:', err);
    failedTests++;
  }

  // Test Case 3: Maintenance Workflow State Changes
  try {
    console.log('\nRunning Test Case 3: Maintenance Workflow transitions...');
    
    const chair = await assetService.registerAsset({
      name: 'QA Executive Chair',
      category: 'Office Furniture',
      serialNumber: 'CHAIR-QA-001'
    });
    
    assert(chair.status === 'Available', 'Chair starts as Available');
    
    // Raise request
    const request = await maintenanceService.raiseRequest(chair.id, 'Chair cylinder is broken', 'High');
    assert(request.status === 'Pending', 'Maintenance request status is Pending');
    
    const db1 = getDB();
    assert(db1.assets.find(a => a.id === chair.id).status === 'Available', 'Asset status is still Available while request is Pending');
    
    // Approve request
    await maintenanceService.approveRequest(request.id);
    const db2 = getDB();
    assert(db2.maintenance.find(m => m.id === request.id).status === 'Approved', 'Request status changed to Approved');
    assert(db2.assets.find(a => a.id === chair.id).status === 'Under Maintenance', 'Asset status auto-updated to Under Maintenance');
    
    // Assign technician & work in progress
    await maintenanceService.assignTechnician(request.id, 'Bob Tech');
    await maintenanceService.startWork(request.id);
    const db3 = getDB();
    assert(db3.maintenance.find(m => m.id === request.id).status === 'In Progress', 'Request status is In Progress');
    
    // Resolve maintenance
    await maintenanceService.resolveRequest(request.id);
    const db4 = getDB();
    assert(db4.maintenance.find(m => m.id === request.id).status === 'Resolved', 'Request status changed to Resolved');
    assert(db4.assets.find(a => a.id === chair.id).status === 'Available', 'Asset status reverted back to Available');
  } catch (err) {
    console.error('Test Case 3 Error:', err);
    failedTests++;
  }

  // Test Case 4: Audit Cycle & Discrepancies
  try {
    console.log('\nRunning Test Case 4: Audits & Discrepancy Tracking...');
    
    const assetToAudit = await assetService.registerAsset({
      name: 'Auditable iPad',
      category: 'Electronics',
      departmentId: 'dept-1',
      location: 'QA Lab'
    });
    
    // Create Audit Cycle for Dept 1
    const audit = await auditService.createAuditCycle('Lab Check', 'dept-1', 'QA Lab', '2026-07-01', '2026-07-31', ['usr-2']);
    
    const items = await auditService.getAuditItems(audit.id);
    const checkItem = items.find(i => i.assetId === assetToAudit.id);
    assert(!!checkItem, 'Audit checkpoint created for scoped asset');
    assert(checkItem.status === 'Pending', 'Checkpoint starts as Pending');
    
    // Mark as Missing
    await auditService.markAuditItem(audit.id, assetToAudit.id, 'Missing', 'Lost during shipping');
    
    // Close Cycle
    await auditService.closeAuditCycle(audit.id);
    
    const db = getDB();
    const finalAudit = db.audits.find(a => a.id === audit.id);
    const finalAsset = db.assets.find(a => a.id === assetToAudit.id);
    
    assert(finalAudit.status === 'Closed', 'Audit cycle status changed to Closed');
    assert(finalAsset.status === 'Lost', 'Asset status auto-updated to Lost when missing item confirmed');
    assert(finalAudit.discrepancies.length === 1 && finalAudit.discrepancies[0].tag === finalAsset.tag, 'Discrepancy report holds entry for missing item');
  } catch (err) {
    console.error('Test Case 4 Error:', err);
    failedTests++;
  }

  console.log('\n--- TESTS COMPLETED ---');
  console.log(`Passed: ${passedTests} | Failed: ${failedTests}`);
  
  if (failedTests > 0) {
    process.exit(1);
  } else {
    console.log('All tests passed successfully!');
    process.exit(0);
  }
}

runTests();
