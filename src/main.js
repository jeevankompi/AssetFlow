import './index.css';
import { authService } from './services/authService.js';
import { Sidebar } from './components/Sidebar.js';

// Static import of all views
import { LoginView } from './views/LoginView.js';
import { DashboardView } from './views/DashboardView.js';
import { OrgSetupView } from './views/OrgSetupView.js';
import { AssetDirectoryView } from './views/AssetDirectoryView.js';
import { AllocationView } from './views/AllocationView.js';
import { BookingView } from './views/BookingView.js';
import { MaintenanceView } from './views/MaintenanceView.js';
import { AuditView } from './views/AuditView.js';
import { ReportsView } from './views/ReportsView.js';
import { LogsView } from './views/LogsView.js';

class App {
  constructor() {
    this.currentRoute = 'login';
    this.appContainer = document.getElementById('app');
    
    // Global Toast configuration
    window.showToast = this.showToast.bind(this);
  }

  init() {
    // Session routing check
    const user = authService.getCurrentUser();
    if (user) {
      this.currentRoute = 'dashboard';
    } else {
      this.currentRoute = 'login';
    }

    this.navigate(this.currentRoute);

    // Watch for custom notification events to show global toast alerts
    window.addEventListener('new_notification', (e) => {
      this.showToast(`${e.detail.title}: ${e.detail.message}`, 'info');
    });
  }

  navigate(route, options = {}) {
    const user = authService.getCurrentUser();
    
    // Auth route guard
    if (!user && route !== 'login') {
      route = 'login';
    } else if (user && route === 'login') {
      route = 'dashboard';
    }

    // Role eligibility guard
    if (route === 'org-setup' && user?.role !== 'Admin') {
      route = 'dashboard';
    }
    if ((route === 'audit' || route === 'reports') && 
        !['Admin', 'Asset Manager', 'Department Head'].includes(user?.role)) {
      route = 'dashboard';
    }

    this.currentRoute = route;
    this.routeOptions = options;
    this.render();
  }

  getView(route) {
    const opts = this.routeOptions || {};
    this.routeOptions = null; // clear it
    switch (route) {
      case 'login': return new LoginView(this.navigate.bind(this));
      case 'dashboard': return new DashboardView(this.navigate.bind(this));
      case 'org-setup': return new OrgSetupView(opts);
      case 'assets': return new AssetDirectoryView(opts);
      case 'allocation': return new AllocationView(opts);
      case 'booking': return new BookingView(opts);
      case 'maintenance': return new MaintenanceView(opts);
      case 'audit': return new AuditView(opts);
      case 'reports': return new ReportsView(opts);
      case 'logs': return new LogsView(opts);
      default: return new DashboardView(this.navigate.bind(this));
    }
  }

  async render() {
    this.appContainer.innerHTML = '';

    if (this.currentRoute === 'login') {
      const view = this.getView('login');
      this.appContainer.innerHTML = `<div class="auth-container">${view.render()}</div>`;
      view.bindEvents(this.appContainer);
      return;
    }

    // Main layout with Sidebar
    const sidebar = new Sidebar(this.currentRoute, this.navigate.bind(this));
    const view = this.getView(this.currentRoute);

    const layoutDiv = document.createElement('div');
    layoutDiv.className = 'main-layout';
    
    // Render sidebar
    layoutDiv.innerHTML = sidebar.render();

    // Content container
    const contentContainer = document.createElement('main');
    contentContainer.className = 'main-content';
    
    // Add simulator warning if in simulate session
    const originalUser = JSON.parse(localStorage.getItem('assetflow_session') || '{}');
    contentContainer.innerHTML = `
      <div id="view-mount-point" style="flex:1; display:flex; flex-direction:column;">
        ${await view.render()}
      </div>
    `;

    layoutDiv.appendChild(contentContainer);
    this.appContainer.appendChild(layoutDiv);

    // Bind sidebar and view actions
    sidebar.bindEvents(layoutDiv);
    view.bindEvents(contentContainer);
  }

  showToast(message, type = 'info') {
    const toastContainer = document.getElementById('toastContainer');
    if (!toastContainer) return;

    const toast = document.createElement('div');
    toast.className = 'toast';
    
    let color = 'var(--accent-blue)';
    if (type === 'success') color = 'var(--accent-emerald)';
    if (type === 'warning') color = 'var(--accent-amber)';
    if (type === 'danger') color = 'var(--accent-crimson)';

    toast.style.borderLeftColor = color;
    toast.innerHTML = `
      <span style="margin-right: 12px;">${type === 'success' ? '✅' : type === 'warning' ? '⚠️' : type === 'danger' ? '❌' : 'ℹ️'}</span>
      <span style="flex:1;">${message}</span>
      <button style="background:transparent; border:none; color:var(--text-muted); cursor:pointer; font-size:1.1rem; margin-left:12px;" onclick="this.parentElement.remove()">×</button>
    `;

    toastContainer.appendChild(toast);
    
    // Automatically fade out toast
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      toast.style.transition = 'all 0.5s ease';
      setTimeout(() => toast.remove(), 500);
    }, 4000);
  }
}

// Instantiate and start app
document.addEventListener('DOMContentLoaded', () => {
  const app = new App();
  app.init();
});
