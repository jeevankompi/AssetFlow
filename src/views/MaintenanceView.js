import { authService } from '../services/authService.js';
import { assetService } from '../services/assetService.js';
import { maintenanceService } from '../services/maintenanceService.js';

export class MaintenanceView {
  constructor(options = {}) {
    this.user = authService.getCurrentUser();
    this.requests = [];
    this.assets = [];
    
    // UI Modal state
    this.isRaiseModalOpen = !!options.openRaiseModal;
    this.isActionModalOpen = false;
    
    this.selectedRequest = null;
  }

  async loadData() {
    this.requests = await maintenanceService.getMaintenanceRequests();
    this.assets = await assetService.getAssets();
  }

  async render() {
    await this.loadData();

    // Group requests by status columns
    const columns = {
      'Pending': [],
      'Approved': [],
      'Technician Assigned': [],
      'In Progress': [],
      'Resolved': []
    };

    this.requests.forEach(r => {
      if (columns[r.status] !== undefined) {
        columns[r.status].push(r);
      }
    });

    const isManager = ['Admin', 'Asset Manager'].includes(this.user.role);

    // Build kanban board columns HTML
    const boardHtml = Object.entries(columns).map(([colName, colRequests]) => {
      const cardsHtml = colRequests.map(r => {
        let priBadge = 'badge-muted';
        if (r.priority === 'High') priBadge = 'badge-crimson';
        if (r.priority === 'Medium') priBadge = 'badge-amber';
        if (r.priority === 'Low') priBadge = 'badge-blue';

        return `
          <div class="maintenance-card btn-trigger-action" data-rid="${r.id}">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
              <span style="font-family:monospace; font-size:0.8rem; font-weight:600; color:var(--accent-blue);">${r.assetTag}</span>
              <span class="badge ${priBadge}" style="padding:2px 6px; font-size:0.65rem;">${r.priority}</span>
            </div>
            <h4>${r.assetName}</h4>
            <p class="maintenance-desc">${r.description}</p>
            <div style="font-size:0.75rem; color:var(--text-muted); margin-top:6px; display:flex; justify-content:space-between;">
              <span>By: ${r.requesterName}</span>
              <span>${new Date(r.requestedAt).toLocaleDateString()}</span>
            </div>
            ${r.technicianName ? `
              <div style="font-size:0.75rem; color:var(--accent-blue); margin-top:4px; font-weight:500;">
                🛠️ Tech: ${r.technicianName}
              </div>
            ` : ''}
          </div>
        `;
      }).join('');

      return `
        <div class="kanban-column">
          <div class="kanban-column-title">
            <span>${colName}</span>
            <span class="kanban-count">${colRequests.length}</span>
          </div>
          <div class="kanban-cards">
            ${cardsHtml || '<div style="color:var(--text-muted); font-size:0.8rem; text-align:center; padding:20px; border:1px dashed var(--border-color); border-radius:var(--radius-sm);">No requests</div>'}
          </div>
        </div>
      `;
    }).join('');

    const assetsOptions = this.assets.map(a => `<option value="${a.id}">${a.name} [${a.tag}]</option>`).join('');

    return `
      <h2 class="view-title">
        <span>Maintenance & Repair Pipelines</span>
        <button class="btn btn-primary" id="btnOpenRaiseModal">🔧 Request Maintenance</button>
      </h2>

      <!-- Kanban Board -->
      <div class="kanban-board">
        ${boardHtml}
      </div>

      <!-- Request Modal -->
      <div class="dialog-overlay ${this.isRaiseModalOpen ? 'open' : ''}" id="raiseModal">
        <div class="dialog-content">
          <div class="dialog-header">
            <h3>Request Maintenance</h3>
            <button class="close-drawer" id="closeRaiseModal">×</button>
          </div>
          <form id="raiseForm">
            <div class="form-group">
              <label for="mntAssetId">Select Asset</label>
              <select id="mntAssetId" class="form-control" required>
                <option value="">Select Asset</option>
                ${assetsOptions}
              </select>
            </div>

            <div class="form-group">
              <label for="mntPriority">Priority Level</label>
              <select id="mntPriority" class="form-control" required>
                <option value="Low">Low</option>
                <option value="Medium" selected>Medium</option>
                <option value="High">High - Urgent Repair</option>
              </select>
            </div>

            <div class="form-group">
              <label for="mntDescription">Defect Description</label>
              <textarea id="mntDescription" class="form-control" rows="4" placeholder="Detail the technical failure or damage..." required></textarea>
            </div>

            <div class="dialog-actions">
              <button type="button" class="btn btn-secondary" id="btnCancelRaise">Cancel</button>
              <button type="submit" class="btn btn-primary">File Request</button>
            </div>
          </form>
        </div>
      </div>

      <!-- Action / Inspection Modal -->
      ${this.renderActionModal()}
    `;
  }

