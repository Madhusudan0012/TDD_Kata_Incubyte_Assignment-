import { AppError } from '../errors';
import { EventPatch, NewEvent } from '../types';
import { asRecord, requireText } from './common';

// Accepts ISO dates like 2030-05-01 or 2030-05-01T18:30:00Z. Rejects loose formats such as "1".
const ISO_DATE_START = /^\d{4}-\d{2}-\d{2}([T ].*)?$/;

const parseEventCode = (value: unknown) => requireText(value, 'eventCode', 50).toUpperCase();
const parseName = (value: unknown) => requireText(value, 'name');
const parseVenue = (value: unknown) => requireText(value, 'venue');
const parseCategory = (value: unknown) => requireText(value, 'category', 50).toLowerCase();

function parseDate(value: unknown): Date {
  const invalid = new AppError(400, 'date must be a valid ISO date-time, e.g. 2030-05-01T18:30:00Z');
  if (typeof value !== 'string' || !ISO_DATE_START.test(value.trim())) throw invalid;
  const date = new Date(value.trim());
  if (Number.isNaN(date.getTime())) throw invalid;
  return date;
}

function parsePrice(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new AppError(400, 'price must be a number greater than or equal to 0');
  }
  return value;
}

function parseSeats(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new AppError(400, 'seatsAvailable must be a whole number greater than or equal to 0');
  }
  return value;
}

/** Validates and normalises the body of POST /api/events. */
export function validateNewEvent(input: unknown): NewEvent {
  const body = asRecord(input);
  return {
    eventCode: parseEventCode(body.eventCode),
    name: parseName(body.name),
    venue: parseVenue(body.venue),
    category: parseCategory(body.category),
    date: parseDate(body.date),
    price: parsePrice(body.price),
    seatsAvailable: parseSeats(body.seatsAvailable),
  };
}

/**
 * Validates the body of PUT /api/events/:id. Any subset of the editable fields is allowed.
 * Unknown fields (including seatsAvailable) are ignored.
 */
export function validateEventUpdate(input: unknown): EventPatch {
  const body = asRecord(input);
  const patch: EventPatch = {};

  if (body.eventCode !== undefined) patch.eventCode = parseEventCode(body.eventCode);
  if (body.name !== undefined) patch.name = parseName(body.name);
  if (body.venue !== undefined) patch.venue = parseVenue(body.venue);
  if (body.category !== undefined) patch.category = parseCategory(body.category);
  if (body.date !== undefined) patch.date = parseDate(body.date);
  if (body.price !== undefined) patch.price = parsePrice(body.price);

  if (Object.keys(patch).length === 0) {
    throw new AppError(400, 'Provide at least one field to update: eventCode, name, venue, category, date, price');
  }
  return patch;
}