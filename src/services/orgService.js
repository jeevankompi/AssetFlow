import { getCollection, saveDocument, updateDocument, generateUUID } from './db.js';
import { logAction, createNotification } from './logService.js';

export const orgService = {
  async getDepartments() {
    const departments = await getCollection('departments');
    const users = await getCollection('users');
    return departments.map(dept => {
      const parent = dept.parentId ? departments.find(d => d.id === dept.parentId) : null;
      const head = dept.headId ? users.find(u => u.id === dept.headId) : null;
      return {
        ...dept,
        parentName: parent ? parent.name : '',
        headName: head ? head.name : 'Unassigned'
      };
    });
  },

  async createDepartment(name, headId = null, parentId = null) {
    const users = await getCollection('users');
    const newDept = {
      id: generateUUID('dept'),
      name,
      headId,
      parentId,
      status: 'Active'
    };
    await saveDocument('departments', newDept.id, newDept);

    const currentUser = JSON.parse(localStorage.getItem('assetflow_session') || '{}');
    logAction(currentUser.id || 'usr-1', 'CREATE_DEPARTMENT', `Created department: ${name}`);

    // If headId is provided, make sure they are promoted to Department Head role
    if (headId) {
      const user = users.find(u => u.id === headId);
      if (user && user.role !== 'Admin' && user.role !== 'Asset Manager') {
        await updateDocument('users', headId, {
          role: 'Department Head',
          departmentId: newDept.id
        });
        createNotification(headId, 'Appointed Department Head', `You have been appointed as head of the ${name} department.`);
      }
    }

    return newDept;
  },

  async updateDepartment(id, name, headId, parentId, status) {
    const departments = await getCollection('departments');
    const users = await getCollection('users');
    const dept = departments.find(d => d.id === id);
    if (!dept) throw new Error('Department not found');

    const prevHeadId = dept.headId;
    await updateDocument('departments', id, {
      name,
      headId,
      parentId: parentId || null,
      status
    });

    const currentUser = JSON.parse(localStorage.getItem('assetflow_session') || '{}');
    logAction(currentUser.id || 'usr-1', 'UPDATE_DEPARTMENT', `Updated department: ${name} (Status: ${status})`);

    // Handle Head Promotion/Demotion if changed
    if (headId && headId !== prevHeadId) {
      const user = users.find(u => u.id === headId);
      if (user && user.role !== 'Admin' && user.role !== 'Asset Manager') {
        await updateDocument('users', headId, {
          role: 'Department Head',
          departmentId: id
        });
        createNotification(headId, 'Appointed Department Head', `You have been appointed as head of the ${name} department.`);
      }
    }
  },

  async getCategories() {
    return await getCollection('categories');
  },

  async createCategory(name, fields = []) {
    const newCat = {
      id: generateUUID('cat'),
      name,
      fields
    };
    await saveDocument('categories', newCat.id, newCat);

    const currentUser = JSON.parse(localStorage.getItem('assetflow_session') || '{}');
    logAction(currentUser.id || 'usr-1', 'CREATE_CATEGORY', `Created asset category: ${name}`);
    return newCat;
  },

  async updateCategory(id, name, fields) {
    const categories = await getCollection('categories');
    const cat = categories.find(c => c.id === id);
    if (!cat) throw new Error('Category not found');

    await updateDocument('categories', id, { name, fields });

    const currentUser = JSON.parse(localStorage.getItem('assetflow_session') || '{}');
    logAction(currentUser.id || 'usr-1', 'UPDATE_CATEGORY', `Updated category: ${name}`);
  }
};

