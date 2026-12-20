// src/api/listingsApi.js
// Data access layer — keeps all Supabase query/shape logic out of AppContext.
// Every function returns data already reshaped to match the exact JS shape

import supabase from '../../db/supabaseClient';
import { apiGet, apiPost, apiPut, apiPatch, apiDelete } from './http';

const AVATAR_BUCKET = 'avatars';

// ------------------------------------------------------------
// Read listings: served by the Express API (server/src/routes/listings.js),
// which runs the query and maps rows to the UI shape on the server.
// ------------------------------------------------------------
export async function fetchListings() {
  return apiGet('/api/listings');
}

export async function fetchListingById(id) {
  return apiGet(`/api/listings/${encodeURIComponent(id)}`);
}

// ------------------------------------------------------------
// Create a listing (used by landlord dashboard "post room" form)
// formData: { title, description, price, type, sharing, location, city,
//             latitude, longitude, amenities: [], images: [File, ...] }
// ------------------------------------------------------------
// Listing forms are sent as multipart/form-data so photos can travel with
// the text fields. Arrays are sent as JSON text.
function listingFormData(formData) {
  const body = new FormData();
  for (const key of ['title', 'description', 'price', 'type', 'sharing', 'location', 'city', 'latitude', 'longitude']) {
    body.append(key, formData[key] ?? '');
  }
  body.append('amenities', JSON.stringify(formData.amenities || []));
  return body;
}

// landlordId is no longer sent: the server takes it from your token.
// The server also uploads the photos and notifies admins.
export async function createListing(formData) {
  const body = listingFormData(formData);
  for (const file of formData.images || []) body.append('images', file);
  return apiPost('/api/listings', body);
}





// formData.images mixes existing photo URLs (strings) and new File objects.
export async function updateListing(id, formData) {
  const body = listingFormData(formData);
  if (formData.images) {
    const kept = formData.images.filter((img) => typeof img === 'string');
    body.append('keptImages', JSON.stringify(kept));
    for (const img of formData.images) {
      if (img instanceof File) body.append('newImages', img);
    }
  }
  return apiPut(`/api/listings/${encodeURIComponent(id)}`, body);
}

// ------------------------------------------------------------
// Moderation (admin dashboard)
// ------------------------------------------------------------
export async function updateListingStatus(id, newStatus) {
  // Re-stamping verified_at every time a listing (re-)becomes verified
  // restarts its 7-day tenant-visibility window — see listingLifecycle.js.
  const updates = { status: newStatus };
  if (newStatus === 'verified') {
    updates.verified_at = new Date().toISOString();
  }
  const { error } = await supabase.from('listings').update(updates).eq('id', id);
  if (error) throw error;
}

export async function deleteListing(id) {
  await apiDelete(`/api/listings/${encodeURIComponent(id)}`);
}

// ------------------------------------------------------------
// Saved listings
// ------------------------------------------------------------
// userId is no longer needed: the server knows who you are from your token.
export async function fetchSavedListingIds() {
  return apiGet('/api/saved');
}

export async function toggleSavedListing(_userId, listingId, isCurrentlySaved) {
  const path = `/api/saved/${encodeURIComponent(listingId)}`;
  if (isCurrentlySaved) await apiDelete(path);
  else await apiPost(path);
}

// ------------------------------------------------------------
// Inquiries
// ------------------------------------------------------------
// tenantId is no longer sent: the server takes it from your token (if any).
export async function sendInquiry(listingId, details) {
  await apiPost('/api/inquiries', {
    listingId,
    name: details.name,
    email: details.email,
    phone: details.phone,
    message: details.message,
  });
}

export async function fetchInquiriesForLandlord() {
  return apiGet('/api/inquiries/landlord');
}

export async function replyToInquiry(inquiryId, replyText) {
  await apiPatch(`/api/inquiries/${encodeURIComponent(inquiryId)}/reply`, { replyText });
}

// ------------------------------------------------------------
// Notifications
// ------------------------------------------------------------
export async function fetchNotifications() {
  return apiGet('/api/notifications');
}

