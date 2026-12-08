import { Router } from 'express';
import {
  createProject,
  getProjects,
  getProjectById,
  getProjectAccountStatement,
  updateProject,
  deleteProject,
  createProjectActivity,
  getProjectActivities,
  deleteProjectActivity,
  getProjectSubProjects,
  addProjectSubProject,
  updateProjectSubProject,
  deleteProjectSubProject,
  getProjectModules,
  addProjectModule,
  updateProjectModule,
  deleteProjectModule
} from '../controllers/project.controller.js';
import { authenticateToken, authorizeRoles } from '../middleware/authMiddleware.js';

const router = Router();

// Protect with Token
router.use(authenticateToken);

// Sub-Project Endpoints (place static subpaths before /:id)
router.put('/sub-projects/:subProjectId', updateProjectSubProject);
router.patch('/sub-projects/:subProjectId', updateProjectSubProject);
router.delete('/sub-projects/:subProjectId', authorizeRoles('Administrator'), deleteProjectSubProject);

// Individual Module Endpoints (place static subpaths before /:id)
router.put('/modules/:moduleId', updateProjectModule);
router.patch('/modules/:moduleId', updateProjectModule);
router.delete('/modules/:moduleId', authorizeRoles('Administrator'), deleteProjectModule);
router.delete('/activities/:activityId', authorizeRoles('Administrator'), deleteProjectActivity);

// Project Endpoints
router.post('/', createProject);
router.get('/', getProjects);
router.get('/:id/sub-projects', getProjectSubProjects);
router.post('/:id/sub-projects', addProjectSubProject);
router.get('/:id/modules', getProjectModules);
router.post('/:id/modules', addProjectModule);
router.get('/:id/activities', getProjectActivities);
router.get('/:id/account-statement', getProjectAccountStatement);
router.post('/:id/activities', createProjectActivity);
router.get('/:id', getProjectById);
router.put('/:id', updateProject);
router.patch('/:id', updateProject);
router.delete('/:id', authorizeRoles('Administrator'), deleteProject);

export default router;

