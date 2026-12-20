// Creates an error that errorHandler is allowed to show to the user.
// Usage: throw httpError(404, 'Listing not found');
// `code` is an optional machine-readable tag the client can check,
// e.g. 'ACCOUNT_SUSPENDED'.
export function httpError(status, message, code) {
  const error = new Error(message);
  error.status = status;
  error.expose = true;
  if (code) error.code = code;
  return error;
}
