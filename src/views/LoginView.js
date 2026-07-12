import { authService } from '../services/authService.js';
import { orgService } from '../services/orgService.js';
import { applyLogoTransparency } from '../utils/logoHelper.js';

export class LoginView {
  constructor(onNavigate) {
    this.onNavigate = onNavigate;
    this.mode = 'login'; // login or signup
    this.departments = [];
  }

  async loadData() {
    try {
      this.departments = await orgService.getDepartments();
    } catch (e) {
      console.error(e);
    }
  }

  render() {
    this.loadData(); // trigger loading departments asynchronously
    
    if (this.mode === 'login') {
      return `
        <div class="auth-card">
          <div class="auth-header" style="display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;">
            <img id="loginLogoImg" src="/logo.png" alt="AssetFlow Logo" style="max-height: 75px; max-width: 100%; object-fit: contain; margin-bottom: 15px;">
            <p style="margin-top: 0; color: var(--text-secondary); font-size: 0.9rem;">Enterprise Asset & Resource Management</p>
          </div>
          
          <form id="loginForm">
            <div class="form-group">
              <label for="loginEmail">Email Address</label>
              <input type="email" id="loginEmail" class="form-control" placeholder="name@company.com" required value="admin@assetflow.com">
            </div>
            
            <div class="form-group">
              <label for="loginPassword">Password</label>
              <input type="password" id="loginPassword" class="form-control" placeholder="••••••••" required value="password123">
            </div>

            <button type="submit" class="btn btn-primary" style="width: 100%; margin-top: 10px;">Sign In</button>
          </form>
          
          <div style="margin-top: 20px; text-align: center; font-size: 0.9rem; color: var(--text-secondary);">
            New here? <a href="#" id="toggleAuthMode" style="color: var(--accent-blue); text-decoration: none; font-weight: 500;">Create an Employee Account</a>
          </div>

          <div style="margin-top: 25px; padding: 12px; border-radius: var(--radius-sm); border: 1px solid rgba(59, 130, 246, 0.15); background: rgba(59, 130, 246, 0.02); font-size: 0.8rem; color: var(--text-secondary);">
            <div style="color: var(--accent-blue); font-weight: 600; margin-bottom: 4px;">Simulation Credentials:</div>
            • <strong>Admin</strong>: admin@assetflow.com / password123<br>
            • <strong>Manager</strong>: manager@assetflow.com / password123<br>
            • <strong>Dept Head</strong>: head@assetflow.com / password123<br>
            • <strong>Employee</strong>: employee@assetflow.com / password123
          </div>
        </div>
      `;
    } else {
      const deptOptions = this.departments.map(d => `<option value="${d.id}">${d.name}</option>`).join('');
      
      return `
        <div class="auth-card">
          <div class="auth-header" style="display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;">
            <img id="signupLogoImg" src="/logo.png" alt="AssetFlow Logo" style="max-height: 60px; max-width: 100%; object-fit: contain; margin-bottom: 12px;">
            <p style="margin-top: 0; color: var(--text-secondary); font-size: 0.85rem;">Employee registration portal</p>
          </div>
          
          <form id="signupForm">
            <div class="form-group">
              <label for="signupName">Full Name</label>
              <input type="text" id="signupName" class="form-control" placeholder="John Doe" required>
            </div>

            <div class="form-group">
              <label for="signupEmail">Email Address</label>
              <input type="email" id="signupEmail" class="form-control" placeholder="name@company.com" required>
            </div>
            
            <div class="form-group">
              <label for="signupDepartment">Department</label>
              <select id="signupDepartment" class="form-control" required>
                <option value="">Select Department</option>
                ${deptOptions}
              </select>
            </div>

            <div class="form-group">
              <label for="signupPassword">Password</label>
              <input type="password" id="signupPassword" class="form-control" placeholder="Min. 6 characters" required minlength="6">
            </div>

            <div style="margin-bottom: 15px; font-size: 0.8rem; color: var(--text-muted);">
              ⚠️ Accounts default to the <strong>Employee</strong> role. Admins manage and update roles in the Org directory.
            </div>

            <button type="submit" class="btn btn-primary" style="width: 100%;">Create Account</button>
          </form>
          
          <div style="margin-top: 20px; text-align: center; font-size: 0.9rem; color: var(--text-secondary);">
            Already have an account? <a href="#" id="toggleAuthMode" style="color: var(--accent-blue); text-decoration: none; font-weight: 500;">Sign In</a>
          </div>
        </div>
      `;
    }
  }

  bindEvents(container) {
    const loginLogo = container.querySelector('#loginLogoImg');
    if (loginLogo) applyLogoTransparency(loginLogo);
    const signupLogo = container.querySelector('#signupLogoImg');
    if (signupLogo) applyLogoTransparency(signupLogo);

    // Mode toggling
    const toggleBtn = container.querySelector('#toggleAuthMode');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', (e) => {
        e.preventDefault();
        this.mode = this.mode === 'login' ? 'signup' : 'login';
        
        // Render updated state
        const authContainer = container.querySelector('.auth-container') || container;
        authContainer.innerHTML = this.render();
        this.bindEvents(authContainer);
      });
    }

    // Submit forms
    const loginForm = container.querySelector('#loginForm');
    if (loginForm) {
      loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = container.querySelector('#loginEmail').value;
        const password = container.querySelector('#loginPassword').value;
        
        try {
          await authService.login(email, password);
          window.showToast('Logged in successfully', 'success');
          this.onNavigate('dashboard');
        } catch (err) {
          window.showToast(err.message, 'danger');
        }
      });
    }

    const signupForm = container.querySelector('#signupForm');
    if (signupForm) {
      signupForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = container.querySelector('#signupName').value;
        const email = container.querySelector('#signupEmail').value;
        const password = container.querySelector('#signupPassword').value;
        const departmentId = container.querySelector('#signupDepartment').value;
        
        try {
          await authService.signup(name, email, password, departmentId);
          window.showToast('Account created successfully! Please sign in.', 'success');
          this.onNavigate('login');
        } catch (err) {
          window.showToast(err.message, 'danger');
        }
      });
    }
  }
}
