import supabase from '../config/supabase.js';
import { httpError } from '../utils/httpError.js';
import { requiredString, optionalString, requiredNumber } from '../utils/validate.js';
import { notifyAdmins } from '../services/notifications.js';

export const KYC_BUCKET = 'kyc-documents'; // private bucket
const FILE_FIELDS = ['document_front', 'document_back', 'utility_bill', 'selfie'];

function extensionFor(file) {
  const fromName = file.originalname.includes('.') ? file.originalname.split('.').pop() : '';
  if (/^[a-z0-9]{1,5}$/i.test(fromName)) return fromName.toLowerCase();
  return file.mimetype === 'application/pdf' ? 'pdf' : 'jpg';
}

async function findKyc(userId) {
  const { data, error } = await supabase
    .from('kyc_verifications')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

// POST /api/kyc  (multipart: form fields + document_front, document_back,
// utility_bill, selfie). Submitting again overwrites the earlier submission.
export async function submitKyc(req, res) {
  const body = req.body;
  const files = req.files || {}; // multer .fields() gives { fieldName: [file] }
  const existing = await findKyc(req.user.id);

  // A first submission must include the two required documents
  for (const field of ['document_front', 'utility_bill']) {
    if (!files[field] && !existing?.[`${field}_url`]) {
      throw httpError(400, `${field} file is required`);
    }
  }

  const row = {
    user_id: req.user.id,
    email: req.user.email,
    first_name: requiredString(body.first_name, 'first_name', 100),
    last_name: requiredString(body.last_name, 'last_name', 100),
    province: requiredString(body.province, 'province', 100),
    district: requiredString(body.district, 'district', 100),
    municipality: requiredString(body.municipality, 'municipality', 100),
    tole: requiredString(body.tole, 'tole', 200),
    phone: requiredString(body.phone, 'phone', 30),
    latitude: requiredNumber(body.latitude, 'latitude', { min: -90, max: 90 }),
    longitude: requiredNumber(body.longitude, 'longitude', { min: -180, max: 180 }),
    document_type: requiredString(body.document_type, 'document_type', 50),
    document_number: requiredString(body.document_number, 'document_number', 100),
    utility_bill_type: optionalString(body.utility_bill_type, 'utility_bill_type', 50),
    // A new submission always goes back to pending review
    status: 'pending',
    rejection_reason: null,
    reviewed_by: null,
    reviewed_at: null,
  };

  // Path is fixed per user and field, so resubmitting overwrites the old file
  for (const field of FILE_FIELDS) {
    const file = files[field]?.[0];
    if (!file) continue;
    const path = `${req.user.id}/${field}.${extensionFor(file)}`;
    const { error } = await supabase.storage
      .from(KYC_BUCKET)
      .upload(path, file.buffer, { upsert: true, contentType: file.mimetype });
    if (error) throw error;
    row[`${field}_url`] = path; // the private path, not a public URL
  }

  const { data, error } = await supabase
    .from('kyc_verifications')
    .upsert(row, { onConflict: 'user_id' })
    .select()
    .single();
  if (error) throw error;

  await notifyAdmins(
    'KYC Submission Pending Review',
    `${row.first_name} ${row.last_name} submitted KYC verification and needs review.`,
    'kyc',
  );
  res.status(201).json(data);
}

// GET /api/kyc/me -> your submission, or null
export async function getMyKyc(req, res) {
  res.json(await findKyc(req.user.id));
}
