// 404: no route matched the request
export function notFound(req, res) {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
}

// Any error thrown in a route ends up here.
// Express recognises an error handler because it takes 4 arguments.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  // Upload errors from multer (file too large, too many files, ...)
  if (err.name === 'MulterError') {
    const message =
      err.code === 'LIMIT_FILE_SIZE' ? 'File is too large (max 5MB).' : err.message;
    return res.status(400).json({ error: message });
  }

  // Only show the message when the error was created on purpose with
  // httpError() (or by Express itself, e.g. invalid JSON). Anything else,
  // such as a database error, may reveal internals, so it becomes a 500.
  if (err.expose && err.status) {
    if (err.status >= 500) console.error(err.message);
    const body = { error: err.message };
    if (err.code) body.code = err.code;
    return res.status(err.status).json(body);
  }

  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
}
