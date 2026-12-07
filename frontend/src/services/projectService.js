import api from '@/lib/api';

export const projectService = {
  // 1. Get all projects with optional filters (status, client_id, search)
  getProjects: async (params = {}) => {
    const response = await api.get('/projects', { params });
    // Expected response format: { success: true, count: number, data: Project[] }
    return response.data;
  },

  // 2. Get single project details + payments list + activities
  getProjectById: async (id) => {
    const response = await api.get(`/projects/${id}`);
    return response.data;
  },

  getProjectAccountStatement: async (id) => {
    const response = await api.get(`/projects/${id}/account-statement`);
    return response.data;
  },

  // 3. Create a new Project
  createProject: async (projectData) => {
    const response = await api.post('/projects', projectData);
    return response.data;
  },

  // 4. Update Project details
  updateProject: async (id, projectData) => {
    const response = await api.put(`/projects/${id}`, projectData);
    return response.data;
  },

  // 5. Delete Project by ID (Admin only)
  deleteProject: async (id) => {
    const response = await api.delete(`/projects/${id}`);
    return response.data;
  },

  // 6. Get all clients (for project assignment dropdown)
  getClients: async (params = {}) => {
    const response = await api.get('/clients', { params });
    return response.data;
  },

  // 7. Create a new Client
  createClient: async (clientData) => {
    const response = await api.post('/clients', clientData);
    return response.data;
  },

  // 8. Get Single Client with full Projects, Payments & Analytics
  getClientById: async (id) => {
    const response = await api.get(`/clients/${id}`);
    return response.data;
  },

  // 9. Get Project Activity Timeline
  getProjectActivities: async (projectId) => {
    const response = await api.get(`/projects/${projectId}/activities`);
    return response.data;
  },

  // 10. Record Project Activity / Remark
  createProjectActivity: async (projectId, activityData) => {
    const response = await api.post(`/projects/${projectId}/activities`, activityData);
    return response.data;
  },

  // 11. Delete Project Activity (Admin only)
  deleteProjectActivity: async (activityId) => {
    const response = await api.delete(`/projects/activities/${activityId}`);
    return response.data;
  },

  // 11b. Sub-Projects CRUD (Website, ERP, Mobile App, Brochure grouped under 1 Project contract)
  getProjectSubProjects: async (projectId) => {
    const response = await api.get(`/projects/${projectId}/sub-projects`);
    return response.data;
  },

  addProjectSubProject: async (projectId, subData) => {
    const response = await api.post(`/projects/${projectId}/sub-projects`, subData);
    return response.data;
  },

  updateProjectSubProject: async (subProjectId, subData) => {
    const response = await api.put(`/projects/sub-projects/${subProjectId}`, subData);
    return response.data;
  },

  deleteProjectSubProject: async (subProjectId) => {
    const response = await api.delete(`/projects/sub-projects/${subProjectId}`);
    return response.data;
  },

  // 12. Get Project Modules / Individual Deliverables
  getProjectModules: async (projectId) => {
    const response = await api.get(`/projects/${projectId}/modules`);
    return response.data;
  },

  // 13. Add Module / Deliverable to a Project (Website, Mobile App, Brochure, Visiting Card, etc.)
  addProjectModule: async (projectId, moduleData) => {
    const response = await api.post(`/projects/${projectId}/modules`, moduleData);
    return response.data;
  },

  // 14. Update Individual Module
  updateProjectModule: async (moduleId, moduleData) => {
    const response = await api.put(`/projects/modules/${moduleId}`, moduleData);
    return response.data;
  },

  // 15. Delete Individual Module (Admin only)
  deleteProjectModule: async (moduleId) => {
    const response = await api.delete(`/projects/modules/${moduleId}`);
    return response.data;
  }
};

export default projectService;
