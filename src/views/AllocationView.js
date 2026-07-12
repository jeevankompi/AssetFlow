import { authService } from '../services/authService.js';
import { assetService } from '../services/assetService.js';
import { allocationService } from '../services/allocationService.js';

export class AllocationView {
  constructor(options = {}) {
    this.user = authService.getCurrentUser();
    this.activeTab = options.activeTab || 'allocations'; // allocations, transfers
    this.allocations = [];
    this.transfers = [];
    
    // Selectable lists for forms
    this.availableAssets = [];
    this.employees = [];
 
    // Return dialog helper
    this.returnAssetObj = null;
    this.isReturnModalOpen = false;
 
    // Double allocation conflict message helper
    this.conflictDetails = null;
  }

  async loadData() {
    this.allocations = await allocationService.getAllocations();
    this.transfers = await allocationService.getPendingTransfers();
    this.availableAssets = await assetService.getAssets({ status: 'Available', sharedBookable: false });
    this.employees = await authService.getEmployees();
  }

  async render() {
    await this.loadData();

    const role = this.user.role;

    const tabHeadersHtml = `
      <div class="tab-headers">
        <div class="tab-header ${this.activeTab === 'allocations' ? 'active' : ''}" data-tab="allocations">Active Allocations & Returns</div>
        <div class="tab-header ${this.activeTab === 'transfers' ? 'active' : ''}" data-tab="transfers">Transfer Requests (${this.transfers.length})</div>
      </div>
    `;

    let contentHtml = '';
    if (this.activeTab === 'allocations') {
      contentHtml = this.renderAllocationsTab();
    } else {
      contentHtml = this.renderTransfersTab();
    }

    return `
      <h2 class="view-title">Asset Allocation & Transfer</h2>
      <div class="tabs-container">
        ${tabHeadersHtml}
        <div class="tab-content">
          ${contentHtml}
        </div>
      </div>
      
      ${this.renderReturnModal()}
    `;
  }

