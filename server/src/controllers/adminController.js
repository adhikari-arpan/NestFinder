import supabase from '../config/supabase.js';
import { httpError } from '../utils/httpError.js';
import { oneOf, optionalString } from '../utils/validate.js';
import { createNotification } from '../services/notifications.js';
import { formatRadius } from './paymentsController.js';
import { KYC_BUCKET } from './kycController.js';

// Every route using this controller sits behind requireAuth + requireRole('admin').

// ------------------------------------------------------------
// Users
// ------------------------------------------------------------

// GET /api/admin/users
export async function getUsers(req, res) {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, role, name, phone, email, is_verified, kyc_status, is_suspended')
    .order('name', { ascending: true });
  if (error) throw error;
  res.json(data);
}

// PATCH /api/admin/users/:id/suspension { suspended: true | false }
// Replaces the admin_set_user_suspended database function: that function
// checked the caller's own login, which the server's service key doesn't
// have. The admin check now happens in requireRole('admin') instead.
export async function setUserSuspended(req, res) {
  if (typeof req.body.suspended !== 'boolean') {
    throw httpError(400, 'suspended must be true or false');
  }
  if (req.params.id === req.user.id) {
    throw httpError(400, 'You cannot suspend your own account.');
  }

  const { data, error } = await supabase
    .from('profiles')
    .update({ is_suspended: req.body.suspended })
    .eq('id', req.params.id)
    .select('id');
  if (error && error.code !== '22P02') throw error;
  if (!data?.length) throw httpError(404, 'User not found');
  res.status(204).end();
}

// ------------------------------------------------------------
// Listing moderation
// ------------------------------------------------------------

// PATCH /api/admin/listings/:id/status { status }
export async function updateListingStatus(req, res) {
  const status = oneOf(req.body.status, 'status', ['pending', 'verified', 'flagged']);
  const updates = { status };
  // Re-stamping verified_at restarts the 7-day visibility window
  if (status === 'verified') updates.verified_at = new Date().toISOString();

  const { data, error } = await supabase
    .from('listings')
    .update(updates)
    .eq('id', req.params.id)
    .select('id');
  if (error && error.code !== '22P02') throw error;
  if (!data?.length) throw httpError(404, 'Listing not found');
  res.status(204).end();
}

// ------------------------------------------------------------
// Payments
// ------------------------------------------------------------

// GET /api/admin/payments
export async function getPayments(req, res) {
  const { data, error } = await supabase
    .from('payments')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  res.json(data);
}

// PATCH /api/admin/payments/:id { status: 'approved' | 'rejected', adminNotes }
// Returns the updated payment, which the dashboard uses to grant access.
export async function updatePaymentStatus(req, res) {
  const status = oneOf(req.body.status, 'status', ['approved', 'rejected']);
  const adminNotes = optionalString(req.body.adminNotes, 'adminNotes', 1000) || '';

  const { data, error } = await supabase
    .from('payments')
    .update({
      status,
      admin_notes: adminNotes,
      approved_at: status === 'approved' ? new Date().toISOString() : null,
    })
    .eq('id', req.params.id)
    .select()
    .maybeSingle();
  if (error && error.code !== '22P02') throw error;
  if (!data) throw httpError(404, 'Payment not found');

  if (data.user_id) {
    const approved = status === 'approved';
    const isListingFee = data.payment_type === 'landlord_listing';
    await createNotification(
      data.user_id,
      approved ? 'Payment Approved! 🎉' : 'Payment Proof Rejected',
      approved
        ? isListingFee
          ? `Your listing fee of Rs. ${data.amount} was verified — your listing is now live!`
          : `Your payment of Rs. ${data.amount} for ${formatRadius(data.target_radius)} room access was verified and approved! Access unlocked for 48 hours.`
        : `Your payment proof was rejected. Reason: ${adminNotes || 'Receipt unreadable or invalid.'}`,
      approved ? 'payment' : 'warning',
    );
  }
  res.json(data);
}

// ------------------------------------------------------------
// KYC review
// ------------------------------------------------------------

const SIGNED_URL_SECONDS = 300; // document links stop working after 5 minutes

async function signedUrl(path) {
  if (!path) return null;
  const { data, error } = await supabase.storage
    .from(KYC_BUCKET)
    .createSignedUrl(path, SIGNED_URL_SECONDS);
  if (error) throw error;
  return data.signedUrl;
}

// GET /api/admin/kyc/:userId -> the user's KYC record with temporary links
// to the private documents, or null
export async function getKycByUser(req, res) {
  const { data, error } = await supabase
    .from('kyc_verifications')
    .select('*')
    .eq('user_id', req.params.userId)
    .maybeSingle();
  if (error && error.code !== '22P02') throw error;
  if (!data) return res.json(null);

  const [front, back, bill, selfie] = await Promise.all([
    signedUrl(data.document_front_url),
    signedUrl(data.document_back_url),
    signedUrl(data.utility_bill_url),
    signedUrl(data.selfie_url),
  ]);
  res.json({
    ...data,
    document_front_signed_url: front,
    document_back_signed_url: back,
    utility_bill_signed_url: bill,
    selfie_signed_url: selfie,
  });
}

// PATCH /api/admin/kyc/:id { decision: 'approved' | 'rejected', reason }
export async function reviewKyc(req, res) {
  const decision = oneOf(req.body.decision, 'decision', ['approved', 'rejected']);
  const reason = optionalString(req.body.reason, 'reason', 1000);
  if (decision === 'rejected' && !reason) {
    throw httpError(400, 'A reason is required when rejecting.');
  }

  const { data, error } = await supabase
    .from('kyc_verifications')
    .update({
      status: decision,
      rejection_reason: decision === 'rejected' ? reason : null,
      reviewed_by: req.user.id, // from the token, not the body
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', req.params.id)
    .select('id, user_id')
    .maybeSingle();
  if (error && error.code !== '22P02') throw error;
  if (!data) throw httpError(404, 'KYC submission not found');

  await createNotification(
    data.user_id,
    decision === 'approved' ? 'KYC Verification Approved' : 'KYC Verification Rejected',
    decision === 'approved'
      ? 'Your KYC submission has been approved. You can now post room listings.'
      : `Your KYC submission was rejected: "${reason}". Please update and resubmit.`,
    'info',
  );
  res.status(204).end();
}
