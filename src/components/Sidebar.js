import { authService } from '../services/authService.js';
import { applyLogoTransparency } from '../utils/logoHelper.js';

export class Sidebar {
  constructor(activeRoute, onNavigate) {
    this.activeRoute = activeRoute;
    this.onNavigate = onNavigate;
    this.user = authService.getCurrentUser();
  }

  render() {
    if (!this.user) return '';

    const role = this.user.role;
    
    // Define navigation items with their respective icons & role permissions
    const navItems = [
      { id: 'dashboard', label: 'Dashboard', icon: '📊', roles: ['Admin', 'Asset Manager', 'Department Head', 'Employee'] },
      { id: 'org-setup', label: 'Organization Setup', icon: '🏢', roles: ['Admin'] },
      { id: 'assets', label: 'Assets Directory', icon: '🏷️', roles: ['Admin', 'Asset Manager', 'Department Head', 'Employee'] },
      { id: 'allocation', label: 'Allocation & Transfer', icon: '🔄', roles: ['Admin', 'Asset Manager', 'Department Head', 'Employee'] },
      { id: 'booking', label: 'Resource Booking', icon: '📅', roles: ['Admin', 'Asset Manager', 'Department Head', 'Employee'] },
      { id: 'maintenance', label: 'Maintenance', icon: '🔧', roles: ['Admin', 'Asset Manager', 'Department Head', 'Employee'] },
      { id: 'audit', label: 'Asset Audit', icon: '📋', roles: ['Admin', 'Asset Manager', 'Department Head'] },
      { id: 'reports', label: 'Reports & Analytics', icon: '📈', roles: ['Admin', 'Asset Manager', 'Department Head'] },
      { id: 'logs', label: 'Activity Logs', icon: '🗒️', roles: ['Admin', 'Asset Manager', 'Department Head', 'Employee'] }
    ];

    const allowedItems = navItems.filter(item => item.roles.includes(role));

    const menuHtml = allowedItems.map(item => `
      <li class="sidebar-item">
        <a class="sidebar-link ${this.activeRoute === item.id ? 'active' : ''}" data-route="${item.id}">
          <span class="sidebar-icon">${item.icon}</span>
          <span>${item.label}</span>
        </a>
      </li>
    `).join('');

    const sidebarHtml = `
      <aside class="sidebar">
        <div class="sidebar-logo" style="display: flex; align-items: center; justify-content: center; padding: 15px 20px;">
          <img id="sidebarLogoImg" src="/logo.png" alt="AssetFlow Logo" style="max-height: 45px; max-width: 100%; object-fit: contain;">
        </div>
        
        <ul class="sidebar-menu">
          ${menuHtml}
        </ul>

        <!-- Simulation Tool for evaluating role behaviors -->
        <div style="padding: 10px; margin: 10px; background: rgba(255,255,255,0.02); border: 1px dashed var(--border-color); border-radius: var(--radius-sm); font-size: 0.8rem;">
          <div style="color: var(--text-muted); font-size: 0.75rem; margin-bottom: 6px; font-weight: 600; text-transform: uppercase;">Simulate User Role:</div>
          <select id="simRoleSelect" class="form-control" style="padding: 4px 8px; font-size: 0.8rem; background: var(--bg-secondary);">
            <option value="Admin" ${role === 'Admin' ? 'selected' : ''}>Admin</option>
            <option value="Asset Manager" ${role === 'Asset Manager' ? 'selected' : ''}>Asset Manager</option>
            <option value="Department Head" ${role === 'Department Head' ? 'selected' : ''}>Dept Head</option>
            <option value="Employee" ${role === 'Employee' ? 'selected' : ''}>Employee</option>
          </select>
        </div>

        <div class="sidebar-footer">
          <div class="user-profile">
            <span class="profile-name" title="${this.user.name}">${this.user.name}</span>
            <span class="profile-role">${this.user.role}</span>
          </div>
          <button class="btn-logout" id="btnLogout">
            <span>🚪</span>
            <span>Sign Out</span>
          </button>
        </div>
      </aside>
    `;

    return sidebarHtml;
  }

  bindEvents(container) {
    const logoImg = container.querySelector('#sidebarLogoImg');
    if (logoImg) {
      applyLogoTransparency(logoImg);
    }

    // Navigation link clicks
    container.querySelectorAll('.sidebar-link').forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const route = link.getAttribute('data-route');
        if (route) this.onNavigate(route);
      });
    });

    // Logout click
    const btnLogout = container.querySelector('#btnLogout');
    if (btnLogout) {
      btnLogout.addEventListener('click', () => {
        authService.logout();
        this.onNavigate('login');
      });
    }

    // Role simulation change
    const simSelect = container.querySelector('#simRoleSelect');
    if (simSelect) {
      simSelect.addEventListener('change', (e) => {
        const targetRole = e.target.value;
        authService.simulateRoleChange(targetRole);
        
        // Notify user of role switch simulation
        window.showToast(`Simulating ${targetRole} workflow perspective`, 'info');
        
        // Force complete page reload to update all UI visibility aspects
        setTimeout(() => {
          window.location.reload();
        }, 300);
      });
    }
  }
}
