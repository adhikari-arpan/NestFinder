import supabase from '../config/supabase.js';
import { mapListingRow } from '../utils/mapListing.js';
import { httpError } from '../utils/httpError.js';
import {
  requiredString,
  optionalString,
  requiredNumber,
  parseJson,
} from '../utils/validate.js';
import { safeFileName } from '../middleware/upload.js';
import { notifyAdmins } from '../services/notifications.js';

const IMAGE_BUCKET = 'listing-images';
const MAX_IMAGES = 6;

// Same columns and joins the client used to request directly from Supabase
const LISTING_SELECT = `
  *,
  listing_images ( url, sort_order ),
  reviews ( rating, comment, profiles ( name ) ),
  profiles!listings_landlord_id_fkey ( name, phone, email, is_verified )
`;

// ------------------------------------------------------------
// Helpers
// ------------------------------------------------------------

// One listing in the UI shape, or null if it doesn't exist
async function findListing(id) {
  const { data, error } = await supabase
    .from('listings_with_rating')
    .select(LISTING_SELECT)
    .eq('id', id)
    .maybeSingle();
  // 22P02 = the id isn't a valid UUID, so it can't match any listing
  if (error && error.code !== '22P02') throw error;
  return data ? mapListingRow(data) : null;
}

// Reads and checks the listing fields from a multipart form.
// Every field is validated, so nothing unexpected (like status or
// landlord_id) can be set by the client.
function readListingFields(body) {
  const latitude = requiredNumber(body.latitude, 'latitude', { min: -90, max: 90 });
  const longitude = requiredNumber(body.longitude, 'longitude', { min: -180, max: 180 });
  const amenities = parseJson(body.amenities, 'amenities', []);
  if (!Array.isArray(amenities) || amenities.some((a) => typeof a !== 'string')) {
    throw httpError(400, 'amenities must be a list of text values');
  }

  return {
    title: requiredString(body.title, 'title', 150),
    description: optionalString(body.description, 'description', 5000) || '',
    price: requiredNumber(body.price, 'price', { min: 0, max: 10_000_000 }),
    type: requiredString(body.type, 'type', 50),
    sharing: requiredString(body.sharing, 'sharing', 50),
    location: requiredString(body.location, 'location', 200),
    city: requiredString(body.city, 'city', 100),
    // Safe to build this text because latitude/longitude are checked numbers
    geom: `SRID=4326;POINT(${longitude} ${latitude})`,
    amenities,
  };
}

// Uploads files from multer to Storage and returns their public URLs
async function uploadImages(listingId, files) {
  const urls = [];
  for (const [index, file] of files.entries()) {
    const path = `${listingId}/${Date.now()}-${index}-${safeFileName(file.originalname)}`;
    const { error } = await supabase.storage
      .from(IMAGE_BUCKET)
      .upload(path, file.buffer, { contentType: file.mimetype });
    if (error) throw error;
    urls.push(supabase.storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl);
  }
  return urls;
}

async function saveImageRows(listingId, urls) {
  if (!urls.length) return;
  const rows = urls.map((url, i) => ({ listing_id: listingId, url, sort_order: i }));
  const { error } = await supabase.from('listing_images').insert(rows);
  if (error) throw error;
}

function storagePathFromUrl(url) {
  const marker = `/${IMAGE_BUCKET}/`;
  const index = url.indexOf(marker);
  return index >= 0 ? url.slice(index + marker.length) : null;
}

async function removeStorageFiles(paths) {
  if (!paths.length) return;
  const { error } = await supabase.storage.from(IMAGE_BUCKET).remove(paths);
  if (error) console.warn('Could not remove listing images:', error.message);
}

// ------------------------------------------------------------
// Middleware: only the listing's landlord (or an admin) may continue.
// Runs before multer, so files from other users are never even read.
// ------------------------------------------------------------
export async function requireListingOwner(req, res, next) {
  const { data: listing, error } = await supabase
    .from('listings')
    .select('id, landlord_id')
    .eq('id', req.params.id)
    .maybeSingle();
  if (error && error.code !== '22P02') throw error;
  if (!listing) throw httpError(404, 'Listing not found');

  if (listing.landlord_id !== req.user.id && req.user.role !== 'admin') {
    throw httpError(403, 'You can only change your own listings.');
  }
  req.listing = listing;
  next();
}