// Creates a notification for the logged-in user and returns the saved row.
// (The server ignores userId: you can only notify yourself from the browser.)
export async function addNotification(_userId, title, message, type = 'info') {
  return apiPost('/api/notifications', { title, message, type });
}

export async function markNotificationRead(notificationId) {
  await apiPatch(`/api/notifications/${encodeURIComponent(notificationId)}/read`);
}

export async function clearAllNotifications() {
  await apiDelete('/api/notifications');
}

// Fan out a notification to every admin — used for events admins need to
// act on (new listing pending moderation, new KYC pending review).
export async function notifyAdmins(title, message, type = 'info') {
  const { data: admins, error: fetchError } = await supabase
    .from('profiles')
    .select('id')
    .eq('role', 'admin');
  if (fetchError) throw fetchError;
  if (!admins?.length) return;

  const { error } = await supabase
    .from('notifications')
    .insert(admins.map((a) => ({ user_id: a.id, title, message, type })));
  if (error) throw error;
}

// ------------------------------------------------------------
// Admin: users
// ------------------------------------------------------------
export async function fetchAllUsers() {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, role, name, phone, email, is_verified, kyc_status, is_suspended')
    .order('name', { ascending: true });
  if (error) throw error;
  return data;
}

// Goes through the admin_set_user_suspended RPC (SECURITY DEFINER) rather
// than a plain table update — profiles' RLS only allows a user to edit
// their own row, so a direct update to someone else's row would silently
// affect zero rows instead of erroring. See
// supabase/migrations/20260804_admin_set_user_suspended_rpc.sql.
export async function setUserSuspended(userId, suspended) {
  const { error } = await supabase.rpc('admin_set_user_suspended', {
    target_user_id: userId,
    suspended,
  });
  if (error) throw error;
}

// ------------------------------------------------------------
// Self-service profile edit (PATCH /api/me). The server only accepts
// name/phone: role, is_verified, kyc_status and is_suspended stay
// admin/server-controlled.
// ------------------------------------------------------------
export async function updateOwnProfile(_userId, { name, phone }) {
  return apiPatch('/api/me', { name, phone });
}

// ------------------------------------------------------------
// Profile picture — always stored at a fixed path per user so re-uploading
// simply overwrites (upsert), keeping storage from accumulating orphaned
// files. A cache-busting query param is stamped onto the stored URL since
// the path itself never changes and browsers/CDNs would otherwise keep
// showing the old image after an overwrite.
// ------------------------------------------------------------
export async function uploadAvatar(userId, blob) {
  const path = `${userId}/avatar.jpg`;
  const { error: uploadError } = await supabase.storage
    .from(AVATAR_BUCKET)
    .upload(path, blob, { upsert: true, contentType: 'image/jpeg' });
  if (uploadError) throw uploadError;

  const { data: publicUrlData } = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path);
  const avatar_url = `${publicUrlData.publicUrl}?v=${Date.now()}`;

  const { data, error } = await supabase
    .from('profiles')
    .update({ avatar_url })
    .eq('id', userId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function deleteAvatar(userId) {
  try {
    await supabase.storage.from(AVATAR_BUCKET).remove([`${userId}/avatar.jpg`]);
  } catch (err) {
    console.warn('Could not remove avatar from storage:', err.message);
  }

  const { data, error } = await supabase
    .from('profiles')
    .update({ avatar_url: null })
    .eq('id', userId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

// ------------------------------------------------------------
// Signup helper: check whether a phone number is already registered.
// supabase.auth.signUp() creates the profiles row via a server-side
// trigger, so a unique_violation from profiles_phone_unique inside that
// trigger surfaces as a generic GoTrue error ("Database error saving new
// user"), not a specific "phone already in use" message — this pre-check
// lets signupUser give a clear message in the common case instead.
// ------------------------------------------------------------
export async function checkPhoneExists(phone) {
  const { exists } = await apiGet(`/api/auth/phone-exists?phone=${encodeURIComponent(phone)}`);
  return exists;
}

// ------------------------------------------------------------
// The logged-in user's profile, from the token the http helper attaches.
// Throws an error with code 'ACCOUNT_SUSPENDED' for suspended accounts.
// ------------------------------------------------------------
export async function fetchMyProfile() {
  return apiGet('/api/me');
}
