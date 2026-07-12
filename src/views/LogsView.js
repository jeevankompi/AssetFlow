import { authService } from '../services/authService.js';
import { logService } from '../services/logService.js';

export class LogsView {
  constructor() {
    this.user = authService.getCurrentUser();
    
    // Logs state
    this.logs = [];
    this.totalLogs = 0;
    this.totalPages = 1;
    this.currentPage = 1;
    this.pageSize = 15;

    // Notifications state
    this.notifications = [];
  }

  async loadData() {
    const logsResult = await logService.getLogs(this.currentPage, this.pageSize);
    this.logs = logsResult.items;
    this.totalLogs = logsResult.total;
    this.totalPages = logsResult.pages;

    this.notifications = await logService.getNotifications(this.user.id);
  }

  async render() {
    await this.loadData();

    // Renders active notification feed HTML
    const notificationsHtml = this.notifications.map(n => `
      <div style="display:flex; justify-content:space-between; align-items:flex-start; padding: 14px; background: ${n.read ? 'rgba(255,255,255,0.01)' : 'rgba(59, 130, 246, 0.04)'}; border: 1px solid ${n.read ? 'var(--border-color)' : 'rgba(59, 130, 246, 0.2)'}; border-radius: var(--radius-sm); font-size:0.9rem;" class="notification-item-row" data-nid="${n.id}">
        <div style="flex:1;">
          <div style="font-weight:600; display:flex; align-items:center; gap:8px;">
            ${!n.read ? '<span style="display:inline-block; width:6px; height:6px; border-radius:50%; background-color:var(--accent-blue);"></span>' : ''}
            ${n.title}
          </div>
          <div style="color:var(--text-secondary); margin-top:4px; font-size:0.85rem;">${n.message}</div>
          <div style="color:var(--text-muted); font-size:0.75rem; margin-top:6px;">${new Date(n.timestamp).toLocaleString()}</div>
        </div>
        ${!n.read ? `
          <button class="btn btn-secondary btn-small btn-read-ntf" data-nid="${n.id}" style="padding:2px 8px; font-size:0.75rem;">Mark Read</button>
        ` : ''}
      </div>
    `).join('');

    // Renders paginated audit logs table rows HTML
    const logRowsHtml = this.logs.map(l => {
      let actionBadge = 'badge-muted';
      const action = l.action;
      if (action.includes('LOGIN') || action.includes('LOGOUT')) {
        actionBadge = 'badge-muted';
      } else if (action.includes('CREATE') || action.includes('REGISTRATION') || action.includes('SIGNUP') || action.includes('RESOLVED') || action.includes('RETURN') || action.includes('APPROVAL')) {
        actionBadge = 'badge-emerald';
      } else if (action.includes('ALLOCATION') || action.includes('TRANSFER') || action.includes('RESCHEDULE')) {
        actionBadge = 'badge-blue';
      } else if (action.includes('MAINTENANCE') || action.includes('UPDATE') || action.includes('ASSIGN') || action.includes('START') || action.includes('STATUS')) {
        actionBadge = 'badge-amber';
      } else if (action.includes('AUDIT') || action.includes('PROMOTION')) {
        actionBadge = 'badge-violet';
      } else if (action.includes('FAIL') || action.includes('REJECT') || action.includes('CANCEL') || action.includes('CLOSE')) {
        actionBadge = 'badge-crimson';
      }

      return `
        <tr>
          <td><span style="font-size:0.8rem; color:var(--text-muted);">${new Date(l.timestamp).toLocaleString()}</span></td>
          <td>
            <div style="font-weight:600; font-size:0.9rem;">${l.userName}</div>
            <div style="font-size:0.75rem; color:var(--text-secondary);">${l.userEmail}</div>
          </td>
          <td><span class="badge ${actionBadge}" style="font-size:0.7rem;">${l.action}</span></td>
          <td style="font-size:0.9rem;">${l.details}</td>
        </tr>
      `;
    }).join('');

    // Pagination buttons controls
    const paginationHtml = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-top:20px;">
        <span style="font-size:0.85rem; color:var(--text-secondary);">Showing ${(this.currentPage - 1) * this.pageSize + 1} - ${Math.min(this.currentPage * this.pageSize, this.totalLogs)} of ${this.totalLogs} entries</span>
        <div style="display:flex; gap:10px;">
          <button class="btn btn-secondary btn-small" id="btnPrevLogs" ${this.currentPage === 1 ? 'disabled' : ''}>Previous</button>
          <span style="align-self:center; font-size:0.9rem; font-weight:600;">Page ${this.currentPage} of ${this.totalPages}</span>
          <button class="btn btn-secondary btn-small" id="btnNextLogs" ${this.currentPage === this.totalPages ? 'disabled' : ''}>Next</button>
        </div>
      </div>
    `;

    return `
      <h2 class="view-title">Logs & Notifications</h2>

      <div class="dashboard-columns" style="grid-template-columns: 1.1fr 1.5fr;">
        <!-- Notification list -->
        <div class="panel" style="height: fit-content;">
          <div class="panel-title">
            <span>Your Notifications</span>
            ${this.notifications.some(n => !n.read) ? `
              <button class="btn btn-secondary btn-small" id="btnMarkAllRead">Mark All Read</button>
            ` : ''}
          </div>
          
          <div style="display:flex; flex-direction:column; gap:12px;">
            ${notificationsHtml || '<div style="color:var(--text-muted); font-size:0.9rem; text-align:center; padding:20px;">No notifications found.</div>'}
          </div>
        </div>

        <!-- Audit log trails -->
        <div class="panel">
          <div class="panel-title">System Audit Trail Logs</div>
          <div class="table-container" style="margin-top:0; max-height:420px; overflow-y:auto;">
            <table>
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Performed By</th>
                  <th>Action Type</th>
                  <th>Transaction Details</th>
                </tr>
              </thead>
              <tbody>
                ${logRowsHtml || '<tr><td colspan="4" style="text-align:center;">No logs found.</td></tr>'}
              </tbody>
            </table>
          </div>
          ${paginationHtml}
        </div>
      </div>
    `;
  }

  bindEvents(container) {
    // Individual Mark Read
    container.querySelectorAll('.btn-read-ntf').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const nid = btn.getAttribute('data-nid');
        try {
          await logService.markAsRead(nid);
          window.showToast('Notification marked read', 'success');
          
          // Re-render
          this.renderViewMount(container);
        } catch (err) {
          window.showToast(err.message, 'danger');
        }
      });
    });

    // Mark All Read
    const btnAllRead = container.querySelector('#btnMarkAllRead');
    if (btnAllRead) {
      btnAllRead.addEventListener('click', async () => {
        try {
          await logService.markAllAsRead(this.user.id);
          window.showToast('All notifications marked read', 'success');
          this.renderViewMount(container);
        } catch (err) {
          window.showToast(err.message, 'danger');
        }
      });
    }

    // Pagination
    const btnPrev = container.querySelector('#btnPrevLogs');
    if (btnPrev && !btnPrev.disabled) {
      btnPrev.addEventListener('click', () => {
        this.currentPage--;
        this.renderViewMount(container);
      });
    }

    const btnNext = container.querySelector('#btnNextLogs');
    if (btnNext && !btnNext.disabled) {
      btnNext.addEventListener('click', () => {
        this.currentPage++;
        this.renderViewMount(container);
      });
    }
  }

  async renderViewMount(container) {
    const mountPoint = container.querySelector('#view-mount-point') || container;
    mountPoint.innerHTML = await this.render();
    this.bindEvents(container);
  }
}
