import { Router } from 'express';
import { httpError } from '../utils/httpError.js';

// Mounted at /api/recommend. Forwards the request to the Python AI service,
// so the browser only ever talks to this server and doesn't need to know
// where (or whether) the AI service runs.
const router = Router();

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:5001';
const TIMEOUT_MS = 30_000; // the model can be slow on its first request

router.post('/', async (req, res) => {
  let response;
  try {
    response = await fetch(`${AI_SERVICE_URL}/recommend`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req.body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    console.error('AI service unreachable:', err.message);
    // 502 Bad Gateway: we're up, but the service behind us isn't
    throw httpError(502, 'The recommendation service is not available right now.');
  }

  if (!response.ok) {
    console.error('AI service returned', response.status);
    throw httpError(502, `The recommendation service returned an error (${response.status}).`);
  }

  res.json(await response.json());
});

export default router;
