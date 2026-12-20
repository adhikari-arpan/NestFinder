import multer from 'multer';
import { httpError } from '../utils/httpError.js';

// multer reads multipart/form-data (forms with files).
// memoryStorage keeps each file in RAM as req.file(s).buffer, which we then
// send straight to Supabase Storage. Nothing is written to the server's disk,
// which matters on hosts like Render where the disk is wiped on restart.
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB, same limit the client shows

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const DOCUMENT_TYPES = ['image/jpeg', 'image/png', 'application/pdf'];

function onlyTypes(allowed) {
  return (req, file, accept) => {
    if (allowed.includes(file.mimetype)) accept(null, true);
    else accept(httpError(400, `"${file.originalname}" is not a supported file type.`));
  };
}

function uploader(allowedTypes, maxFiles) {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_FILE_SIZE, files: maxFiles },
    fileFilter: onlyTypes(allowedTypes),
  });
}

// Listing photos and avatars
export const imageUpload = uploader(IMAGE_TYPES, 6);
// KYC documents (images or PDF)
export const documentUpload = uploader(DOCUMENT_TYPES, 4);
// Payment screenshots: any image type, one file
export const proofUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE, files: 1 },
  fileFilter: (req, file, accept) =>
    file.mimetype.startsWith('image/')
      ? accept(null, true)
      : accept(httpError(400, 'Payment proof must be an image.')),
});

// Removes characters that could break a storage path
export function safeFileName(name) {
  return name.replace(/[^a-zA-Z0-9.-]/g, '_').slice(-100);
}
