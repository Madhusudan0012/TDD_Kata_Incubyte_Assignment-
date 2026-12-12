import { AppError } from '../errors';

export function asRecord(input: unknown): Record<string, unknown> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new AppError(400, 'Request body must be a JSON object');
  }
  return input as Record<string, unknown>;
}

/** A non-blank string, trimmed, with a length limit. */
export function requireText(value: unknown, field: string, maxLength = 200): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new AppError(400, `${field} is required`);
  }
  const text = value.trim();
  if (text.length > maxLength) {
    throw new AppError(400, `${field} must be at most ${maxLength} characters`);
  }
  return text;
}