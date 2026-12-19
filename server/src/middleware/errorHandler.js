// 404: no route matched the request
export function notFound(req, res) {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
}

// Any error thrown in a route ends up here.
// Express recognises an error handler because it takes 4 arguments.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  console.error(err);
  const status = err.status || 500;
  res.status(status).json({
    // Hide internal details (table names, SQL) for unexpected errors
    error: status === 500 ? 'Something went wrong on the server.' : err.message,
  });
}
