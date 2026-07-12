import { getCollection, saveDocument, updateDocument, generateUUID } from './db.js';
import { logAction, createNotification } from './logService.js';

const SESSION_KEY = 'assetflow_session';

export const authService = {
  async login(email, password) {
    const users = await getCollection('users');
    const mockHash = (pw) => btoa(pw);
    const user = users.find(u => u.email.toLowerCase() === email.toLowerCase());
    
    if (!user || user.password !== mockHash(password)) {
      throw new Error('Invalid email or password');
    }
    
    if (user.status !== 'Active') {
      throw new Error('Your account is inactive. Please contact an Administrator.');
    }
    
    localStorage.setItem(SESSION_KEY, JSON.stringify({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      departmentId: user.departmentId
    }));

    logAction(user.id, 'USER_LOGIN', `Logged in successfully`);
    return this.getCurrentUser();
  },

  async signup(name, email, password, departmentId) {
    const users = await getCollection('users');
    const existing = users.find(u => u.email.toLowerCase() === email.toLowerCase());
    if (existing) {
      throw new Error('Email is already registered');
    }

    const newUser = {
      id: generateUUID('usr'),
      name,
      email,
      password: btoa(password), // Simple mock encryption
      role: 'Employee', // All signups default to employee role only
      departmentId: departmentId || null,
      status: 'Active',
      createdAt: new Date().toISOString()
    };

    await saveDocument('users', newUser.id, newUser);

    logAction(newUser.id, 'USER_SIGNUP', `Registered a new employee account: ${name} (${email})`);
    
    // Notify administrators
    const admins = users.filter(u => u.role === 'Admin');
    admins.forEach(admin => {
      createNotification(admin.id, 'New Employee Registration', `Employee ${name} has signed up and is assigned to the Employee role.`);
    });

    return newUser;
  },

  logout() {
    const currentUser = this.getCurrentUser();
    if (currentUser) {
      logAction(currentUser.id, 'USER_LOGOUT', `Logged out`);
    }
    localStorage.removeItem(SESSION_KEY);
  },

  getCurrentUser() {
    const session = localStorage.getItem(SESSION_KEY);
    return session ? JSON.parse(session) : null;
  },

  // Facilitates changing active role for simulation/development testing
  async simulateRoleChange(role) {
    const currentUser = this.getCurrentUser();
    if (!currentUser) return;
    currentUser.role = role;
    localStorage.setItem(SESSION_KEY, JSON.stringify(currentUser));
    
    // Also update in DB for consistency in simulation session
    await updateDocument('users', currentUser.id, { role });
  },

  async getEmployees() {
    const users = await getCollection('users');
    return users.map(u => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      departmentId: u.departmentId,
      status: u.status,
      createdAt: u.createdAt
    }));
  },

  async updateUserRole(userId, role, departmentId) {
    const users = await getCollection('users');
    const departments = await getCollection('departments');
    const user = users.find(u => u.id === userId);
    if (!user) throw new Error('User not found');
    
    const oldRole = user.role;
    const updates = { role };
    if (departmentId !== undefined) {
      updates.departmentId = departmentId;
    }
    
    // If promoting to Department Head, check if we need to update the department headId
    if (role === 'Department Head' && departmentId) {
      const dept = departments.find(d => d.id === departmentId);
      if (dept) {
        await updateDocument('departments', departmentId, { headId: userId });
      }
    }
    
    await updateDocument('users', userId, updates);
    
    const adminUser = this.getCurrentUser();
    const adminId = adminUser ? adminUser.id : 'usr-1';
    
    logAction(adminId, 'USER_ROLE_PROMOTION', `Promoted ${user.name} from ${oldRole} to ${role}`);
    createNotification(userId, 'Role Promoted', `Your role has been updated to ${role} by Admin.`);
  },

  async updateUserStatus(userId, status) {
    const users = await getCollection('users');
    const user = users.find(u => u.id === userId);
    if (!user) throw new Error('User not found');
    
    await updateDocument('users', userId, { status });
    
    const adminUser = this.getCurrentUser();
    const adminId = adminUser ? adminUser.id : 'usr-1';
    
    logAction(adminId, 'USER_STATUS_CHANGE', `Set ${user.name} status to ${status}`);
  }
};

