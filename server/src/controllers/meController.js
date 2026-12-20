import supabase from '../config/supabase.js';
import { httpError } from '../utils/httpError.js';
import { requiredString } from '../utils/validate.js';

// GET /api/me: the logged-in user's profile.
// requireAuth already loaded it from the token, so there's nothing to query.
export function getMe(req, res) {
  res.json(req.user);
}

// PATCH /api/me { name, phone }
// Only name and phone can be changed here. role, is_verified, kyc_status
// and is_suspended are never read from the body, so a user can't promote
// themselves to admin.
export async function updateMe(req, res) {
  const { data, error } = await supabase
    .from('profiles')
    .update({
      name: requiredString(req.body.name, 'name', 100),
      phone: requiredString(req.body.phone, 'phone', 20),
    })
    .eq('id', req.user.id)
    .select()
    .single();
  // 23505 = unique constraint, i.e. another account already has this phone
  if (error?.code === '23505') throw httpError(409, 'This phone number is already registered.');
  if (error) throw error;
  res.json(data);
}
