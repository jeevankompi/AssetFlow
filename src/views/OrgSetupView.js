import { orgService } from '../services/orgService.js';
import { authService } from '../services/authService.js';

export class OrgSetupView {
  constructor() {
    this.activeTab = 'depts'; // depts, categories, employees
    this.departments = [];
    this.categories = [];
    this.employees = [];
  }

  async loadData() {
    this.departments = await orgService.getDepartments();
    this.categories = await orgService.getCategories();
    this.employees = await authService.getEmployees();
  }

  async render() {
    await this.loadData();

    // Render tab headers
    const tabHeadersHtml = `
      <div class="tab-headers">
        <div class="tab-header ${this.activeTab === 'depts' ? 'active' : ''}" data-tab="depts">Department Management</div>
        <div class="tab-header ${this.activeTab === 'categories' ? 'active' : ''}" data-tab="categories">Asset Categories</div>
        <div class="tab-header ${this.activeTab === 'employees' ? 'active' : ''}" data-tab="employees">Employee Directory</div>
      </div>
    `;

    let tabContentHtml = '';

    if (this.activeTab === 'depts') {
      tabContentHtml = this.renderDepartmentsTab();
    } else if (this.activeTab === 'categories') {
      tabContentHtml = this.renderCategoriesTab();
    } else {
      tabContentHtml = this.renderEmployeesTab();
    }

    return `
      <h2 class="view-title">Organization Setup <span class="badge badge-crimson">Admin Console</span></h2>
      <div class="tabs-container">
        ${tabHeadersHtml}
        <div class="tab-content">
          ${tabContentHtml}
        </div>
      </div>
    `;
  }

