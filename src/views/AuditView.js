import { authService } from '../services/authService.js';
import { orgService } from '../services/orgService.js';
import { auditService } from '../services/auditService.js';

export class AuditView {
  constructor(options = {}) {
    this.user = authService.getCurrentUser();
    this.audits = [];
    this.departments = [];
    this.employees = [];
    this.categories = [];

    // Selected cycle state
    this.selectedAuditId = '';
    this.auditItems = [];
    
    // Create form visibility
    this.isCreateModalOpen = !!options.openCreateModal;
  }

  async loadData() {
    this.audits = await auditService.getAudits();
    this.departments = await orgService.getDepartments();
    this.employees = await authService.getEmployees();
    this.categories = await orgService.getCategories();

    if (this.audits.length > 0 && !this.selectedAuditId) {
      this.selectedAuditId = this.audits[0].id;
    }

    if (this.selectedAuditId) {
      this.auditItems = await auditService.getAuditItems(this.selectedAuditId);
    }
  }

  async render() {
    await this.loadData();

    // Audit cycles listing
    const auditCyclesOptions = this.audits.map(aud => `
      <option value="${aud.id}" ${aud.id === this.selectedAuditId ? 'selected' : ''}>
        ${aud.name} [${aud.status}]
      </option>
    `).join('');

    // Checkpoint Items list
    const activeAudit = this.audits.find(a => a.id === this.selectedAuditId);
    let itemsHtml = '';
    
    if (activeAudit) {
      const isLocked = activeAudit.status === 'Closed';
      const canVerify = activeAudit.auditorIds.includes(this.user.id) || this.user.role === 'Admin';

      itemsHtml = this.auditItems.map(item => {
        let statusBadge = 'badge-muted';
        if (item.status === 'Verified') statusBadge = 'badge-emerald';
        if (item.status === 'Missing') statusBadge = 'badge-crimson';
        if (item.status === 'Damaged') statusBadge = 'badge-amber';

        return `
          <tr>
            <td><span style="font-family:monospace; font-weight:600; color:var(--accent-blue);">${item.assetTag}</span></td>
            <td>
              <div style="font-weight:600;">${item.assetName}</div>
              <div style="font-size:0.75rem; color:var(--text-muted);">S/N: ${item.assetSerial}</div>
            </td>
            <td>${item.assetLocation}</td>
            <td>${item.holderName}</td>
            <td><span class="badge ${statusBadge}">${item.status}</span></td>
            <td>
              ${isLocked ? `
                <span style="font-size:0.85rem; color:var(--text-secondary);">${item.notes || '—'}</span>
              ` : canVerify ? `
                <div style="display:flex; align-items:center; gap:8px;">
                  <button class="btn btn-success btn-small btn-mark-item" data-aid="${item.assetId}" data-status="Verified">Verify</button>
                  <button class="btn btn-danger btn-small btn-mark-item" data-aid="${item.assetId}" data-status="Missing">Missing</button>
                  <button class="btn btn-secondary btn-small btn-mark-item" style="border-color:var(--accent-amber); color:var(--accent-amber);" data-aid="${item.assetId}" data-status="Damaged">Damaged</button>
                  <input type="text" placeholder="Check notes..." class="form-control item-notes-input" style="padding: 4px 8px; font-size:0.8rem; width:150px;" data-aid="${item.assetId}" value="${item.notes}">
                </div>
              ` : `
                <span style="font-size:0.85rem; color:var(--text-muted);">View-only (Not assigned)</span>
              `}
            </td>
          </tr>
        `;
      }).join('');
    }

    // Discrepancy report list html
    let discrepancyHtml = '';
    if (activeAudit) {
      const discrepancies = activeAudit.status === 'Closed' 
        ? activeAudit.discrepancies 
        : this.auditItems.filter(item => item.status === 'Missing' || item.status === 'Damaged').map(item => ({
            tag: item.assetTag,
            name: item.assetName,
            issue: item.status === 'Missing' ? 'Asset is Missing' : 'Asset is Damaged',
            notes: item.notes
          }));

      discrepancyHtml = discrepancies.map(disc => `
        <div style="display:flex; justify-content:space-between; align-items:center; padding: 10px; border-bottom: 1px solid var(--border-color); font-size:0.85rem;">
          <div>
            <span style="font-family:monospace; color:var(--accent-crimson); font-weight:600; margin-right:10px;">[${disc.tag}]</span>
            <strong>${disc.name}</strong> — <span style="color:var(--accent-amber);">${disc.issue}</span>
          </div>
          <span style="font-size:0.8rem; color:var(--text-secondary); italic;">"${disc.notes || 'None'}"</span>
        </div>
      `).join('');
    }

    const deptOptions = this.departments.map(d => `<option value="${d.id}">${d.name}</option>`).join('');
    const categoryOptions = this.categories.map(c => `<option value="${c.name}">${c.name}</option>`).join('');
    const auditorOptions = this.employees.filter(e => e.role === 'Admin' || e.role === 'Asset Manager' || e.role === 'Department Head').map(e => `<option value="${e.id}">${e.name} (${e.role})</option>`).join('');

    return `
      <h2 class="view-title">
        <span>Asset Audits & Inventory Checking</span>
        ${this.user.role === 'Admin' ? `<button class="btn btn-primary" id="btnOpenCreateModal">➕ New Audit Cycle</button>` : ''}
      </h2>

      <!-- Audit Cycle Inspector Layout -->
      <div style="display:flex; gap:20px; align-items:center; margin-bottom:24px;">
        <label for="auditCycleSelect" style="font-weight:600; color:var(--text-secondary);">Active Cycle Inspector:</label>
        <select id="auditCycleSelect" class="form-control" style="width: 320px; margin-bottom:0;">
          ${auditCyclesOptions || '<option value="">No Audit Cycles Registered</option>'}
        </select>
        
        ${activeAudit && activeAudit.status === 'Active' && this.user.role === 'Admin' ? `
          <button class="btn btn-danger" id="btnCloseAuditCycle" data-aid="${activeAudit.id}">🔒 Close & Lock Cycle</button>
        ` : ''}
      </div>

      ${activeAudit ? `
        <!-- Main Inventory Check & Discrepancies Grid -->
        <div style="display:flex; flex-direction:column; gap:24px;">
          
          <!-- Discrepancy warning banner -->
          <div class="panel" style="border-color: rgba(245, 158, 11, 0.2); background: rgba(245, 158, 11, 0.02);">
            <div class="panel-title" style="color: var(--accent-amber);">Live Discrepancy List</div>
            <div style="display:flex; flex-direction:column;">
              ${discrepancyHtml || '<div style="color:var(--text-muted); font-size:0.85rem; padding: 10px;">No discrepancies flagged in this cycle scope. All verified.</div>'}
            </div>
          </div>

          <!-- Checklist Table -->
          <div class="panel">
            <div class="panel-title">Asset Verification Checklist</div>
            <div class="table-container" style="margin-top:0;">
              <table>
                <thead>
                  <tr>
                    <th>Tag</th>
                    <th>Asset Details</th>
                    <th>Designated Location</th>
                    <th>Current Holder</th>
                    <th>Verification Check</th>
                    <th>Inspection Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${itemsHtml || '<tr><td colspan="6" style="text-align:center;">No assets found inside this audit cycle scope.</td></tr>'}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      ` : ''}

      <!-- Create Cycle Dialog -->
      <div class="dialog-overlay ${this.isCreateModalOpen ? 'open' : ''}" id="createAuditModal">
        <div class="dialog-content">
          <div class="dialog-header">
            <h3>Establish Audit Cycle</h3>
            <button class="close-drawer" id="closeCreateModal">×</button>
          </div>
          <form id="createAuditForm">
            <div class="form-group">
              <label for="audName">Audit Title</label>
              <input type="text" id="audName" class="form-control" required placeholder="e.g. Q3 Electronics Check">
            </div>

            <div class="form-row">
              <div class="form-group">
                <label for="audDept">Scope Department</label>
                <select id="audDept" class="form-control">
                  <option value="">All Departments</option>
                  ${deptOptions}
                </select>
              </div>
              <div class="form-group">
                <label for="audCategory">Scope Category</label>
                <select id="audCategory" class="form-control">
                  <option value="">All Categories</option>
                  ${categoryOptions}
                </select>
              </div>
            </div>

            <div class="form-group">
              <label for="audLocation">Scope Location</label>
              <input type="text" id="audLocation" class="form-control" placeholder="e.g. Floor 3 (Optional)">
            </div>

            <div class="form-row">
              <div class="form-group">
                <label for="audStart">Start Date</label>
                <input type="date" id="audStart" class="form-control" required value="${new Date().toISOString().split('T')[0]}">
              </div>
              <div class="form-group">
                <label for="audEnd">End Date</label>
                <input type="date" id="audEnd" class="form-control" required value="${new Date(Date.now() + 30*24*3600*1000).toISOString().split('T')[0]}">
              </div>
            </div>

            <div class="form-group">
              <label for="audAuditor">Assign Inspector Auditor</label>
              <select id="audAuditor" class="form-control" required>
                <option value="">Select Auditor</option>
                ${auditorOptions}
              </select>
            </div>

            <div class="dialog-actions">
              <button type="button" class="btn btn-secondary" id="btnCancelCreate">Cancel</button>
              <button type="submit" class="btn btn-primary">Create Audit Cycle</button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  bindEvents(container) {
    // Audit Cycle selection change
    const cycleSelect = container.querySelector('#auditCycleSelect');
    if (cycleSelect) {
      cycleSelect.addEventListener('change', (e) => {
        this.selectedAuditId = e.target.value;
        this.renderViewMount(container);
      });
    }

    // Open/Close Create Modal
    const btnOpenCreate = container.querySelector('#btnOpenCreateModal');
    if (btnOpenCreate) {
      btnOpenCreate.addEventListener('click', () => {
        this.isCreateModalOpen = true;
        this.renderViewMount(container);
      });
    }
    const closeCreate = container.querySelector('#closeCreateModal');
    if (closeCreate) {
      closeCreate.addEventListener('click', () => {
        this.isCreateModalOpen = false;
        this.renderViewMount(container);
      });
    }
    const btnCancelCreate = container.querySelector('#btnCancelCreate');
    if (btnCancelCreate) {
      btnCancelCreate.addEventListener('click', () => {
        this.isCreateModalOpen = false;
        this.renderViewMount(container);
      });
    }
    const createModal = container.querySelector('#createAuditModal');
    if (createModal) {
      createModal.addEventListener('click', (e) => {
        if (e.target === createModal) {
          this.isCreateModalOpen = false;
          this.renderViewMount(container);
        }
      });
    }

    // Submit Create Cycle Form
    const createForm = container.querySelector('#createAuditForm');
    if (createForm) {
      createForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = container.querySelector('#audName').value;
        const deptId = container.querySelector('#audDept').value || null;
        const categoryId = container.querySelector('#audCategory').value || null;
        const location = container.querySelector('#audLocation').value || '';
        const start = container.querySelector('#audStart').value;
        const end = container.querySelector('#audEnd').value;
        const auditorId = container.querySelector('#audAuditor').value;

        try {
          const newCycle = await auditService.createAuditCycle(name, deptId, categoryId, location, start, end, [auditorId]);
          window.showToast('Audit Cycle established successfully', 'success');
          this.isCreateModalOpen = false;
          this.selectedAuditId = newCycle.id;
          this.renderViewMount(container);
        } catch (err) {
          window.showToast(err.message, 'danger');
        }
      });
    }

    // Mark Item verification status
    container.querySelectorAll('.btn-mark-item').forEach(btn => {
      btn.addEventListener('click', async () => {
        const assetId = btn.getAttribute('data-aid');
        const status = btn.getAttribute('data-status');
        
        // Find notes input matching this asset
        const notesInput = container.querySelector(`.item-notes-input[data-aid="${assetId}"]`);
        const notes = notesInput ? notesInput.value : '';

        try {
          await auditService.markAuditItem(this.selectedAuditId, assetId, status, notes);
          window.showToast(`Asset checkpoint marked ${status}`, 'success');
          this.renderViewMount(container);
        } catch (err) {
          window.showToast(err.message, 'danger');
        }
      });
    });

    // Auto-save check notes on change
    container.querySelectorAll('.item-notes-input').forEach(input => {
      input.addEventListener('change', async () => {
        const assetId = input.getAttribute('data-aid');
        const notes = input.value;
        const itemRow = input.closest('tr');
        const activeStatusBadge = itemRow ? itemRow.querySelector('.badge') : null;
        const currentStatus = activeStatusBadge ? activeStatusBadge.textContent.trim() : 'Pending';

        try {
          await auditService.markAuditItem(this.selectedAuditId, assetId, currentStatus, notes);
          window.showToast('Audit check note updated', 'success');
        } catch (err) {
          console.error(err);
        }
      });
    });

    // Close and Lock Cycle
    const btnCloseCycle = container.querySelector('#btnCloseAuditCycle');
    if (btnCloseCycle) {
      btnCloseCycle.addEventListener('click', async () => {
        const aid = btnCloseCycle.getAttribute('data-aid');
        try {
          await auditService.closeAuditCycle(aid);
          window.showToast('Audit cycle closed and discrepancy reports compiled successfully!', 'success');
          this.renderViewMount(container);
        } catch (err) {
          window.showToast(err.message, 'danger');
        }
      });
    }
  }

  async renderViewMount(container) {
    const mountPoint = container.querySelector('#view-mount-point') || container;
    mountPoint.innerHTML = await this.render();
    this.bindEvents(container);
  }
}