  renderAllocationsTab() {
    const todayStr = new Date().toISOString().split('T')[0];
    
    // Allocations rows
    const rows = this.allocations.filter(a => a.status === 'Active').map(a => {
      const isOverdue = a.expectedReturnDate && a.expectedReturnDate < todayStr;
      const statusBadge = isOverdue ? 'badge-crimson' : 'badge-blue';
      const statusText = isOverdue ? 'OVERDUE' : 'Active';

      return `
        <tr>
          <td><span style="font-family:monospace; font-weight:600; color:var(--accent-blue);">${a.assetTag}</span></td>
          <td><strong>${a.assetName}</strong></td>
          <td>
            <div style="font-weight:500;">${a.employeeName}</div>
            <div style="font-size:0.75rem; color:var(--text-muted);">${a.employeeEmail}</div>
          </td>
          <td>${new Date(a.allocatedAt).toLocaleDateString()}</td>
          <td>
            ${a.expectedReturnDate ? `
              <span style="${isOverdue ? 'color:var(--accent-crimson); font-weight:600;' : ''}">
                ${new Date(a.expectedReturnDate).toLocaleDateString()}
              </span>
            ` : '<span style="color:var(--text-muted);">Indefinite</span>'}
          </td>
          <td><span class="badge ${statusBadge}">${statusText}</span></td>
          <td>
            ${['Admin', 'Asset Manager'].includes(this.user.role) ? `
              <button class="btn btn-success btn-small btn-trigger-return" data-aid="${a.assetId}" data-tag="${a.assetTag}" data-name="${a.assetName}">Process Return</button>
            ` : this.user.id === a.userId ? `
              <button class="btn btn-secondary btn-small btn-trigger-transfer" data-aid="${a.assetId}" data-tag="${a.assetTag}" data-name="${a.assetName}">Initiate Transfer</button>
            ` : '<span style="color:var(--text-muted);">No action</span>'}
          </td>
        </tr>
      `;
    }).join('');

    // Form select options
    const assetOptions = this.availableAssets.map(a => `<option value="${a.id}">${a.name} [${a.tag}]</option>`).join('');
    const employeeOptions = this.employees.filter(e => e.status === 'Active').map(e => `<option value="${e.id}">${e.name} (${e.role})</option>`).join('');

    // Double Allocation Conflict Warning Overlay Inline Banner
    const conflictBannerHtml = this.conflictDetails ? `
      <div class="alert-banner alert-banner-danger" style="margin-top: 15px;">
        <div style="display:flex; flex-direction:column; gap:6px;">
          <div>⚠️ <strong>Conflict Warning:</strong> ${this.conflictDetails.message}</div>
          <div style="font-size:0.8rem; color: #fca5a5;">You cannot allocate an asset already checked out. If this employee requires this asset, you must raise a Transfer Request from the current holder.</div>
        </div>
        <button class="btn btn-primary btn-small btn-raise-transfer-override" data-aid="${this.conflictDetails.assetId}" data-uid="${this.conflictDetails.userId}">Request Transfer</button>
      </div>
    ` : '';

    return `
      <div class="dashboard-columns" style="grid-template-columns: 1.65fr 1fr;">
        <div class="panel">
          <div class="panel-title">Active Allocations Directory</div>
          <div class="table-container" style="margin-top: 0;">
            <table>
              <thead>
                <tr>
                  <th>Tag</th>
                  <th>Asset Name</th>
                  <th>Assigned Holder</th>
                  <th>Allocated On</th>
                  <th>Expected Return</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${rows || '<tr><td colspan="7" style="text-align:center;">No active allocations. Use checkout form on the right.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>

        <div class="panel" style="height: fit-content;">
          <div class="panel-title">Checkout Asset</div>
          
          ${['Admin', 'Asset Manager'].includes(this.user.role) ? `
            <form id="allocateAssetForm">
              <div class="form-group">
                <label for="allocAssetId">Select Available Asset</label>
                <select id="allocAssetId" class="form-control" required>
                  <option value="">Select Asset</option>
                  ${assetOptions}
                </select>
              </div>

              <div class="form-group">
                <label for="allocUserId">Allocate To Employee</label>
                <select id="allocUserId" class="form-control" required>
                  <option value="">Select Employee</option>
                  ${employeeOptions}
                </select>
              </div>

              <div class="form-group">
                <label for="allocReturnDate">Expected Return Date</label>
                <input type="date" id="allocReturnDate" class="form-control" min="${new Date().toISOString().split('T')[0]}">
              </div>

              <button type="submit" class="btn btn-primary" style="width: 100%; margin-top: 10px;">Allocate Asset</button>
            </form>
            
            ${conflictBannerHtml}
          ` : `
            <div style="color:var(--text-secondary); font-size:0.95rem; line-height:1.5; text-align:center; padding: 20px;">
              ⚠️ Standard employees do not have checkout permissions. 
              <br><br>
              To check out an asset, please contact your designated <strong>Asset Manager</strong>.
            </div>
          `}
        </div>
      </div>
    `;
  }

