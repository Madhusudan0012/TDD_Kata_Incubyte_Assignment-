import { AppError } from '../errors';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function asRecord(input: unknown): Record<string, unknown> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new AppError(400, 'Request body must be a JSON object');
  }
  return input as Record<string, unknown>;
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new AppError(400, `${field} is required`);
  }
  return value;
}

function parseEmail(value: unknown): string {
  const email = requireString(value, 'email').trim().toLowerCase();
  if (!EMAIL_RE.test(email)) throw new AppError(400, 'email is invalid');
  return email;
}

export function validateRegistration(input: unknown) {
  const body = asRecord(input);
  const name = requireString(body.name, 'name').trim();
  const email = parseEmail(body.email);
  const password = requireString(body.password, 'password');

  // bcrypt only uses the first 72 bytes, so cap the length.
  if (password.length < 8 || password.length > 72) {
    throw new AppError(400, 'password must be between 8 and 72 characters');
  }
  return { name, email, password };
}

export function validateLogin(input: unknown) {
  const body = asRecord(input);
  return {
    email: parseEmail(body.email),
    password: requireString(body.password, 'password'),
  };
}