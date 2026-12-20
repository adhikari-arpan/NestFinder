import supabase from '../config/supabase.js';
import { httpError } from '../utils/httpError.js';

// Reads "Authorization: Bearer <token>" and asks Supabase Auth who it belongs to.
// Returns null when no token was sent; throws 401 when the token is invalid.
async function loadUser(req) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) return null;

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) {
    throw httpError(401, 'Your session has expired. Please sign in again.');
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', data.user.id)
    .maybeSingle();
  if (profileError) throw profileError;

  if (profile?.is_suspended) {
    throw httpError(
      403,
      'Your account has been suspended. Contact support for help.',
      'ACCOUNT_SUSPENDED',
    );
  }

  // id and email always come from the verified token, never from the request body
  return { ...profile, id: data.user.id, email: data.user.email };
}

// The route needs a logged-in user: sets req.user or responds 401.
export async function requireAuth(req, res, next) {
  const user = await loadUser(req);
  if (!user) throw httpError(401, 'Please sign in to continue.');
  req.user = user;
  next();
}

// The route works for guests too: sets req.user when a valid token was
// sent, otherwise leaves it undefined.
export async function optionalAuth(req, res, next) {
  req.user = (await loadUser(req)) || undefined;
  next();
}

// Use after requireAuth: requireRole('admin') or requireRole('landlord', 'admin')
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user?.role)) {
      throw httpError(403, 'You do not have permission to do this.');
    }
    next();
  };
}
