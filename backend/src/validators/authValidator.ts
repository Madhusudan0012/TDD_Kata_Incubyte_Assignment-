import { AppError } from '../errors';
import { asRecord, requireNonBlank } from './common';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseEmail(value: unknown): string {
  const email = requireNonBlank(value, 'email').trim().toLowerCase();
  if (!EMAIL_RE.test(email)) throw new AppError(400, 'email is invalid');
  return email;
}

export function validateRegistration(input: unknown) {
  const body = asRecord(input);
  const name = requireNonBlank(body.name, 'name').trim();
  const email = parseEmail(body.email);
  const password = requireNonBlank(body.password, 'password');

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
    password: requireNonBlank(body.password, 'password'),
  };
}