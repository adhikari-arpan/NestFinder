// GET /api/me: the logged-in user's profile.
// requireAuth already loaded it from the token, so there's nothing to query.
export function getMe(req, res) {
  res.json(req.user);
}