  renderTransfersTab() {
    const isApprover = ['Admin', 'Asset Manager', 'Department Head'].includes(this.user.role);

    const rows = this.transfers.map(t => `
      <tr>
        <td><span style="font-family:monospace; font-weight:600; color:var(--accent-blue);">${t.assetTag}</span></td>
        <td><strong>${t.assetName}</strong></td>
        <td>${t.fromUserName}</td>
        <td>${t.toUserName}</td>
        <td>${t.requesterName}</td>
        <td>${new Date(t.requestedAt).toLocaleDateString()}</td>
        <td>
          ${isApprover ? `
            <div style="display:flex; gap:6px;">
              <button class="btn btn-success btn-small btn-approve-transfer" data-tid="${t.id}">Approve</button>
              <button class="btn btn-danger btn-small btn-reject-transfer" data-tid="${t.id}">Reject</button>
            </div>
          ` : `<span class="badge badge-amber">${t.status}</span>`}
        </td>
      </tr>
    `).join('');

    return `
      <div class="panel">
        <div class="panel-title">Pending Asset Transfer Board</div>
        <div class="table-container" style="margin-top:0;">
          <table>
            <thead>
              <tr>
                <th>Tag</th>
                <th>Asset Name</th>
                <th>From Current Holder</th>
                <th>To Target Recipient</th>
                <th>Requested By</th>
                <th>Date Requested</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${rows || '<tr><td colspan="7" style="text-align:center;">No pending transfer requests.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  renderReturnModal() {
    if (!this.returnAssetObj) return '';
    return `
      <div class="dialog-overlay ${this.isReturnModalOpen ? 'open' : ''}" id="returnAssetModal">
        <div class="dialog-content">
          <div class="dialog-header">
            <h3>Process Return Checkout</h3>
            <button class="close-drawer" id="closeReturnModal">×</button>
          </div>
          <form id="returnAssetForm">
            <div style="margin-bottom: 20px; font-size: 0.95rem;">
              Ref: <span style="font-family:monospace; font-weight:600; color:var(--accent-blue);">${this.returnAssetObj.tag}</span>
              <h4 style="margin-top:4px;">${this.returnAssetObj.name}</h4>
            </div>

            <div class="form-group">
              <label for="returnCondition">Verify Condition Notes</label>
              <select id="returnCondition" class="form-control">
                <option value="New">New</option>
                <option value="Good" selected>Good / Normal Wear</option>
                <option value="Fair">Fair / Scratched</option>
                <option value="Poor">Poor / Broken</option>
              </select>
            </div>

            <div class="form-group">
              <label for="returnNotes">Return Checklist Comments</label>
              <textarea id="returnNotes" class="form-control" placeholder="Optional comments about asset condition..." rows="3"></textarea>
            </div>

            <div class="dialog-actions">
              <button type="button" class="btn btn-secondary" id="btnCancelReturn">Cancel</button>
              <button type="submit" class="btn btn-success">Mark as Returned</button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  bindEvents(container) {
    // Tab switching
    container.querySelectorAll('.tab-header').forEach(header => {
      header.addEventListener('click', () => {
        this.activeTab = header.getAttribute('data-tab');
        this.conflictDetails = null;
        this.renderViewMount(container);
      });
    });

    // Submitting Allocation Form
    const allocateForm = container.querySelector('#allocateAssetForm');
    if (allocateForm) {
      allocateForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const assetId = container.querySelector('#allocAssetId').value;
        const userId = container.querySelector('#allocUserId').value;
        const returnDate = container.querySelector('#allocReturnDate').value || null;

        try {
          await allocationService.allocateAsset(assetId, userId, returnDate);
          window.showToast('Asset checked out successfully', 'success');
          this.conflictDetails = null;
          this.renderViewMount(container);
        } catch (err) {
          // Double allocation conflict capture
          if (err.message.includes('Conflict: Asset')) {
            window.showToast(err.message, 'warning');
            this.conflictDetails = {
              message: err.message,
              assetId,
              userId
            };
            this.renderViewMount(container);
          } else {
            window.showToast(err.message, 'danger');
          }
        }
      });
    }

    // Transfer Request Override buttons
    const btnOverride = container.querySelector('.btn-raise-transfer-override');
    if (btnOverride) {
      btnOverride.addEventListener('click', async () => {
        const assetId = btnOverride.getAttribute('data-aid');
        const userId = btnOverride.getAttribute('data-uid');
        try {
          await allocationService.requestTransfer(assetId, userId);
          window.showToast('Transfer request raised to current owner and managers', 'success');
          this.conflictDetails = null;
          this.activeTab = 'transfers'; // switch to transfers board
          this.renderViewMount(container);
        } catch (err) {
          window.showToast(err.message, 'danger');
        }
      });
    }

