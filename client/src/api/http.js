// Small wrapper around fetch for calls to our Express API.
// - Attaches the logged-in user's Supabase access token, so the server
//   knows who is calling (see server/src/middleware/auth.js).
// - fetch() does not throw on 404/500, so this checks res.ok once for every
//   call and throws an Error with the server's message, like supabase-js did.
// Paths are relative (/api/...): the Vite proxy forwards them in development
// and the vercel.json rewrite forwards them in production.
import supabase from '../../db/supabaseClient';

async function authHeader() {
  // getSession() also refreshes the token first if it has expired
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request(method, path, body) {
  const headers = await authHeader();
  const options = { method, headers };

  if (body instanceof FormData) {
    // Files: the browser sets the multipart Content-Type (with its boundary) itself
    options.body = body;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  const res = await fetch(path, options);
  if (res.status === 204) return null; // success with no content

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(data.error || `Request failed (${res.status})`);
    error.status = res.status;
    error.code = data.code; // e.g. 'ACCOUNT_SUSPENDED'
    throw error;
  }
  return data;
}

export const apiGet = (path) => request('GET', path);
export const apiPost = (path, body) => request('POST', path, body);
export const apiPut = (path, body) => request('PUT', path, body);
export const apiPatch = (path, body) => request('PATCH', path, body);
export const apiDelete = (path) => request('DELETE', path);
