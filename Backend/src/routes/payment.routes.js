import { Router } from 'express';
import {
  recordPayment,
  getPayments,
  getPaymentById,
  updatePayment,
  deletePayment,
  getFinancialSummary
} from '../controllers/payment.controller.js';
import { authenticateToken, authorizeRoles } from '../middleware/authMiddleware.js';

const router = Router();

// The ERP has one operator, who uses the Administrator account.
// Require that account for every finance operation, not just authentication.
router.use(authenticateToken, authorizeRoles('Administrator'));

// 1. Overall Financial Summary
router.get('/summary', getFinancialSummary);

// 2. Payment CRUD Endpoints
router.post('/', recordPayment);                                       // Record a new payment (installment)
router.get('/', getPayments);                                          // Get payments list (?project_id=... or ?client_id=...)
router.get('/:id', getPaymentById);                                    // Get single payment receipt
router.put('/:id', updatePayment);                                     // Update a payment installment
router.patch('/:id', updatePayment);                                   // Update a payment installment (PATCH)
router.delete('/:id', authorizeRoles('Administrator'), deletePayment); // Delete a payment record (Admin only)

export default router;

