import supabase from '../config/supabase.js';
import { httpError } from '../utils/httpError.js';
import { requiredString, optionalString } from '../utils/validate.js';

// POST /api/inquiries { listingId, name, email, phone, message }
// Guests can send inquiries too. If the sender is logged in, tenant_id
// comes from their token, never from the body.
export async function sendInquiry(req, res) {
  const { error } = await supabase.from('inquiries').insert({
    listing_id: requiredString(req.body.listingId, 'listingId', 100),
    tenant_id: req.user?.id ?? null,
    tenant_name: requiredString(req.body.name, 'name', 100),
    tenant_email: requiredString(req.body.email, 'email', 200),
    tenant_phone: optionalString(req.body.phone, 'phone', 30),
    message: requiredString(req.body.message, 'message', 2000),
  });
  // 23503 = no such listing, 22P02 = not a valid id
  if (error?.code === '23503' || error?.code === '22P02') {
    throw httpError(404, 'Listing not found');
  }
  if (error) throw error;
  res.status(201).json({ sent: true });
}

// GET /api/inquiries/landlord -> inquiries on the logged-in landlord's listings
export async function getLandlordInquiries(req, res) {
  const { data, error } = await supabase
    .from('inquiries')
    .select('*, listings!inner(landlord_id, title)')
    .eq('listings.landlord_id', req.user.id)
    .order('created_at', { ascending: false });
  if (error) throw error;
  res.json(data);
}

// PATCH /api/inquiries/:id/reply { replyText }
// Only the landlord who owns the inquiry's listing may reply.
export async function replyToInquiry(req, res) {
  const replyText = requiredString(req.body.replyText, 'replyText', 2000);

  const { data: inquiry, error: findError } = await supabase
    .from('inquiries')
    .select('id, listings!inner(landlord_id)')
    .eq('id', req.params.id)
    .maybeSingle();
  if (findError && findError.code !== '22P02') throw findError;
  if (!inquiry) throw httpError(404, 'Inquiry not found');
  if (inquiry.listings.landlord_id !== req.user.id) {
    throw httpError(403, 'You can only reply to inquiries on your own listings.');
  }

  const { error } = await supabase
    .from('inquiries')
    .update({ status: 'replied', reply_text: replyText })
    .eq('id', inquiry.id);
  if (error) throw error;
  res.status(204).end();
}
