// src/api/kycApi.js
// Data access layer for the KYC verification feature. Follows the same
// conventions as listingsapi.js: supabase.from(...), throw raw error,
// return plain data shapes.

import supabase from '../../db/supabaseClient';
import { apiGet, apiPost } from './http';

const KYC_BUCKET = 'kyc-documents';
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

const SIGNED_URL_TTL_SECONDS = 300;

async function signPath(path) {
  if (!path) return null;
  const { data, error } = await supabase.storage
    .from(KYC_BUCKET)
    .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
  if (error) throw error;
  return data.signedUrl;
}

// Admin detail view: fetch a landlord's KYC row plus signed URLs for
// each uploaded document.
export async function fetchKYCByUserId(userId) {
  const { data, error } = await supabase
    .from('kyc_verifications')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;

  const [document_front_signed_url, document_back_signed_url, utility_bill_signed_url, selfie_signed_url] =
    await Promise.all([
      signPath(data.document_front_url),
      signPath(data.document_back_url),
      signPath(data.utility_bill_url),
      signPath(data.selfie_url),
    ]);

  return {
    ...data,
    document_front_signed_url,
    document_back_signed_url,
    utility_bill_signed_url,
    selfie_signed_url,
  };
}

// decision: 'approved' | 'rejected'
export async function reviewKYC(kycId, decision, reason, adminId) {
  const { error } = await supabase
    .from('kyc_verifications')
    .update({
      status: decision,
      rejection_reason: decision === 'rejected' ? reason : null,
      reviewed_by: adminId,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', kycId);
  if (error) throw error;
}
