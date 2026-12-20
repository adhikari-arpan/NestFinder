import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { imageUpload } from '../middleware/upload.js';
import { getMe, updateMe, uploadAvatar, deleteAvatar } from '../controllers/meController.js';

// Everything about the logged-in user. Mounted at /api/me.
const router = Router();

router.use(requireAuth); // every route below needs a logged-in user

router.get('/', getMe); // GET /api/me
router.patch('/', updateMe); // PATCH /api/me
router.post('/avatar', imageUpload.single('avatar'), uploadAvatar); // POST /api/me/avatar
router.delete('/avatar', deleteAvatar); // DELETE /api/me/avatar

export default router;
