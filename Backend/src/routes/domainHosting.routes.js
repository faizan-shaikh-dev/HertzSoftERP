import { Router } from 'express';
import {
  getRecords,
  getAlerts,
  getRecordById,
  createRecord,
  createInvoice,
  updateRecord,
  renewRecord,
  notifyClient,
  deleteRecord,
  triggerAlertScan
} from '../controllers/domainHosting.controller.js';
import { authenticateToken, authorizeRoles } from '../middleware/authMiddleware.js';

const router = Router();

router.use(authenticateToken);

router.get('/alerts', getAlerts);
router.post('/run-alerts', triggerAlertScan);

router.get('/', getRecords);
router.post('/', createRecord);
router.post('/:id/invoices', createInvoice);
router.get('/:id', getRecordById);
router.put('/:id', updateRecord);
router.patch('/:id', updateRecord);
router.post('/:id/renew', renewRecord);
router.post('/:id/notify-client', notifyClient);
router.delete('/:id', authorizeRoles('Administrator'), deleteRecord);

export default router;

