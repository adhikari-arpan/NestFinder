import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { getSavedIds, saveListing, unsaveListing } from '../controllers/savedController.js';

// Mounted at /api/saved
const router = Router();

router.use(requireAuth);

router.get('/', getSavedIds);
router.post('/:listingId', saveListing);
router.delete('/:listingId', unsaveListing);

export default router;
