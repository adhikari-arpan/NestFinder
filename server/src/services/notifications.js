import supabase from '../config/supabase.js';

// Notifications are a side effect: if one fails to save, the main action
// (approving a payment, posting a listing...) should still succeed.
// So these helpers log errors instead of throwing them.

export async function createNotification(userId, title, message, type = 'info') {
  const { error } = await supabase
    .from('notifications')
    .insert({ user_id: userId, title, message, type });
  if (error) console.error('Failed to create notification:', error.message);
}

// Sends the same notification to every admin, e.g. "new KYC to review"
export async function notifyAdmins(title, message, type = 'info') {
  const { data: admins, error } = await supabase
    .from('profiles')
    .select('id')
    .eq('role', 'admin');
  if (error) return console.error('Failed to load admins:', error.message);
  if (!admins.length) return;

  const { error: insertError } = await supabase
    .from('notifications')
    .insert(admins.map((admin) => ({ user_id: admin.id, title, message, type })));
  if (insertError) console.error('Failed to notify admins:', insertError.message);
}