  renderActionModal() {
    if (!this.selectedRequest) return '';
    const r = this.selectedRequest;
    const isManager = ['Admin', 'Asset Manager'].includes(this.user.role);

    let actionButtonsHtml = '';
    
    if (r.status === 'Pending') {
      if (isManager) {
        actionButtonsHtml = `
          <button class="btn btn-success btn-approve-req" data-rid="${r.id}">Approve Request</button>
          <button class="btn btn-danger btn-reject-req" data-rid="${r.id}">Reject Request</button>
        `;
      } else {
        actionButtonsHtml = `<div style="color:var(--text-secondary); font-size:0.9rem;">Awaiting Asset Manager approval.</div>`;
      }
    } else if (r.status === 'Approved') {
      if (isManager) {
        actionButtonsHtml = `
          <div style="width:100%;">
            <label for="assignTechInput" style="display:block; font-size:0.8rem; margin-bottom:8px; color:var(--text-secondary);">Assign Technician Name</label>
            <div style="display:flex; gap:10px;">
              <input type="text" id="assignTechInput" class="form-control" placeholder="e.g. Mike Henderson" required style="flex:1;">
              <button class="btn btn-primary btn-assign-req" data-rid="${r.id}">Assign</button>
            </div>
          </div>
        `;
      } else {
        actionButtonsHtml = `<div style="color:var(--text-secondary); font-size:0.9rem;">Approved! Awaiting technician assignment.</div>`;
      }
    } else if (r.status === 'Technician Assigned') {
      if (isManager) {
        actionButtonsHtml = `
          <button class="btn btn-primary btn-start-req" data-rid="${r.id}">Start Repair Work</button>
        `;
      } else {
        actionButtonsHtml = `<div style="color:var(--text-secondary); font-size:0.9rem;">Technician ${r.technicianName} assigned. Awaiting repair work to start.</div>`;
      }
    } else if (r.status === 'In Progress') {
      if (isManager) {
        actionButtonsHtml = `
          <button class="btn btn-success btn-resolve-req" data-rid="${r.id}">Mark Repairs Resolved</button>
        `;
      } else {
        actionButtonsHtml = `<div style="color:var(--text-secondary); font-size:0.9rem;">Repair work in progress by ${r.technicianName}.</div>`;
      }
    } else {
      actionButtonsHtml = `
        <div style="color:var(--accent-emerald); font-weight:600; display:flex; align-items:center; gap:8px;">
          <span>✅</span> Repairs Resolved on ${new Date(r.resolvedAt).toLocaleDateString()}
        </div>
      `;
    }

    return `
      <div class="dialog-overlay ${this.isActionModalOpen ? 'open' : ''}" id="actionModal">
        <div class="dialog-content">
          <div class="dialog-header">
            <h3>Maintenance Incident Ticket</h3>
            <button class="close-drawer" id="closeActionModal">×</button>
          </div>
          
          <div style="display:flex; flex-direction:column; gap:16px; margin-bottom:20px;">
            <div>
              <div style="font-size:0.85rem; color:var(--text-muted); font-family:monospace; margin-bottom:2px;">TICKET ID: ${r.id}</div>
              <h4 style="font-size:1.15rem;">${r.assetName} [${r.assetTag}]</h4>
            </div>
            
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:15px; font-size:0.9rem; padding:12px; background:rgba(0,0,0,0.15); border-radius:var(--radius-sm);">
              <div>
                <span style="color:var(--text-secondary);">Raised By:</span><br>
                <strong>${r.requesterName}</strong>
              </div>
              <div>
                <span style="color:var(--text-secondary);">Priority:</span><br>
                <strong>${r.priority}</strong>
              </div>
              <div>
                <span style="color:var(--text-secondary);">Current Status:</span><br>
                <span class="badge badge-amber" style="margin-top:4px;">${r.status}</span>
              </div>
              <div>
                <span style="color:var(--text-secondary);">Raised Date:</span><br>
                <strong>${new Date(r.requestedAt).toLocaleDateString()}</strong>
              </div>
            </div>

            <div>
              <div style="font-size:0.8rem; font-weight:600; text-transform:uppercase; color:var(--text-muted); margin-bottom:6px;">Issue Details:</div>
              <p style="font-size:0.95rem; line-height:1.5; background:rgba(255,255,255,0.02); padding:10px; border-radius:4px; border:1px solid var(--border-color);">${r.description}</p>
            </div>
          </div>

          <div class="dialog-actions" style="margin-top:24px; padding-top:16px; border-top:1px solid var(--border-color);">
            ${actionButtonsHtml}
          </div>
        </div>
      </div>
    `;
  }

