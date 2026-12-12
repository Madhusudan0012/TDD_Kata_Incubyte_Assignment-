import { AppError } from '../errors';
import { asRecord } from './common';

/** Validates the body of POST /api/events/:id/add-seats, e.g. { "seats": 50 }. */
export function validateAddSeatsRequest(input: unknown): { seats: number } {
  const body = asRecord(input);
  const { seats } = body;

  // Strict on purpose: a real JSON number, whole, at least 1.
  if (typeof seats !== 'number' || !Number.isSafeInteger(seats) || seats < 1) {
    throw new AppError(400, 'seats must be a whole number of at least 1');
  }
  return { seats };
}