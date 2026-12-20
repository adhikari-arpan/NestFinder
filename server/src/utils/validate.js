import { httpError } from './httpError.js';

// Small input checks. Each returns the cleaned value or throws a 400,
// so a controller can write: const title = requiredString(req.body.title, 'title');

export function requiredString(value, field, maxLength = 500) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) throw httpError(400, `${field} is required`);
  if (text.length > maxLength) throw httpError(400, `${field} is too long (max ${maxLength})`);
  return text;
}

export function optionalString(value, field, maxLength = 500) {
  if (value === undefined || value === null || value === '') return null;
  return requiredString(String(value), field, maxLength);
}

export function requiredNumber(value, field, { min = -Infinity, max = Infinity } = {}) {
  const number = Number(value);
  if (value === '' || value === null || value === undefined || !Number.isFinite(number)) {
    throw httpError(400, `${field} must be a number`);
  }
  if (number < min || number > max) {
    throw httpError(400, `${field} must be between ${min} and ${max}`);
  }
  return number;
}

export function oneOf(value, field, allowed) {
  if (!allowed.includes(value)) {
    throw httpError(400, `${field} must be one of: ${allowed.join(', ')}`);
  }
  return value;
}

// Multipart form fields arrive as text, so arrays/objects are sent as JSON
export function parseJson(value, field, fallback) {
  if (value === undefined || value === '') return fallback;
  if (typeof value !== 'string') return value; // already parsed (JSON body)
  try {
    return JSON.parse(value);
  } catch {
    throw httpError(400, `${field} must be valid JSON`);
  }
}
