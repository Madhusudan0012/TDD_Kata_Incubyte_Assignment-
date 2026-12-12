import { asRecord, requirePositiveInteger } from './common';

/** Validates the body of POST /api/events/:id/book, e.g. { "tickets": 2 }. */
export function validateBookingRequest(input: unknown): { tickets: number } {
  const body = asRecord(input);
  return { tickets: requirePositiveInteger(body.tickets, 'tickets') };
}