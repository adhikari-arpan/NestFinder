import { Router } from 'express';
import { requireAuth, optionalAuth } from '../middleware/auth.js';
import { proofUpload } from '../middleware/upload.js';
import {
  submitPayment,
  getMyPayments,
  getMyPendingPayment,
  getMyAccess,
} from '../controllers/paymentsController.js';

// Mounted at /api/payments
const router = Router();

router.post('/', optionalAuth, proofUpload.single('proof'), submitPayment); // guests allowed
router.get('/me', requireAuth, getMyPayments);
router.get('/me/pending', requireAuth, getMyPendingPayment);
router.get('/me/access', requireAuth, getMyAccess);

export default router;
