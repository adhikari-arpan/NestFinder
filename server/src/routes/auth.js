import { Router } from 'express';
import supabase from '../config/supabase.js';
import { httpError } from '../utils/httpError.js';

// Public helpers for the signup and login screens. Mounted at /api/auth.
// Signing up and logging in themselves still happen in the browser with
// Supabase Auth; the server only verifies the resulting tokens.
const router = Router();

// GET /api/auth/phone-exists?phone=+9779800000000
// Lets signup show a clear "phone already registered" message.
router.get('/phone-exists', async (req, res) => {
  const phone = String(req.query.phone || '').trim();
  if (!phone) throw httpError(400, 'phone is required');

  const { data, error } = await supabase
    .from('profiles')
    .select('id')
    .eq('phone', phone)
    .limit(1);
  if (error) throw error;

  res.json({ exists: data.length > 0 });
});

export default router;
