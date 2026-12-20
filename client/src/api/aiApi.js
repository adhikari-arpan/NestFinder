// AI room recommendations. The Express server forwards this request to the
// Flask AI microservice (server/src/routes/ai.js), so the browser doesn't
// need to know the AI service's address.
import { apiPost } from './http';

/**
 * @param {object} preferences - same shape as tenantPreferences in AppContext,
 *   plus an optional savedListingIds array for personalized re-ranking:
 *   { budget, preferredCity, sharing, roomType, essentialAmenities, poiLocation, radius, savedListingIds }
 * @returns {Promise<Array<{id, matchScore, semanticScore}>>}
 */
export async function fetchAIRecommendations(preferences) {
    const data = await apiPost('/api/recommend', preferences);
    return data.recommendations;
}
