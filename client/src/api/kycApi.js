// src/api/kycApi.js
// KYC verification feature: calls the Express API (server/src/routes/kyc.js
// and the admin routes). validateKycFile gives instant feedback in the form;
// the server checks the files again.

import { apiGet, apiPost, apiPatch } from './http';

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'application/pdf'];
const MAX_SIZE_MB = 5;

export function validateKycFile(file) {
  if (!ACCEPTED_TYPES.includes(file.type)) {
    return 'Only JPG, PNG, or PDF files are supported.';
  }
  if (file.size > MAX_SIZE_MB * 1024 * 1024) {
    return `"${file.name}" is over ${MAX_SIZE_MB}MB.`;
  }
  return null;
}

// formData: { first_name, last_name, province, district, municipality, tole,
//             phone, latitude, longitude, document_type, document_number,
//             utility_bill_type }
// files: { document_front, document_back?, utility_bill, selfie? } -> File
// userId/userEmail are no longer sent: the server takes them from your token.
// The server stores the files in the private bucket and notifies admins.
export async function submitKYC(_userId, _userEmail, formData, files) {
  const body = new FormData();
  for (const [key, value] of Object.entries(formData)) body.append(key, value ?? '');
  for (const [field, file] of Object.entries(files)) {
    if (file) body.append(field, file);
  }
  return apiPost('/api/kyc', body);
}

export async function fetchMyKYC() {
  return apiGet('/api/kyc/me');
}

// Admin detail view: a landlord's KYC row plus short-lived signed URLs for
// each private document, created by the server.
export async function fetchKYCByUserId(userId) {
  return apiGet(`/api/admin/kyc/${encodeURIComponent(userId)}`);
}

// decision: 'approved' | 'rejected'. adminId is no longer sent: the server
// records the reviewer from the token and notifies the user.
export async function reviewKYC(kycId, decision, reason) {
  await apiPatch(`/api/admin/kyc/${encodeURIComponent(kycId)}`, { decision, reason });
}
