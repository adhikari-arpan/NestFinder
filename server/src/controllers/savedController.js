import supabase from '../config/supabase.js';
import { httpError } from '../utils/httpError.js';

// All queries filter by req.user.id (from the verified token), so a user
// can only ever see or change their own saved listings.

// GET /api/saved -> ["listing-id", ...]
export async function getSavedIds(req, res) {
  const { data, error } = await supabase
    .from('saved_listings')
    .select('listing_id')
    .eq('user_id', req.user.id);
  if (error) throw error;
  res.json(data.map((row) => row.listing_id));
}

// POST /api/saved/:listingId
export async function saveListing(req, res) {
  const { error } = await supabase
    .from('saved_listings')
    .insert({ user_id: req.user.id, listing_id: req.params.listingId });
  // 23503 = no such listing, 22P02 = not a valid id
  if (error?.code === '23503' || error?.code === '22P02') {
    throw httpError(404, 'Listing not found');
  }
  // 23505 = already saved; saving twice is fine
  if (error && error.code !== '23505') throw error;
  res.status(204).end();
}

// DELETE /api/saved/:listingId
export async function unsaveListing(req, res) {
  const { error } = await supabase
    .from('saved_listings')
    .delete()
    .eq('user_id', req.user.id)
    .eq('listing_id', req.params.listingId);
  if (error) throw error;
  res.status(204).end();
}
