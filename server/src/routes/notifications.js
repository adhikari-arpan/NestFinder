import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  getNotifications,
  createOwnNotification,
  markRead,
  clearAll,
} from '../controllers/notificationsController.js';

// Mounted at /api/notifications
const router = Router();

router.use(requireAuth);

router.get('/', getNotifications);
router.post('/', createOwnNotification);
router.patch('/:id/read', markRead);
router.delete('/', clearAll);

export default router;
