import supabase from '../config/supabase.js';
import { httpError } from '../utils/httpError.js';
import { requiredString, optionalString } from '../utils/validate.js';

// GET /api/notifications
export async function getNotifications(req, res) {
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', req.user.id)
    .order('created_at', { ascending: false });
  if (error) throw error;
  res.json(data);
}

// POST /api/notifications { title, message, type }
// Users can only create notifications for themselves (e.g. "Saved Room").
// Notifications for other people (admins, tenants) are created by the
// server itself as part of the action, see services/notifications.js.
export async function createOwnNotification(req, res) {
  const { data, error } = await supabase
    .from('notifications')
    .insert({
      user_id: req.user.id,
      title: requiredString(req.body.title, 'title', 200),
      message: requiredString(req.body.message, 'message', 1000),
      type: optionalString(req.body.type, 'type', 30) || 'info',
    })
    .select()
    .single();
  if (error) throw error;
  res.status(201).json(data);
}

// PATCH /api/notifications/:id/read
export async function markRead(req, res) {
  const { data, error } = await supabase
    .from('notifications')
    .update({ read: true })
    .eq('id', req.params.id)
    .eq('user_id', req.user.id) // only your own notification
    .select('id');
  // 22P02 = not a valid id, so it can't match anything
  if (error && error.code !== '22P02') throw error;
  if (!data?.length) throw httpError(404, 'Notification not found');
  res.status(204).end();
}

// DELETE /api/notifications -> clears all of your notifications
export async function clearAll(req, res) {
  const { error } = await supabase.from('notifications').delete().eq('user_id', req.user.id);
  if (error) throw error;
  res.status(204).end();
}
