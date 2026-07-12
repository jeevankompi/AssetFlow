import { authService } from '../services/authService.js';
import { assetService } from '../services/assetService.js';
import { orgService } from '../services/orgService.js';

export class AssetDirectoryView {
  constructor(options = {}) {
    this.user = authService.getCurrentUser();
    this.assets = [];
    this.categories = [];
    this.departments = [];
    
    // Active filters state
    this.filters = {
      search: '',
      category: '',
      status: '',
      departmentId: ''
    };
    
    // View state
    this.selectedAsset = null;
    this.selectedAssetHistory = [];
    this.isDrawerOpen = false;
    this.isModalOpen = !!options.openRegisterModal;
    
    // Selected category for new asset form custom attributes
    this.newAssetCategoryId = '';
  }

  async loadData() {
    this.categories = await orgService.getCategories();
    this.departments = await orgService.getDepartments();
    this.assets = await assetService.getAssets(this.filters);
  }

  async render() {
    await this.loadData();

    const isAuthorizedToRegister = ['Admin', 'Asset Manager'].includes(this.user.role);

    // Search and filters controls HTML
    const catOptions = this.categories.map(c => `<option value="${c.name}" ${this.filters.category === c.name ? 'selected' : ''}>${c.name}</option>`).join('');
    const deptOptions = this.departments.map(d => `<option value="${d.id}" ${this.filters.departmentId === d.id ? 'selected' : ''}>${d.name}</option>`).join('');
    
    const filterBarHtml = `
      <div class="search-filters-bar">
        <input type="text" id="assetSearch" class="form-control" placeholder="Search by name, tag, serial, location..." value="${this.filters.search}">
        
        <select id="filterCategory" class="form-control">
          <option value="">All Categories</option>
          ${catOptions}
        </select>
        
        <select id="filterStatus" class="form-control">
          <option value="">All Statuses</option>
          <option value="Available" ${this.filters.status === 'Available' ? 'selected' : ''}>Available</option>
          <option value="Allocated" ${this.filters.status === 'Allocated' ? 'selected' : ''}>Allocated</option>
          <option value="Reserved" ${this.filters.status === 'Reserved' ? 'selected' : ''}>Reserved</option>
          <option value="Under Maintenance" ${this.filters.status === 'Under Maintenance' ? 'selected' : ''}>Under Maintenance</option>
          <option value="Lost" ${this.filters.status === 'Lost' ? 'selected' : ''}>Lost</option>
          <option value="Retired" ${this.filters.status === 'Retired' ? 'selected' : ''}>Retired</option>
          <option value="Disposed" ${this.filters.status === 'Disposed' ? 'selected' : ''}>Disposed</option>
        </select>

        <select id="filterDepartment" class="form-control">
          <option value="">All Departments</option>
          ${deptOptions}
        </select>
      </div>
    `;

    // Asset table rows HTML
    const tableRowsHtml = this.assets.map(a => {
      let statusBadge = 'badge-muted';
      if (a.status === 'Available') statusBadge = 'badge-emerald';
      if (a.status === 'Allocated') statusBadge = 'badge-blue';
      if (a.status === 'Under Maintenance') statusBadge = 'badge-amber';
      if (a.status === 'Lost' || a.status === 'Retired') statusBadge = 'badge-crimson';
      if (a.status === 'Reserved') statusBadge = 'badge-violet';

      return `
        <tr>
          <td><span style="font-family:monospace; font-weight:600; color:var(--accent-blue);">${a.tag}</span></td>
          <td>
            <div style="font-weight:600;">${a.name}</div>
            <div style="font-size:0.8rem; color:var(--text-secondary);">S/N: ${a.serialNumber}</div>
          </td>
          <td>${a.category}</td>
          <td><span class="badge badge-muted">${a.condition}</span></td>
          <td><span class="badge ${statusBadge}">${a.status}</span></td>
          <td>${a.location}</td>
          <td>
            ${a.allocatedUserName ? `
              <div style="font-weight:500; font-size:0.9rem;">${a.allocatedUserName}</div>
              <div style="font-size:0.75rem; color:var(--text-muted);">${a.departmentName}</div>
            ` : `<span style="color:var(--text-muted);">—</span>`}
          </td>
          <td>
            <button class="btn btn-secondary btn-small btn-view-asset" data-id="${a.id}">Details</button>
          </td>
        </tr>
      `;
    }).join('');

    const mainTableHtml = `
      <div class="table-container" style="margin-top:0;">
        <table>
          <thead>
            <tr>
              <th>Tag</th>
              <th>Asset Name</th>
              <th>Category</th>
              <th>Condition</th>
              <th>Status</th>
              <th>Location</th>
              <th>Holder / Dept</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${tableRowsHtml || '<tr><td colspan="8" style="text-align:center;">No matching assets found. Register one or change filters.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;

    // Category options for Register Asset Form
    const regCatOptions = this.categories.map(c => `<option value="${c.name}" ${this.newAssetCategoryId === c.name ? 'selected' : ''}>${c.name}</option>`).join('');
    
    // Dynamic custom attributes input elements for creation modal
    let customFieldsHtml = '';
    const selectedCat = this.categories.find(c => c.name === this.newAssetCategoryId);
    if (selectedCat && selectedCat.fields.length > 0) {
      customFieldsHtml = `
        <div style="margin-top: 15px; padding: 15px; background: rgba(0,0,0,0.2); border-radius: var(--radius-sm); border: 1px solid var(--border-color);">
          <div style="font-size: 0.8rem; font-weight:600; color:var(--text-secondary); text-transform:uppercase; margin-bottom:12px;">Category Specifications</div>
          <div class="form-row">
            ${selectedCat.fields.map(f => `
              <div class="form-group" style="margin-bottom:12px;">
                <label for="custom_attr_${f}">${f}</label>
                <input type="text" id="custom_attr_${f}" class="form-control custom-attribute-input" data-field="${f}" placeholder="Enter ${f}">
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }

    // Modal register form HTML
    const modalHtml = `
      <div class="dialog-overlay ${this.isModalOpen ? 'open' : ''}" id="registerAssetModal">
        <div class="dialog-content" style="max-width: 600px;">
          <div class="dialog-header">
            <h3>Register Corporate Asset</h3>
            <button class="close-drawer" id="closeRegisterModal">×</button>
          </div>
          <form id="registerAssetForm">
            <div class="form-row">
              <div class="form-group">
                <label for="newAssetName">Asset Name</label>
                <input type="text" id="newAssetName" class="form-control" required placeholder="e.g. MacBook Pro 16">
              </div>
              <div class="form-group">
                <label for="newAssetCategory">Category</label>
                <select id="newAssetCategory" class="form-control" required>
                  <option value="">Select Category</option>
                  ${regCatOptions}
                </select>
              </div>
            </div>

            <div class="form-row">
              <div class="form-group">
                <label for="newAssetSerial">Serial Number</label>
                <input type="text" id="newAssetSerial" class="form-control" placeholder="Autogenerated if empty">
              </div>
              <div class="form-group">
                <label for="newAssetCost">Acquisition Cost ($)</label>
                <input type="number" step="0.01" id="newAssetCost" class="form-control" required placeholder="e.g. 1999.00">
              </div>
            </div>

            <div class="form-row">
              <div class="form-group">
                <label for="newAssetDate">Acquisition Date</label>
                <input type="date" id="newAssetDate" class="form-control" required value="${new Date().toISOString().split('T')[0]}">
              </div>
              <div class="form-group">
                <label for="newAssetCondition">Condition</label>
                <select id="newAssetCondition" class="form-control">
                  <option value="New">New</option>
                  <option value="Excellent">Excellent</option>
                  <option value="Good">Good</option>
                  <option value="Fair">Fair</option>
                  <option value="Poor">Poor</option>
                </select>
              </div>
            </div>

            <div class="form-row">
              <div class="form-group">
                <label for="newAssetLocation">Storage / Operational Location</label>
                <input type="text" id="newAssetLocation" class="form-control" required placeholder="e.g. Floor 3 Server Room">
              </div>
              <div class="form-group">
                <label for="newAssetDept">Assign Owner Department</label>
                <select id="newAssetDept" class="form-control" required>
                  <option value="">Select Department</option>
                  ${deptOptions}
                </select>
              </div>
            </div>

            <div class="form-group" style="display:flex; align-items:center; gap:10px; margin-bottom:12px;">
              <input type="checkbox" id="newAssetShared" style="width:18px; height:18px;">
              <label for="newAssetShared" style="margin-bottom:0; cursor:pointer;">Shared Resource (Allows calendar booking scheduling)</label>
            </div>

            ${customFieldsHtml}

            <div class="dialog-actions">
              <button type="button" class="btn btn-secondary" id="btnCancelRegister">Cancel</button>
              <button type="submit" class="btn btn-primary">Register Asset</button>
            </div>
          </form>
        </div>
      </div>
    `;

    // Sidebar detail drawer HTML
    let drawerHtml = '';
    if (this.selectedAsset) {
      const a = this.selectedAsset;
      let statusBadge = 'badge-muted';
      if (a.status === 'Available') statusBadge = 'badge-emerald';
      if (a.status === 'Allocated') statusBadge = 'badge-blue';
      if (a.status === 'Under Maintenance') statusBadge = 'badge-amber';
      if (a.status === 'Lost') statusBadge = 'badge-crimson';
      
      const customSpecsHtml = Object.entries(a.customFields || {}).map(([k, v]) => `
        <div style="display:flex; justify-content:space-between; font-size:0.9rem; padding: 6px 0; border-bottom:1px solid rgba(255,255,255,0.03);">
          <span style="color:var(--text-secondary);">${k}:</span>
          <strong>${v}</strong>
        </div>
      `).join('');

      const historyTimelineHtml = this.selectedAssetHistory.map((item, idx) => `
        <div class="timeline-item">
          <div class="timeline-dot ${idx === 0 ? 'active' : ''}"></div>
          <div class="timeline-meta">${new Date(item.date).toLocaleString()} • ${item.title}</div>
          <div class="timeline-desc">${item.description}</div>
        </div>
      `).join('');

      drawerHtml = `
        <div class="detail-drawer ${this.isDrawerOpen ? 'open' : ''}" id="assetDetailDrawer">
          <div class="detail-drawer-header">
            <h3>Asset Inspection</h3>
            <button class="close-drawer" id="closeDetailDrawer">×</button>
          </div>
          
          <div class="detail-drawer-body">
            <div>
              <h2 style="font-size:1.4rem; font-weight:700;">${a.name}</h2>
              <div style="font-family:monospace; color:var(--accent-blue); font-weight:700; margin-top:4px;">Tag: ${a.tag}</div>
            </div>

            <!-- General Specs -->
            <div>
              <div class="detail-section-title">Core Specifications</div>
              <div style="display:flex; justify-content:space-between; font-size:0.9rem; padding: 6px 0; border-bottom:1px solid rgba(255,255,255,0.03);">
                <span style="color:var(--text-secondary);">Serial Number:</span>
                <strong>${a.serialNumber}</strong>
              </div>
              <div style="display:flex; justify-content:space-between; font-size:0.9rem; padding: 6px 0; border-bottom:1px solid rgba(255,255,255,0.03);">
                <span style="color:var(--text-secondary);">Category:</span>
                <strong>${a.category}</strong>
              </div>
              <div style="display:flex; justify-content:space-between; font-size:0.9rem; padding: 6px 0; border-bottom:1px solid rgba(255,255,255,0.03);">
                <span style="color:var(--text-secondary);">Owner Department:</span>
                <strong>${a.departmentName}</strong>
              </div>
              <div style="display:flex; justify-content:space-between; font-size:0.9rem; padding: 6px 0; border-bottom:1px solid rgba(255,255,255,0.03);">
                <span style="color:var(--text-secondary);">Acquisition Cost:</span>
                <strong>$${a.acquisitionCost.toLocaleString()}</strong>
              </div>
              <div style="display:flex; justify-content:space-between; font-size:0.9rem; padding: 6px 0; border-bottom:1px solid rgba(255,255,255,0.03);">
                <span style="color:var(--text-secondary);">Current Condition:</span>
                <strong>${a.condition}</strong>
              </div>
              <div style="display:flex; justify-content:space-between; font-size:0.9rem; padding: 6px 0; border-bottom:1px solid rgba(255,255,255,0.03);">
                <span style="color:var(--text-secondary);">Operational Status:</span>
                <span class="badge ${statusBadge}">${a.status}</span>
              </div>
              <div style="display:flex; justify-content:space-between; font-size:0.9rem; padding: 6px 0; border-bottom:1px solid rgba(255,255,255,0.03);">
                <span style="color:var(--text-secondary);">Current Location:</span>
                <strong>${a.location}</strong>
              </div>
            </div>

            <!-- Custom Attributes Specs -->
            ${customSpecsHtml ? `
              <div>
                <div class="detail-section-title">Attributes Schema Specs</div>
                ${customSpecsHtml}
              </div>
            ` : ''}

            <!-- Transaction Audit History Trail -->
            <div>
              <div class="detail-section-title">Lifecycle Transaction History</div>
              <div class="history-timeline">
                ${historyTimelineHtml || '<div style="color:var(--text-muted); font-size:0.9rem;">No historical records found.</div>'}
              </div>
            </div>
          </div>
        </div>
      `;
    }

    return `
      <h2 class="view-title">
        <span>Asset Registry & Directory</span>
        ${isAuthorizedToRegister ? `<button class="btn btn-primary" id="btnOpenRegisterModal">➕ Register Asset</button>` : ''}
      </h2>

      ${filterBarHtml}
      ${mainTableHtml}
      ${modalHtml}
      ${drawerHtml}
    `;
  }

  bindEvents(container) {
    // 1. Live Filter bindings
    const searchInput = container.querySelector('#assetSearch');
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        this.filters.search = searchInput.value;
        this.renderViewMount(container);
      });
      // Place cursor at end of input value
      searchInput.focus();
      searchInput.setSelectionRange(searchInput.value.length, searchInput.value.length);
    }

    const filterCategory = container.querySelector('#filterCategory');
    if (filterCategory) {
      filterCategory.addEventListener('change', () => {
        this.filters.category = filterCategory.value;
        this.renderViewMount(container);
      });
    }

    const filterStatus = container.querySelector('#filterStatus');
    if (filterStatus) {
      filterStatus.addEventListener('change', () => {
        this.filters.status = filterStatus.value;
        this.renderViewMount(container);
      });
    }

    const filterDepartment = container.querySelector('#filterDepartment');
    if (filterDepartment) {
      filterDepartment.addEventListener('change', () => {
        this.filters.departmentId = filterDepartment.value;
        this.renderViewMount(container);
      });
    }

    // 2. Open Register Modal
    const btnOpenReg = container.querySelector('#btnOpenRegisterModal');
    if (btnOpenReg) {
      btnOpenReg.addEventListener('click', () => {
        this.isModalOpen = true;
        this.renderViewMount(container);
      });
    }

    // Close Register Modal
    const btnCloseReg = container.querySelector('#closeRegisterModal');
    if (btnCloseReg) {
      btnCloseReg.addEventListener('click', () => {
        this.isModalOpen = false;
        this.renderViewMount(container);
      });
    }
    const btnCancelReg = container.querySelector('#btnCancelRegister');
    if (btnCancelReg) {
      btnCancelReg.addEventListener('click', () => {
        this.isModalOpen = false;
        this.renderViewMount(container);
      });
    }
    const registerModal = container.querySelector('#registerAssetModal');
    if (registerModal) {
      registerModal.addEventListener('click', (e) => {
        if (e.target === registerModal) {
          this.isModalOpen = false;
          this.renderViewMount(container);
        }
      });
    }

    // Category Selector for Custom Fields Form
    const newAssetCatSelect = container.querySelector('#newAssetCategory');
    if (newAssetCatSelect) {
      newAssetCatSelect.addEventListener('change', (e) => {
        this.newAssetCategoryId = e.target.value;
        this.renderViewMount(container);
      });
    }

    // Submit Register Asset Form
    const registerForm = container.querySelector('#registerAssetForm');
    if (registerForm) {
      registerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        // Grab custom fields
        const customFields = {};
        container.querySelectorAll('.custom-attribute-input').forEach(input => {
          const field = input.getAttribute('data-field');
          customFields[field] = input.value;
        });

        const assetData = {
          name: container.querySelector('#newAssetName').value,
          category: container.querySelector('#newAssetCategory').value,
          serialNumber: container.querySelector('#newAssetSerial').value,
          acquisitionCost: container.querySelector('#newAssetCost').value,
          acquisitionDate: container.querySelector('#newAssetDate').value,
          condition: container.querySelector('#newAssetCondition').value,
          location: container.querySelector('#newAssetLocation').value,
          departmentId: container.querySelector('#newAssetDept').value,
          sharedBookable: container.querySelector('#newAssetShared').checked,
          customFields
        };

        try {
          await assetService.registerAsset(assetData);
          window.showToast('Asset registered successfully', 'success');
          this.isModalOpen = false;
          this.newAssetCategoryId = '';
          this.renderViewMount(container);
        } catch (err) {
          window.showToast(err.message, 'danger');
        }
      });
    }

    // 3. Open Detail Drawer
    container.querySelectorAll('.btn-view-asset').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-id');
        const dbAssets = await assetService.getAssets();
        this.selectedAsset = dbAssets.find(a => a.id === id);
        this.selectedAssetHistory = await assetService.getAssetHistory(id);
        this.isDrawerOpen = true;
        this.renderViewMount(container);
      });
    });

    // Close Detail Drawer
    const btnCloseDrawer = container.querySelector('#closeDetailDrawer');
    if (btnCloseDrawer) {
      btnCloseDrawer.addEventListener('click', () => {
        this.isDrawerOpen = false;
        this.selectedAsset = null;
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
