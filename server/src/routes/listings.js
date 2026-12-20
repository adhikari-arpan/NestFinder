import { Router } from 'express';
import { getListings, getListingById } from '../controllers/listingsController.js';

// Paths here are relative to where index.js mounts this router (/api/listings)
const router = Router();

router.get('/', getListings); // GET /api/listings
router.get('/:id', getListingById); // GET /api/listings/:id

export default router;
