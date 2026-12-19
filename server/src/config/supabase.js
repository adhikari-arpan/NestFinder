import { createClient } from '@supabase/supabase-js';

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;

// Fail fast: crash at startup with a clear message,
// instead of failing on the first request with a confusing one.
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in server/.env');
}

// The service-role key bypasses Row Level Security, so every route that
// uses this client must check permissions itself. Never expose this key.
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    persistSession: false, // a server has no browser storage to save a session in
    autoRefreshToken: false, // no logged-in session here to refresh
  },
});

export default supabase;
