import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { documentUpload } from '../middleware/upload.js';
import { submitKyc, getMyKyc } from '../controllers/kycController.js';

// Mounted at /api/kyc
const router = Router();

router.use(requireAuth);

router.post(
  '/',
  documentUpload.fields([
    { name: 'document_front', maxCount: 1 },
    { name: 'document_back', maxCount: 1 },
    { name: 'utility_bill', maxCount: 1 },
    { name: 'selfie', maxCount: 1 },
  ]),
  submitKyc,
);
router.get('/me', getMyKyc);

export default router;
