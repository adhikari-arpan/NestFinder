import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { getMe, updateMe } from '../controllers/meController.js';

// Everything about the logged-in user. Mounted at /api/me.
const router = Router();

router.use(requireAuth); // every route below needs a logged-in user

router.get('/', getMe); // GET /api/me
router.patch('/', updateMe); // PATCH /api/me

export default router;
