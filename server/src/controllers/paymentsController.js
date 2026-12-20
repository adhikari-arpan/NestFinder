import supabase from '../config/supabase.js';
import { httpError } from '../utils/httpError.js';
import { optionalString, requiredNumber, oneOf, parseJson } from '../utils/validate.js';
import { safeFileName } from '../middleware/upload.js';
import { notifyAdmins } from '../services/notifications.js';

const PAYMENT_BUCKET = 'payment-proofs';
const PAYMENT_TYPES = ['distance_radius', 'landlord_listing'];
const ACCESS_HOURS = 48;

export function formatRadius(meters) {
  return meters >= 1000 ? `${meters / 1000}km` : `${meters}m`;
}

// Uploads the screenshot to Storage. If the bucket doesn't exist yet, falls
// back to storing the image itself as a data URL, like the old client did.
async function storeProof(file, ownerId) {
  if (!file) return null;
  const path = `${ownerId || 'guest'}/${Date.now()}-${safeFileName(file.originalname)}`;
  const { error } = await supabase.storage
    .from(PAYMENT_BUCKET)
    .upload(path, file.buffer, { contentType: file.mimetype });
  if (!error) return supabase.storage.from(PAYMENT_BUCKET).getPublicUrl(path).data.publicUrl;

  console.warn('Payment proof upload failed, storing as data URL:', error.message);
  return `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
}

function readLocation(value) {
  const location = parseJson(value, 'targetLocation', null);
  if (location === null) return null;
  if (
    typeof location !== 'object' ||
    !Number.isFinite(Number(location.lat)) ||
    !Number.isFinite(Number(location.lng))
  ) {
    throw httpError(400, 'targetLocation must be { name, lat, lng }');
  }
  return { name: String(location.name || '').slice(0, 200), lat: Number(location.lat), lng: Number(location.lng) };
}

// POST /api/payments  (multipart: payment fields + proof image)
// Guests can pay too. For logged-in users, who paid comes from the token.
export async function submitPayment(req, res) {
  const body = req.body;
  const user = req.user;

  const row = {
    user_id: user?.id ?? null,
    user_name: user?.name || optionalString(body.userName, 'userName', 100) || 'Anonymous Tenant',
    user_email: user?.email || optionalString(body.userEmail, 'userEmail', 200) || '',
    user_phone: user?.phone || optionalString(body.userPhone, 'userPhone', 30) || '',
    payment_type: oneOf(body.paymentType || 'distance_radius', 'paymentType', PAYMENT_TYPES),
    amount: requiredNumber(body.amount, 'amount', { min: 1, max: 1_000_000 }),
    target_location: readLocation(body.targetLocation),
    target_radius: requiredNumber(body.targetRadius || 1000, 'targetRadius', { min: 1, max: 100_000 }),
    transaction_code: optionalString(body.transactionCode, 'transactionCode', 100) || '',
    status: 'pending', // only an admin can approve
  };
  row.proof_image_url = await storeProof(req.file, row.user_id);

  const { data, error } = await supabase.from('payments').insert(row).select().single();
  if (error) throw error;

  await notifyAdmins(
    'Payment Verification Needed',
    data.payment_type === 'landlord_listing'
      ? `${data.user_name} submitted a listing fee payment of Rs. ${data.amount}.`
      : `${data.user_name} submitted payment proof of Rs. ${data.amount} for ${formatRadius(data.target_radius)} radius.`,
    'admin',
  );
  res.status(201).json(data);
}

// GET /api/payments/me -> your payment history
export async function getMyPayments(req, res) {
  const { data, error } = await supabase
    .from('payments')
    .select('*')
    .eq('user_id', req.user.id)
    .order('created_at', { ascending: false });
  if (error) throw error;
  res.json(data);
}

// GET /api/payments/me/pending?type=distance_radius -> latest pending payment or null
export async function getMyPendingPayment(req, res) {
  const { data, error } = await supabase
    .from('payments')
    .select('*')
    .eq('user_id', req.user.id)
    .eq('payment_type', oneOf(req.query.type, 'type', PAYMENT_TYPES))
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
    .limit(1);
  if (error) throw error;
  res.json(data[0] || null);
}

// GET /api/payments/me/access -> your active 48-hour radius access, or null
export async function getMyAccess(req, res) {
  const { data, error } = await supabase
    .from('payments')
    .select('*')
    .eq('user_id', req.user.id)
    .eq('status', 'approved')
    .order('approved_at', { ascending: false })
    .limit(1);
  if (error) throw error;

  const payment = data[0];
  if (!payment) return res.json(null);

  const paidAt = new Date(payment.approved_at || payment.created_at).getTime();
  const paidUntil = paidAt + ACCESS_HOURS * 60 * 60 * 1000;
  if (paidUntil <= Date.now()) return res.json(null);

  res.json({
    userId: req.user.id,
    activeRadius: Number(payment.target_radius),
    location: payment.target_location,
    pricePaid: payment.amount,
    paidUntil,
    paidAt,
  });
}
