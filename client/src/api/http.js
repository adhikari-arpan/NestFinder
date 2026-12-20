// Small wrapper around fetch for calls to our Express API.
// fetch() does not throw on 404/500, so this checks res.ok once for every
// call and throws an Error with the server's message, like supabase-js did.
// Paths are relative (/api/...): the Vite proxy forwards them in development
// and the vercel.json rewrite will forward them in production.
export async function apiGet(path) {
  const res = await fetch(path);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(body.error || `Request failed (${res.status})`);
    error.status = res.status;
    throw error;
  }
  return body;
}
