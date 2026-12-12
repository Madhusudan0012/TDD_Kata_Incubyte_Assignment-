import { AppError } from '../errors';
import { asRecord } from './common';

/** Validates the body of POST /api/events/:id/book, e.g. { "tickets": 2 }. */
export function validateBookingRequest(input: unknown): { tickets: number } {
  const body = asRecord(input);
  const { tickets } = body;

  // Strict on purpose: a real JSON number, whole, at least 1. "2", 1.5, null and 0 are all rejected.
  if (typeof tickets !== 'number' || !Number.isSafeInteger(tickets) || tickets < 1) {
    throw new AppError(400, 'tickets must be a whole number of at least 1');
  }
  return { tickets };
}