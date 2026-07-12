import { authService } from '../services/authService.js';
import { assetService } from '../services/assetService.js';
import { allocationService } from '../services/allocationService.js';
import { bookingService } from '../services/bookingService.js';
import { maintenanceService } from '../services/maintenanceService.js';
import { logService } from '../services/logService.js';

export class DashboardView {
  constructor(onNavigate) {
    this.onNavigate = onNavigate;
    this.user = authService.getCurrentUser();
  }

  async render() {
    const [assets, allocations, bookings, maintenance, transfers, logsResult] = await Promise.all([
      assetService.getAssets(),
      allocationService.getAllocations(),
      bookingService.getBookings(),
      maintenanceService.getMaintenanceRequests(),
      allocationService.getPendingTransfers(),
      logService.getLogs(1, 5)
    ]);
    
    // KPI Math
    const totalAvailable = assets.filter(a => a.status === 'Available').length;
    const totalAllocated = assets.filter(a => a.status === 'Allocated').length;
    const underMaintenance = assets.filter(a => a.status === 'Under Maintenance').length;
    const activeBookings = bookings.filter(b => b.status === 'Upcoming' || b.status === 'Ongoing').length;
    const pendingTransfers = transfers.length;

    // Overdue Return Math
    const todayStr = new Date().toISOString().split('T')[0];
    const overdueAllocations = allocations.filter(a => 
      a.status === 'Active' && 
      a.expectedReturnDate && 
      a.expectedReturnDate < todayStr
    );
    const overdueCount = overdueAllocations.length;

    // Build recent activities HTML
    const activityHtml = logsResult.items.map(log => {
      let dotColor = 'var(--text-muted)';
      if (log.action.includes('REGISTRATION') || log.action.includes('CREATE')) dotColor = 'var(--accent-emerald)';
      if (log.action.includes('ALLOCATION') || log.action.includes('TRANSFER')) dotColor = 'var(--accent-blue)';
      if (log.action.includes('MAINTENANCE')) dotColor = 'var(--accent-amber)';
      if (log.action.includes('AUDIT')) dotColor = 'var(--accent-violet)';
      if (log.action.includes('FAIL') || log.action.includes('REJECT')) dotColor = 'var(--accent-crimson)';

      const timeAgo = this.formatTimeAgo(log.timestamp);

      return `
        <div class="activity-item">
          <div class="activity-dot" style="background-color: ${dotColor}"></div>
          <div class="activity-content">
            <div class="activity-text"><strong>${log.userName}</strong>: ${log.details}</div>
            <div class="activity-time">${timeAgo} (${new Date(log.timestamp).toLocaleString()})</div>
          </div>
        </div>
      `;
    }).join('');

    // Overdue banner
    const overdueBannerHtml = overdueCount > 0 ? `
      <div class="alert-banner alert-banner-danger" style="margin-bottom: 24px;">
        <div style="display:flex; align-items:center; gap: 10px;">
          <span>🚨</span>
          <span><strong>Critical Overdue Alert</strong>: There are ${overdueCount} assets currently past their expected return date.</span>
        </div>
        <button class="btn btn-danger btn-small" id="btnGoToAllocations">Resolve Now</button>
      </div>
    ` : '';

    return `
      <h2 class="view-title">
        <span>Dashboard Overview</span>
        <span style="font-size: 0.95rem; font-weight: 500; color: var(--text-secondary);">Today: ${new Date().toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</span>
      </h2>

      ${overdueBannerHtml}

      <!-- Statistics KPI Cards Grid -->
      <div class="dashboard-grid">
        <div class="kpi-card">
          <div class="kpi-header">
            <span>Assets Available</span>
            <span class="kpi-icon" style="background: rgba(16, 185, 129, 0.1); color: var(--accent-emerald);">🏷️</span>
          </div>
          <div class="kpi-value" style="color: var(--accent-emerald);">${totalAvailable}</div>
          <div class="kpi-footer">Ready for allocation</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-header">
            <span>Assets Allocated</span>
            <span class="kpi-icon" style="background: rgba(59, 130, 246, 0.1); color: var(--accent-blue);">👤</span>
          </div>
          <div class="kpi-value" style="color: var(--accent-blue);">${totalAllocated}</div>
          <div class="kpi-footer">Currently checked out</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-header">
            <span>Under Maintenance</span>
            <span class="kpi-icon" style="background: rgba(245, 158, 11, 0.1); color: var(--accent-amber);">🔧</span>
          </div>
          <div class="kpi-value" style="color: var(--accent-amber);">${underMaintenance}</div>
          <div class="kpi-footer">Undergoing active repairs</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-header">
            <span>Active Bookings</span>
            <span class="kpi-icon" style="background: rgba(139, 92, 246, 0.1); color: var(--accent-violet);">📅</span>
          </div>
          <div class="kpi-value" style="color: var(--accent-violet);">${activeBookings}</div>
          <div class="kpi-footer">Rooms & vehicles booked</div>
        </div>

        <div class="kpi-card" style="border-color: ${overdueCount > 0 ? 'rgba(239, 68, 68, 0.4)' : 'var(--border-color)'};">
          <div class="kpi-header">
            <span>Overdue Returns</span>
            <span class="kpi-icon" style="background: ${overdueCount > 0 ? 'rgba(239, 68, 68, 0.2)' : 'rgba(255,255,255,0.05)'}; color: var(--accent-crimson);">⚠️</span>
          </div>
          <div class="kpi-value" style="color: var(--accent-crimson);">${overdueCount}</div>
          <div class="kpi-footer">${overdueCount > 0 ? 'Urgent return needed' : 'All returns on schedule'}</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-header">
            <span>Pending Transfers</span>
            <span class="kpi-icon" style="background: rgba(255,255,255,0.05); color: var(--text-secondary);">🔄</span>
          </div>
          <div class="kpi-value">${pendingTransfers}</div>
          <div class="kpi-footer">Awaiting manager approval</div>
        </div>
      </div>

      <!-- Quick Actions and Activity Logs Layout -->
      <div class="dashboard-columns">
        <div class="panel">
          <div class="panel-title">
            <span>Recent Activity Feed</span>
            <button class="btn btn-secondary btn-small" id="btnGoToLogs">View All Logs</button>
          </div>
          
          <div class="activity-feed">
            ${activityHtml || '<div style="color:var(--text-muted); text-align:center; padding: 20px;">No recent activities found.</div>'}
          </div>
        </div>

        <div class="panel" style="display: flex; flex-direction: column; gap: 20px;">
          <div class="panel-title">Quick Actions</div>
          
          <div class="quick-actions">
            ${['Admin', 'Asset Manager'].includes(this.user.role) ? `
              <button class="action-btn" id="qaRegisterAsset">
                <span class="action-icon">➕</span>
                <div>
                  <div style="font-weight:600;">Register New Asset</div>
                  <div style="font-size:0.75rem; color:var(--text-muted);">Enroll new equipment in central register</div>
                </div>
              </button>
            ` : ''}

            <button class="action-btn" id="qaBookResource">
              <span class="action-icon">📆</span>
              <div>
                <div style="font-weight:600;">Book Shared Resource</div>
                <div style="font-size:0.75rem; color:var(--text-muted);">Reserve conference rooms or company vehicles</div>
              </div>
            </button>

            <button class="action-btn" id="qaRaiseMaintenance">
              <span class="action-icon">🔧</span>
              <div>
                <div style="font-weight:600;">Request Maintenance</div>
                <div style="font-size:0.75rem; color:var(--text-muted);">Report hardware issues or repair requests</div>
              </div>
            </button>

            <button class="action-btn" id="qaViewDirectory">
              <span class="action-icon">🔍</span>
              <div>
                <div style="font-weight:600;">Search Asset Directory</div>
                <div style="font-size:0.75rem; color:var(--text-muted);">Search by tag, category, status, or serial number</div>
              </div>
            </button>
          </div>
        </div>
      </div>
    `;
  }

