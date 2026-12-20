// Turns a raw database row into the listing shape the React app expects.
// Moved here from client/src/api/listingsapi.js so the API returns
// ready-to-use objects and every client gets the same shape.
export function mapListingRow(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    price: row.price,
    type: row.type,
    sharing: row.sharing,
    location: row.location,
    city: row.city,
    latitude: row.latitude,
    longitude: row.longitude,
    images: (row.listing_images || [])
      .slice()
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .map((img) => img.url)
      .filter(Boolean),
    amenities: row.amenities || [],
    landlord: row.profiles
      ? {
          name: row.profiles.name,
          phone: row.profiles.phone,
          email: row.profiles.email,
          verified: row.profiles.is_verified,
        }
      : null,
    rating: row.rating ?? 0,
    reviews: (row.reviews || []).map((r) => ({
      author: r.profiles?.name || 'Anonymous',
      rating: r.rating,
      comment: r.comment,
    })),
    status: row.status,
    featured: row.featured,
    views: row.views,
    createdAt: row.created_at,
    verifiedAt: row.verified_at,
  };
}