// ------------------------------------------------------------
// Reads (public)
// ------------------------------------------------------------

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
  const listing = await findListing(req.params.id);
  if (!listing) throw httpError(404, 'Listing not found');
  res.json(listing);
}

// ------------------------------------------------------------
// Writes
// ------------------------------------------------------------

// POST /api/listings  (multipart: listing fields + images[])
export async function createListing(req, res) {
  if (req.user.role === 'landlord' && !req.user.is_verified) {
    throw httpError(403, 'Complete KYC verification to post listings.');
  }
  const fields = readListingFields(req.body);
  const files = req.files || [];

  // landlord_id comes from the token; status is left to the database default
  const { data: listing, error } = await supabase
    .from('listings')
    .insert({ ...fields, landlord_id: req.user.id })
    .select('id')
    .single();
  if (error) throw error;

  try {
    await saveImageRows(listing.id, await uploadImages(listing.id, files));
  } catch (err) {
    // Don't leave a half-created listing behind if the images failed
    const { data: uploaded } = await supabase.storage.from(IMAGE_BUCKET).list(listing.id);
    await removeStorageFiles((uploaded || []).map((f) => `${listing.id}/${f.name}`));
    await supabase.from('listings').delete().eq('id', listing.id);
    throw err;
  }

  const created = await findListing(listing.id);
  await notifyAdmins(
    'New Listing Pending Review',
    `"${created.title}" was submitted by ${req.user.name || 'a landlord'} and needs moderation.`,
    'listing',
  );
  res.status(201).json(created);
}

// PUT /api/listings/:id  (multipart: listing fields, keptImages JSON, newImages[])
// keptImages = URLs of existing photos to keep, in order. When it's left
// out, the photos are not changed.
export async function updateListing(req, res) {
  const id = req.listing.id;
  const fields = readListingFields(req.body);

  const { error: updateError } = await supabase.from('listings').update(fields).eq('id', id);
  if (updateError) throw updateError;

  if (req.body.keptImages !== undefined) {
    const { data: current, error } = await supabase
      .from('listing_images')
      .select('url')
      .eq('listing_id', id);
    if (error) throw error;
    const currentUrls = current.map((row) => row.url);

    // Only keep URLs that really belong to this listing
    const requested = parseJson(req.body.keptImages, 'keptImages', []);
    const keptUrls = Array.isArray(requested)
      ? requested.filter((url) => currentUrls.includes(url))
      : [];
    const newFiles = req.files || [];
    if (keptUrls.length + newFiles.length > MAX_IMAGES) {
      throw httpError(400, `A listing can have at most ${MAX_IMAGES} photos.`);
    }

    const removedPaths = currentUrls
      .filter((url) => !keptUrls.includes(url))
      .map(storagePathFromUrl)
      .filter(Boolean);
    await removeStorageFiles(removedPaths);

    const uploadedUrls = await uploadImages(id, newFiles);
    const { error: deleteError } = await supabase
      .from('listing_images')
      .delete()
      .eq('listing_id', id);
    if (deleteError) throw deleteError;
    await saveImageRows(id, [...keptUrls, ...uploadedUrls]);
  }

  res.json(await findListing(id));
}

// DELETE /api/listings/:id
export async function deleteListing(req, res) {
  const id = req.listing.id;

  const { data: files } = await supabase.storage.from(IMAGE_BUCKET).list(id);
  await removeStorageFiles((files || []).map((f) => `${id}/${f.name}`));

  // listing_images, reviews, saved_listings and inquiries are removed by
  // ON DELETE CASCADE in the database
  const { error } = await supabase.from('listings').delete().eq('id', id);
  if (error) throw error;
  res.status(204).end();
}