    // Triggering Return Modal
    container.querySelectorAll('.btn-trigger-return').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-aid');
        const tag = btn.getAttribute('data-tag');
        const name = btn.getAttribute('data-name');
        
        this.returnAssetObj = { id, tag, name };
        this.isReturnModalOpen = true;
        this.renderViewMount(container);
      });
    });

    // Close Return Modal
    const closeReturn = container.querySelector('#closeReturnModal');
    if (closeReturn) {
      closeReturn.addEventListener('click', () => {
        this.isReturnModalOpen = false;
        this.returnAssetObj = null;
        this.renderViewMount(container);
      });
    }
    const cancelReturn = container.querySelector('#btnCancelReturn');
    if (cancelReturn) {
      cancelReturn.addEventListener('click', () => {
        this.isReturnModalOpen = false;
        this.returnAssetObj = null;
        this.renderViewMount(container);
      });
    }
    const returnModal = container.querySelector('#returnAssetModal');
    if (returnModal) {
      returnModal.addEventListener('click', (e) => {
        if (e.target === returnModal) {
          this.isReturnModalOpen = false;
          this.returnAssetObj = null;
          this.renderViewMount(container);
        }
      });
    }

    // Submit Return Asset Form
    const returnForm = container.querySelector('#returnAssetForm');
    if (returnForm) {
      returnForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const condition = container.querySelector('#returnCondition').value;
        const notes = container.querySelector('#returnNotes').value;

        try {
          await allocationService.returnAsset(this.returnAssetObj.id, `${condition} - ${notes}`);
          window.showToast('Asset returned successfully', 'success');
          this.isReturnModalOpen = false;
          this.returnAssetObj = null;
          this.renderViewMount(container);
        } catch (err) {
          window.showToast(err.message, 'danger');
        }
      });
    }

    // Standard employee: Trigger Transfer directly from directory
    container.querySelectorAll('.btn-trigger-transfer').forEach(btn => {
      btn.addEventListener('click', async () => {
        const assetId = btn.getAttribute('data-aid');
        const tag = btn.getAttribute('data-tag');
        
        // Find employee to transfer to (for simulation popup or direct selection)
        // In prototype, we can ask who they want to transfer to, let's look up an eligible target user
        const targetUser = this.employees.find(e => e.id !== this.user.id && e.status === 'Active');
        if (!targetUser) {
          window.showToast('No active target employees found to transfer to.', 'danger');
          return;
        }

        try {
          await allocationService.requestTransfer(assetId, targetUser.id);
          window.showToast(`Transfer request of asset ${tag} raised to ${targetUser.name}!`, 'success');
          this.renderViewMount(container);
        } catch (err) {
          window.showToast(err.message, 'danger');
        }
      });
    });

    // Transfer approvals (Approver actions)
    container.querySelectorAll('.btn-approve-transfer').forEach(btn => {
      btn.addEventListener('click', async () => {
        const tid = btn.getAttribute('data-tid');
        try {
          await allocationService.approveTransfer(tid);
          window.showToast('Transfer request approved', 'success');
          this.renderViewMount(container);
        } catch (err) {
          window.showToast(err.message, 'danger');
        }
      });
    });

    container.querySelectorAll('.btn-reject-transfer').forEach(btn => {
      btn.addEventListener('click', async () => {
        const tid = btn.getAttribute('data-tid');
        try {
          await allocationService.rejectTransfer(tid);
          window.showToast('Transfer request rejected', 'warning');
          this.renderViewMount(container);
        } catch (err) {
          window.showToast(err.message, 'danger');
        }
      });
    });
  }

  async renderViewMount(container) {
    const mountPoint = container.querySelector('#view-mount-point') || container;
    mountPoint.innerHTML = await this.render();
    this.bindEvents(container);
  }
}
