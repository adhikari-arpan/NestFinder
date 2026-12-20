import supabase from '../config/supabase.js';
import { httpError } from '../utils/httpError.js';
import { requiredString } from '../utils/validate.js';

const AVATAR_BUCKET = 'avatars';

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

async function setAvatarUrl(userId, avatarUrl) {
  const { data, error } = await supabase
    .from('profiles')
    .update({ avatar_url: avatarUrl })
    .eq('id', userId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

// POST /api/me/avatar  (multipart: avatar)
// Always stored at the same path per user, so a new upload overwrites the
// old one. The ?v= timestamp makes browsers load the new picture instead
// of a cached copy of the old one.
export async function uploadAvatar(req, res) {
  if (!req.file) throw httpError(400, 'avatar file is required');

  const path = `${req.user.id}/avatar.jpg`;
  const { error } = await supabase.storage
    .from(AVATAR_BUCKET)
    .upload(path, req.file.buffer, { upsert: true, contentType: req.file.mimetype });
  if (error) throw error;

  const { publicUrl } = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path).data;
  res.json(await setAvatarUrl(req.user.id, `${publicUrl}?v=${Date.now()}`));
}

// DELETE /api/me/avatar
export async function deleteAvatar(req, res) {
  const { error } = await supabase.storage
    .from(AVATAR_BUCKET)
    .remove([`${req.user.id}/avatar.jpg`]);
  if (error) console.warn('Could not remove avatar from storage:', error.message);

  res.json(await setAvatarUrl(req.user.id, null));
}
