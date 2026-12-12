import { asRecord, requirePositiveInteger } from './common';

/** Validates the body of POST /api/events/:id/add-seats, e.g. { "seats": 50 }. */
export function validateAddSeatsRequest(input: unknown): { seats: number } {
  const body = asRecord(input);
  return { seats: requirePositiveInteger(body.seats, 'seats') };
}