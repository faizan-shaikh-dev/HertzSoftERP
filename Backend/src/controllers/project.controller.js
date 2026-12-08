import * as projectService from '../services/project.service.js';

// ==================== CLIENT CONTROLLERS ====================

// 1. Create Client
export const createClient = async (req, res, next) => {
  try {
    const { name } = req.body;
    if (!name) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Client name is required'
        }
      });
    }

    const client = await projectService.createClient(req.body, req.user.id);
    res.status(201).json({ success: true, data: client });
  } catch (error) {
    next(error);
  }
};

// 2. Get All Clients
export const getClients = async (req, res, next) => {
  try {
    const { search } = req.query;
    const clients = await projectService.getClients({ search });
    res.status(200).json({ success: true, count: clients.length, data: clients });
  } catch (error) {
    next(error);
  }
};

// 3. Get Single Client
export const getClientById = async (req, res, next) => {
  try {
    const client = await projectService.getClientById(req.params.id);
    res.status(200).json({ success: true, data: client });
  } catch (error) {
    next(error);
  }
};


// ==================== PROJECT CONTROLLERS ====================

// 4. Create Project
export const createProject = async (req, res, next) => {
  try {
    const { client_id, title, total_cost } = req.body;

    if (!client_id || !title) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'client_id and title are required fields'
        }
      });
    }

    const project = await projectService.createProject(req.body, req.user.id);
    res.status(201).json({ success: true, data: project });
  } catch (error) {
    next(error);
  }
};

// 5. Get All Projects (with balance)
export const getProjects = async (req, res, next) => {
  try {
    const { status, client_id, category, search } = req.query;
    const projects = await projectService.getProjects({ status, client_id, category, search });
    res.status(200).json({ success: true, count: projects.length, data: projects });
  } catch (error) {
    next(error);
  }
};

// 6. Get Single Project
export const getProjectById = async (req, res, next) => {
  try {
    const project = await projectService.getProjectById(req.params.id);
    res.status(200).json({ success: true, data: project });
  } catch (error) {
    next(error);
  }
};

export const getProjectAccountStatement = async (req, res, next) => {
  try {
    const statement = await projectService.getProjectAccountStatement(req.params.id);
    res.status(200).json({ success: true, data: statement });
  } catch (error) {
    next(error);
  }
};

// 7. Update Project
export const updateProject = async (req, res, next) => {
  try {
    const updatedProject = await projectService.updateProject(req.params.id, req.body, req.user?.id);
    res.status(200).json({ success: true, data: updatedProject });
  } catch (error) {
    next(error);
  }
};

// 8. Delete Project
export const deleteProject = async (req, res, next) => {
  try {
    const result = await projectService.deleteProject(req.params.id);
    res.status(200).json({ success: true, message: result.message });
  } catch (error) {
    next(error);
  }
};

// ==================== PROJECT ACTIVITY CONTROLLERS ====================

// 9. Create Project Activity / Milestone Note
export const createProjectActivity = async (req, res, next) => {
  try {
    const { status, notes } = req.body;
    if (!notes && !status) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Status or notes is required for an activity record'
        }
      });
    }

    const activity = await projectService.createProjectActivity(req.params.id, req.body, req.user?.id);
    res.status(201).json({ success: true, data: activity });
  } catch (error) {
    next(error);
  }
};

// 10. Get Project Activities
export const getProjectActivities = async (req, res, next) => {
  try {
    const activities = await projectService.getProjectActivities(req.params.id);
    res.status(200).json({ success: true, count: activities.length, data: activities });
  } catch (error) {
    next(error);
  }
};

// 11. Delete Project Activity
export const deleteProjectActivity = async (req, res, next) => {
  try {
    const result = await projectService.deleteProjectActivity(req.params.activityId);
    res.status(200).json({ success: true, message: result.message });
  } catch (error) {
    next(error);
  }
};

// ==================== SUB-PROJECTS CONTROLLERS ====================

export const getProjectSubProjects = async (req, res, next) => {
  try {
    const subProjects = await projectService.getProjectSubProjects(req.params.id);
    res.status(200).json({ success: true, count: subProjects.length, data: subProjects });
  } catch (error) {
    next(error);
  }
};

export const addProjectSubProject = async (req, res, next) => {
  try {
    const { title } = req.body;
    if (!title || !String(title).trim()) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Sub-project title is required'
        }
      });
    }
    const created = await projectService.addProjectSubProject(req.params.id, req.body, req.user?.id);
    res.status(201).json({ success: true, data: created });
  } catch (error) {
    next(error);
  }
};

export const updateProjectSubProject = async (req, res, next) => {
  try {
    const updated = await projectService.updateProjectSubProject(req.params.subProjectId, req.body, req.user?.id);
    res.status(200).json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
};

export const deleteProjectSubProject = async (req, res, next) => {
  try {
    const result = await projectService.deleteProjectSubProject(req.params.subProjectId, req.user?.id);
    res.status(200).json({ success: true, message: result.message });
  } catch (error) {
    next(error);
  }
};

// ==================== PROJECT MODULES CONTROLLERS ====================

export const getProjectModules = async (req, res, next) => {
  try {
    const modules = await projectService.getProjectModules(req.params.id);
    res.status(200).json({ success: true, count: modules.length, data: modules });
  } catch (error) {
    next(error);
  }
};

export const addProjectModule = async (req, res, next) => {
  try {
    const { module_name } = req.body;
    if (!module_name || !String(module_name).trim()) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'module_name is required'
        }
      });
    }
    const created = await projectService.addProjectModule(req.params.id, req.body, req.user?.id);
    res.status(201).json({ success: true, data: created });
  } catch (error) {
    next(error);
  }
};

export const updateProjectModule = async (req, res, next) => {
  try {
    const updated = await projectService.updateProjectModule(req.params.moduleId, req.body, req.user?.id);
    res.status(200).json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
};

export const deleteProjectModule = async (req, res, next) => {
  try {
    const result = await projectService.deleteProjectModule(req.params.moduleId);
    res.status(200).json({ success: true, message: result.message });
  } catch (error) {
    next(error);
  }
};

