import { HttpError } from '../httpError.js';

export class ValidationError extends HttpError {
  constructor(message) {
    super(400, message);
  }
}

function optionalString(payload, field, maxLength) {
  const value = payload[field];

  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value !== 'string') {
    throw new ValidationError(`${field} must be a string`);
  }

  const normalized = value.trim();
  if (normalized.length > maxLength) {
    throw new ValidationError(`${field} must be ${maxLength} characters or fewer`);
  }

  return normalized || null;
}

export function validateContactPayload(payload) {
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ValidationError('Request body must be an object');
  }

  const allowedFields = new Set(['name', 'email', 'phone', 'notes']);
  if (Object.keys(payload).some((field) => !allowedFields.has(field))) {
    throw new ValidationError('Request body contains unsupported fields');
  }

  if (typeof payload.name !== 'string' || !payload.name.trim()) {
    throw new ValidationError('Name is required');
  }

  const name = payload.name.trim();
  if (name.length > 255) {
    throw new ValidationError('Name must be 255 characters or fewer');
  }

  const email = optionalString(payload, 'email', 254);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ValidationError('Email must be a valid email address');
  }

  return {
    name,
    email,
    phone: optionalString(payload, 'phone', 50),
    notes: optionalString(payload, 'notes', 10000),
  };
}