  bindEvents(container) {
    // Navigate links from activity/overdue buttons
    const btnGoToAllocations = container.querySelector('#btnGoToAllocations');
    if (btnGoToAllocations) {
      btnGoToAllocations.addEventListener('click', () => this.onNavigate('allocation'));
    }

    const btnGoToLogs = container.querySelector('#btnGoToLogs');
    if (btnGoToLogs) {
      btnGoToLogs.addEventListener('click', () => this.onNavigate('logs'));
    }

    // Quick Actions
    const qaRegisterAsset = container.querySelector('#qaRegisterAsset');
    if (qaRegisterAsset) {
      qaRegisterAsset.addEventListener('click', () => this.onNavigate('assets', { openRegisterModal: true }));
    }

    const qaBookResource = container.querySelector('#qaBookResource');
    if (qaBookResource) {
      qaBookResource.addEventListener('click', () => this.onNavigate('booking', { openBookingModal: true }));
    }

    const qaRaiseMaintenance = container.querySelector('#qaRaiseMaintenance');
    if (qaRaiseMaintenance) {
      qaRaiseMaintenance.addEventListener('click', () => this.onNavigate('maintenance', { openRaiseModal: true }));
    }

    const qaViewDirectory = container.querySelector('#qaViewDirectory');
    if (qaViewDirectory) {
      qaViewDirectory.addEventListener('click', () => this.onNavigate('assets'));
    }
  }

  formatTimeAgo(isoString) {
    const diffMs = Date.now() - new Date(isoString).getTime();
    const diffMin = Math.floor(diffMs / 60000);
    const diffHrs = Math.floor(diffMin / 6000);
    
    if (diffMin < 1) return 'Just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    if (diffHrs < 24) return `${diffHrs}h ago`;
    return `${Math.floor(diffHrs / 24)}d ago`;
  }
}
