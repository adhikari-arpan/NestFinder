import { Router } from 'express';
import { requireAuth, optionalAuth, requireRole } from '../middleware/auth.js';
import {
  sendInquiry,
  getLandlordInquiries,
  replyToInquiry,
} from '../controllers/inquiriesController.js';

// Mounted at /api/inquiries
const router = Router();

router.post('/', optionalAuth, sendInquiry); // guests allowed
router.get('/landlord', requireAuth, requireRole('landlord'), getLandlordInquiries);
router.patch('/:id/reply', requireAuth, requireRole('landlord'), replyToInquiry);

export default router;