  bindEvents(container) {
    // Open Raise Modal
    const btnOpenRaise = container.querySelector('#btnOpenRaiseModal');
    if (btnOpenRaise) {
      btnOpenRaise.addEventListener('click', () => {
        this.isRaiseModalOpen = true;
        this.renderViewMount(container);
      });
    }

    // Close Raise Modal
    const closeRaise = container.querySelector('#closeRaiseModal');
    if (closeRaise) {
      closeRaise.addEventListener('click', () => {
        this.isRaiseModalOpen = false;
        this.renderViewMount(container);
      });
    }
    const cancelRaise = container.querySelector('#btnCancelRaise');
    if (cancelRaise) {
      cancelRaise.addEventListener('click', () => {
        this.isRaiseModalOpen = false;
        this.renderViewMount(container);
      });
    }
    const raiseModal = container.querySelector('#raiseModal');
    if (raiseModal) {
      raiseModal.addEventListener('click', (e) => {
        if (e.target === raiseModal) {
          this.isRaiseModalOpen = false;
          this.renderViewMount(container);
        }
      });
    }

    // Submit Raise Form
    const raiseForm = container.querySelector('#raiseForm');
    if (raiseForm) {
      raiseForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const assetId = container.querySelector('#mntAssetId').value;
        const priority = container.querySelector('#mntPriority').value;
        const description = container.querySelector('#mntDescription').value;

        try {
          await maintenanceService.raiseRequest(assetId, description, priority);
          window.showToast('Maintenance request filed successfully', 'success');
          this.isRaiseModalOpen = false;
          this.renderViewMount(container);
        } catch (err) {
          window.showToast(err.message, 'danger');
        }
      });
    }

    // Open Action Modal (clicking kanban card)
    container.querySelectorAll('.btn-trigger-action').forEach(card => {
      card.addEventListener('click', () => {
        const id = card.getAttribute('data-rid');
        this.selectedRequest = this.requests.find(r => r.id === id);
        this.isActionModalOpen = true;
        this.renderViewMount(container);
      });
    });

    // Close Action Modal
    const closeAction = container.querySelector('#closeActionModal');
    if (closeAction) {
      closeAction.addEventListener('click', () => {
        this.isActionModalOpen = false;
        this.selectedRequest = null;
        this.renderViewMount(container);
      });
    }
    const actionModal = container.querySelector('#actionModal');
    if (actionModal) {
      actionModal.addEventListener('click', (e) => {
        if (e.target === actionModal) {
          this.isActionModalOpen = false;
          this.selectedRequest = null;
          this.renderViewMount(container);
        }
      });
    }

    // Manager Actions: Approve Request
    const btnApprove = container.querySelector('.btn-approve-req');
    if (btnApprove) {
      btnApprove.addEventListener('click', async () => {
        const rid = btnApprove.getAttribute('data-rid');
        try {
          await maintenanceService.approveRequest(rid);
          window.showToast('Maintenance request approved! Asset marked Under Maintenance.', 'success');
          this.isActionModalOpen = false;
          this.selectedRequest = null;
          this.renderViewMount(container);
        } catch (err) {
          window.showToast(err.message, 'danger');
        }
      });
    }

    // Manager Actions: Reject Request
    const btnReject = container.querySelector('.btn-reject-req');
    if (btnReject) {
      btnReject.addEventListener('click', async () => {
        const rid = btnReject.getAttribute('data-rid');
        try {
          await maintenanceService.rejectRequest(rid);
          window.showToast('Maintenance request rejected', 'warning');
          this.isActionModalOpen = false;
          this.selectedRequest = null;
          this.renderViewMount(container);
        } catch (err) {
          window.showToast(err.message, 'danger');
        }
      });
    }

    // Manager Actions: Assign Tech
    const btnAssign = container.querySelector('.btn-assign-req');
    if (btnAssign) {
      btnAssign.addEventListener('click', async () => {
        const rid = btnAssign.getAttribute('data-rid');
        const techName = container.querySelector('#assignTechInput').value;
        if (!techName) {
          window.showToast('Please type a technician name', 'warning');
          return;
        }

        try {
          await maintenanceService.assignTechnician(rid, techName);
          window.showToast('Technician assigned successfully', 'success');
          this.isActionModalOpen = false;
          this.selectedRequest = null;
          this.renderViewMount(container);
        } catch (err) {
          window.showToast(err.message, 'danger');
        }
      });
    }

    // Technician Actions: Start Work
    const btnStart = container.querySelector('.btn-start-req');
    if (btnStart) {
      btnStart.addEventListener('click', async () => {
        const rid = btnStart.getAttribute('data-rid');
        try {
          await maintenanceService.startWork(rid);
          window.showToast('Work started on asset', 'success');
          this.isActionModalOpen = false;
          this.selectedRequest = null;
          this.renderViewMount(container);
        } catch (err) {
          window.showToast(err.message, 'danger');
        }
      });
    }

    // Technician Actions: Resolve Request
    const btnResolve = container.querySelector('.btn-resolve-req');
    if (btnResolve) {
      btnResolve.addEventListener('click', async () => {
        const rid = btnResolve.getAttribute('data-rid');
        try {
          await maintenanceService.resolveRequest(rid);
          window.showToast('Repairs completed. Asset is back online!', 'success');
          this.isActionModalOpen = false;
          this.selectedRequest = null;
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
