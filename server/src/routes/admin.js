import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  getUsers,
  setUserSuspended,
  updateListingStatus,
  getPayments,
  updatePaymentStatus,
  getKycByUser,
  reviewKyc,
} from '../controllers/adminController.js';

// Mounted at /api/admin. One line protects every route in this file.
const router = Router();

router.use(requireAuth, requireRole('admin'));

router.get('/users', getUsers);
router.patch('/users/:id/suspension', setUserSuspended);

router.patch('/listings/:id/status', updateListingStatus);

router.get('/payments', getPayments);
router.patch('/payments/:id', updatePaymentStatus);

router.get('/kyc/:userId', getKycByUser);
router.patch('/kyc/:id', reviewKyc);

export default router;
