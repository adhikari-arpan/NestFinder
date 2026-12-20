import supabase from '../config/supabase.js';
import { mapListingRow } from '../utils/mapListing.js';

// Same columns and joins the client used to request directly from Supabase
const LISTING_SELECT = `
  *,
  listing_images ( url, sort_order ),
  reviews ( rating, comment, profiles ( name ) ),
  profiles!listings_landlord_id_fkey ( name, phone, email, is_verified )
`;

// GET /api/listings
export async function getListings(req, res) {
  const { data, error } = await supabase
    .from('listings_with_rating')
    .select(LISTING_SELECT)
    .order('created_at', { ascending: false });

  if (error) throw error;
  res.json(data.map(mapListingRow));
}

// GET /api/listings/:id
export async function getListingById(req, res) {
  const { data, error } = await supabase
    .from('listings_with_rating')
    .select(LISTING_SELECT)
    .eq('id', req.params.id)
    .maybeSingle(); // returns null instead of an error when nothing matches

  // 22P02 = the id isn't a valid UUID, so it can't match any listing
  if (error && error.code !== '22P02') throw error;
  if (!data) return res.status(404).json({ error: 'Listing not found' });

  res.json(mapListingRow(data));
}
