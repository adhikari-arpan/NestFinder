import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { imageUpload } from '../middleware/upload.js';
import {
  getListings,
  getListingById,
  createListing,
  updateListing,
  deleteListing,
  requireListingOwner,
} from '../controllers/listingsController.js';

// Paths here are relative to where index.js mounts this router (/api/listings).
// Middleware runs left to right: check who you are, then whether you own
// the listing, and only then read the uploaded files.
const router = Router();

router.get('/', getListings);
router.get('/:id', getListingById);

router.post(
  '/',
  requireAuth,
  requireRole('landlord', 'admin'),
  imageUpload.array('images', 6),
  createListing,
);
router.put(
  '/:id',
  requireAuth,
  requireListingOwner,
  imageUpload.array('newImages', 6),
  updateListing,
);
router.delete('/:id', requireAuth, requireListingOwner, deleteListing);

export default router;
