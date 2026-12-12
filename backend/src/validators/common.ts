import { AppError } from '../errors';

export function asRecord(input: unknown): Record<string, unknown> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new AppError(400, 'Request body must be a JSON object');
  }
  return input as Record<string, unknown>;
}

/** A string that is not blank. Returned exactly as sent (so passwords are never trimmed). */
export function requireNonBlank(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new AppError(400, `${field} is required`);
  }
  return value;
}

/** A non-blank string, trimmed, with a length limit. */
export function requireText(value: unknown, field: string, maxLength = 200): string {
  const text = requireNonBlank(value, field).trim();
  if (text.length > maxLength) {
    throw new AppError(400, `${field} must be at most ${maxLength} characters`);
  }
  return text;
}

/**
 * A real JSON number that is a whole number of at least 1.
 * Strict on purpose: "2", 1.5, 0, -1, null and absurdly large values are all rejected.
 */
export function requirePositiveInteger(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) {
    throw new AppError(400, `${field} must be a whole number of at least 1`);
  }
  return value;
}