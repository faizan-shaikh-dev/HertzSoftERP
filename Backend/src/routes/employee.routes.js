import express from 'express';
import { authenticateToken, authorizeRoles } from '../middleware/authMiddleware.js';
import * as employeeController from '../controllers/employee.controller.js';

const router = express.Router();

// The ERP has one operator, who uses the Administrator account.
// Employee records contain sensitive personal and financial information.
router.use(authenticateToken, authorizeRoles('Administrator'));

router.get('/stats/summary', employeeController.getEmployeeStats);
router.get('/', employeeController.getEmployees);
router.get('/:id', employeeController.getEmployeeById);
router.post('/', employeeController.createEmployee);
router.put('/:id', employeeController.updateEmployee);
router.delete('/:id', employeeController.deleteEmployee);

export default router;

