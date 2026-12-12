import { Router } from 'express';
import { authenticateToken, authorizeRoles } from '../middleware/authMiddleware.js';
import * as certController from '../controllers/certificate.controller.js';

const router = Router();

//Public verification route
router.get('/verify/:serial_no', certController.verifyCertificate);

//Protected routes
router.post('/', authenticateToken, authorizeRoles('Administrator', 'HR'), certController.issueCertificate);
router.put('/:id', authenticateToken, authorizeRoles('Administrator', 'HR'), certController.updateCertificate);
router.post('/:id/email', authenticateToken, authorizeRoles('Administrator', 'HR'), certController.emailCertificate);
router.get('/', authenticateToken, certController.getCertificates);
router.get('/:id/pdf', authenticateToken, authorizeRoles('Administrator'), certController.downloadCertificatePdf);
router.get('/:id', authenticateToken, certController.getCertificateById);
router.delete('/:id', authenticateToken, authorizeRoles('Administrator', 'HR'), certController.deleteCertificate);

// Browser HTML preview route (Direct print/PDF view)
router.get(
  '/:id/preview',
  authenticateToken,
  authorizeRoles('Administrator'),
  certController.previewCertificateHtml
);

export default router;