  renderDepartmentsTab() {
    const rows = this.departments.map(d => `
      <tr>
        <td><strong>${d.name}</strong></td>
        <td>${d.headName}</td>
        <td>${d.parentName || '<span style="color:var(--text-muted);">None (Root)</span>'}</td>
        <td><span class="badge ${d.status === 'Active' ? 'badge-emerald' : 'badge-crimson'}">${d.status}</span></td>
        <td>
          <button class="btn btn-secondary btn-small btn-edit-dept" data-id="${d.id}" data-name="${d.name}" data-head="${d.headId || ''}" data-parent="${d.parentId || ''}" data-status="${d.status}">Edit</button>
        </td>
      </tr>
    `).join('');

    const parentOptions = this.departments.map(d => `<option value="${d.id}">${d.name}</option>`).join('');
    const employeeOptions = this.employees.map(e => `<option value="${e.id}">${e.name} (${e.role})</option>`).join('');

    return `
      <div class="dashboard-columns" style="grid-template-columns: 1.6fr 1fr;">
        <div class="panel">
          <div class="panel-title">Departments List</div>
          <div class="table-container" style="margin-top:0;">
            <table>
              <thead>
                <tr>
                  <th>Department Name</th>
                  <th>Head of Department</th>
                  <th>Parent Department</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${rows || '<tr><td colspan="5" style="text-align:center;">No departments found.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>

        <div class="panel">
          <div class="panel-title" id="deptFormTitle">Create Department</div>
          <form id="deptForm">
            <input type="hidden" id="deptId" value="">
            
            <div class="form-group">
              <label for="deptName">Department Name</label>
              <input type="text" id="deptName" class="form-control" required placeholder="e.g. Sales">
            </div>

            <div class="form-group">
              <label for="deptHead">Department Head</label>
              <select id="deptHead" class="form-control">
                <option value="">Select Department Head (Optional)</option>
                ${employeeOptions}
              </select>
            </div>

            <div class="form-group">
              <label for="deptParent">Parent Department</label>
              <select id="deptParent" class="form-control">
                <option value="">None (Top-Level Parent)</option>
                ${parentOptions}
              </select>
            </div>

            <div class="form-group" id="deptStatusGroup" style="display:none;">
              <label for="deptStatus">Status</label>
              <select id="deptStatus" class="form-control">
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>

            <div style="display:flex; gap:10px; margin-top:20px;">
              <button type="submit" class="btn btn-primary" style="flex:1;">Save Department</button>
              <button type="button" class="btn btn-secondary" id="btnCancelDeptEdit" style="display:none;">Cancel</button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  renderCategoriesTab() {
    const rows = this.categories.map(c => `
      <tr>
        <td><strong>${c.name}</strong></td>
        <td>
          ${c.fields.map(f => `<span class="badge badge-blue" style="margin-right: 4px; margin-bottom: 4px;">${f}</span>`).join('') || '<span style="color:var(--text-muted);">None</span>'}
        </td>
        <td>
          <button class="btn btn-secondary btn-small btn-edit-cat" data-id="${c.id}" data-name="${c.name}" data-fields="${c.fields.join(', ')}">Edit</button>
        </td>
      </tr>
    `).join('');

    return `
      <div class="dashboard-columns" style="grid-template-columns: 1.6fr 1fr;">
        <div class="panel">
          <div class="panel-title">Asset Categories</div>
          <div class="table-container" style="margin-top: 0;">
            <table>
              <thead>
                <tr>
                  <th>Category Name</th>
                  <th>Custom Attributes / Schema Fields</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${rows || '<tr><td colspan="3" style="text-align:center;">No categories found.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>

        <div class="panel">
          <div class="panel-title" id="catFormTitle">Create Category</div>
          <form id="catForm">
            <input type="hidden" id="catId" value="">
            
            <div class="form-group">
              <label for="catName">Category Name</label>
              <input type="text" id="catName" class="form-control" required placeholder="e.g. Laptops">
            </div>

            <div class="form-group">
              <label for="catFields">Custom Schema Fields (Comma Separated)</label>
              <input type="text" id="catFields" class="form-control" placeholder="e.g. RAM, Storage, CPU">
              <span style="font-size:0.75rem; color:var(--text-muted); display:block; margin-top:6px;">These specify the dynamic metadata form fields generated when registering assets.</span>
            </div>

            <div style="display:flex; gap:10px; margin-top:20px;">
              <button type="submit" class="btn btn-primary" style="flex:1;">Save Category</button>
              <button type="button" class="btn btn-secondary" id="btnCancelCatEdit" style="display:none;">Cancel</button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  renderEmployeesTab() {
    const deptMap = {};
    this.departments.forEach(d => deptMap[d.id] = d.name);

    const rows = this.employees.map(e => {
      const deptName = deptMap[e.departmentId] || 'Unassigned';
      return `
        <tr>
          <td>
            <div style="font-weight:600;">${e.name}</div>
            <div style="font-size:0.8rem; color:var(--text-secondary);">${e.email}</div>
          </td>
          <td>${deptName}</td>
          <td>
            <select class="employee-role-selector" data-uid="${e.id}">
              <option value="Employee" ${e.role === 'Employee' ? 'selected' : ''}>Employee</option>
              <option value="Department Head" ${e.role === 'Department Head' ? 'selected' : ''}>Department Head</option>
              <option value="Asset Manager" ${e.role === 'Asset Manager' ? 'selected' : ''}>Asset Manager</option>
              <option value="Admin" ${e.role === 'Admin' ? 'selected' : ''}>Admin</option>
            </select>
          </td>
          <td>
            <select class="employee-status-selector" data-uid="${e.id}" style="background:transparent; border:1px solid var(--border-color); color:inherit; font-size:0.85rem; padding:4px; border-radius:var(--radius-sm);">
              <option value="Active" ${e.status === 'Active' ? 'selected' : ''}>Active</option>
              <option value="Inactive" ${e.status === 'Inactive' ? 'selected' : ''}>Inactive</option>
            </select>
          </td>
        </tr>
      `;
    }).join('');

    return `
      <div class="panel">
        <div class="panel-title">Employee Directory</div>
        <div style="margin-bottom: 15px; font-size: 0.85rem; color: var(--text-secondary);">
          ℹ️ Roles and Active access permissions are designated here. Changing the status to <strong>Inactive</strong> suspends the employee login session immediately.
        </div>
        <div class="table-container" style="margin-top:0;">
          <table>
            <thead>
              <tr>
                <th>Employee details</th>
                <th>Department</th>
                <th>Designated Role</th>
                <th>Account Status</th>
              </tr>
            </thead>
            <tbody>
              ${rows}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  bindEvents(container) {
    // Tab switching
    container.querySelectorAll('.tab-header').forEach(header => {
      header.addEventListener('click', () => {
        const tab = header.getAttribute('data-tab');
        this.activeTab = tab;
        this.renderViewMount(container);
      });
    });

    // --- Tab A: Department Events ---
    const deptForm = container.querySelector('#deptForm');
    if (deptForm) {
      deptForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = container.querySelector('#deptId').value;
        const name = container.querySelector('#deptName').value;
        const headId = container.querySelector('#deptHead').value || null;
        const parentId = container.querySelector('#deptParent').value || null;
        const status = container.querySelector('#deptStatus')?.value || 'Active';

        try {
          if (id) {
            await orgService.updateDepartment(id, name, headId, parentId, status);
            window.showToast('Department updated successfully', 'success');
          } else {
            await orgService.createDepartment(name, headId, parentId);
            window.showToast('Department created successfully', 'success');
          }
          this.renderViewMount(container);
        } catch (err) {
          window.showToast(err.message, 'danger');
        }
      });

      // Edit dept
      container.querySelectorAll('.btn-edit-dept').forEach(btn => {
        btn.addEventListener('click', () => {
          container.querySelector('#deptFormTitle').innerText = 'Modify Department';
          container.querySelector('#deptId').value = btn.getAttribute('data-id');
          container.querySelector('#deptName').value = btn.getAttribute('data-name');
          container.querySelector('#deptHead').value = btn.getAttribute('data-head');
          container.querySelector('#deptParent').value = btn.getAttribute('data-parent');
          container.querySelector('#deptStatusGroup').style.display = 'block';
          container.querySelector('#deptStatus').value = btn.getAttribute('data-status');
          container.querySelector('#btnCancelDeptEdit').style.display = 'block';
        });
      });

      // Cancel edit dept
      const btnCancelDept = container.querySelector('#btnCancelDeptEdit');
      if (btnCancelDept) {
        btnCancelDept.addEventListener('click', () => {
          container.querySelector('#deptFormTitle').innerText = 'Create Department';
          container.querySelector('#deptId').value = '';
          deptForm.reset();
          container.querySelector('#deptStatusGroup').style.display = 'none';
          btnCancelDept.style.display = 'none';
        });
      }
    }

    // --- Tab B: Category Events ---
    const catForm = container.querySelector('#catForm');
    if (catForm) {
      catForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = container.querySelector('#catId').value;
        const name = container.querySelector('#catName').value;
        const fieldsStr = container.querySelector('#catFields').value;
        const fields = fieldsStr.split(',').map(f => f.trim()).filter(f => f.length > 0);

        try {
          if (id) {
            await orgService.updateCategory(id, name, fields);
            window.showToast('Category updated successfully', 'success');
          } else {
            await orgService.createCategory(name, fields);
            window.showToast('Category created successfully', 'success');
          }
          this.renderViewMount(container);
        } catch (err) {
          window.showToast(err.message, 'danger');
        }
      });

      // Edit cat
      container.querySelectorAll('.btn-edit-cat').forEach(btn => {
        btn.addEventListener('click', () => {
          container.querySelector('#catFormTitle').innerText = 'Modify Category Schema';
          container.querySelector('#catId').value = btn.getAttribute('data-id');
          container.querySelector('#catName').value = btn.getAttribute('data-name');
          container.querySelector('#catFields').value = btn.getAttribute('data-fields');
          container.querySelector('#btnCancelCatEdit').style.display = 'block';
        });
      });

      // Cancel edit cat
      const btnCancelCat = container.querySelector('#btnCancelCatEdit');
      if (btnCancelCat) {
        btnCancelCat.addEventListener('click', () => {
          container.querySelector('#catFormTitle').innerText = 'Create Category';
          container.querySelector('#catId').value = '';
          catForm.reset();
          btnCancelCat.style.display = 'none';
        });
      }
    }

    // --- Tab C: Employee Role / Status Selector Changes ---
    container.querySelectorAll('.employee-role-selector').forEach(sel => {
      sel.addEventListener('change', async (e) => {
        const userId = sel.getAttribute('data-uid');
        const role = e.target.value;
        try {
          // Keep existing department or assign default
          await authService.updateUserRole(userId, role);
          window.showToast(`Role updated successfully`, 'success');
          this.renderViewMount(container);
        } catch (err) {
          window.showToast(err.message, 'danger');
        }
      });
    });

    container.querySelectorAll('.employee-status-selector').forEach(sel => {
      sel.addEventListener('change', async (e) => {
        const userId = sel.getAttribute('data-uid');
        const status = e.target.value;
        try {
          await authService.updateUserStatus(userId, status);
          window.showToast(`Status updated successfully`, 'success');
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
