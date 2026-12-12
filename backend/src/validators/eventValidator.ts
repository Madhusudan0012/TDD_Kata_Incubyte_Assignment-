import { AppError } from '../errors';
import { EventPatch, EventSearchFilter, NewEvent } from '../types';
import { asRecord, requireText } from './common';

const DAY_MS = 24 * 60 * 60 * 1000;

// Accepts ISO dates like 2030-05-01 or 2030-05-01T18:30:00Z. Rejects loose formats such as "1".
const ISO_DATE_START = /^\d{4}-\d{2}-\d{2}([T ].*)?$/;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const NUMBER_TEXT = /^\d+(\.\d+)?$/;

const parseEventCode = (value: unknown) => requireText(value, 'eventCode', 50).toUpperCase();
const parseName = (value: unknown) => requireText(value, 'name');
const parseVenue = (value: unknown) => requireText(value, 'venue');
const parseCategory = (value: unknown) => requireText(value, 'category', 50).toLowerCase();

function parseDate(value: unknown, field = 'date'): Date {
  const invalid = new AppError(
    400,
    `${field} must be a valid ISO date or date-time, e.g. 2030-05-01 or 2030-05-01T18:30:00Z`,
  );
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

// ---------- search query (GET /api/events/search) ----------

/** A query value as trimmed text, or undefined when absent or blank (as an empty search form sends). */
function optionalText(value: unknown, field: string, maxLength = 100): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') throw new AppError(400, `${field} must be a single value`);
  const text = value.trim();
  if (text === '') return undefined;
  if (text.length > maxLength) throw new AppError(400, `${field} must be at most ${maxLength} characters`);
  return text;
}

/** A date-only dateTo (e.g. 2030-05-01) means the end of that day, so the whole day is included. */
function optionalDate(value: unknown, field: string, endOfDayWhenDateOnly = false): Date | undefined {
  const text = optionalText(value, field, 40);
  if (text === undefined) return undefined;
  const date = parseDate(text, field);
  return endOfDayWhenDateOnly && DATE_ONLY.test(text) ? new Date(date.getTime() + DAY_MS - 1) : date;
}

function optionalPrice(value: unknown, field: string): number | undefined {
  const text = optionalText(value, field, 30);
  if (text === undefined) return undefined;
  if (!NUMBER_TEXT.test(text)) {
    throw new AppError(400, `${field} must be a number greater than or equal to 0`);
  }
  return Number(text);
}

/** Validates and normalises the query string of GET /api/events/search. Unknown parameters are ignored. */
export function validateSearchQuery(input: unknown): EventSearchFilter {
  const query = asRecord(input);
  const filter: EventSearchFilter = {};

  const name = optionalText(query.name, 'name');
  if (name !== undefined) filter.name = name;

  const venue = optionalText(query.venue, 'venue');
  if (venue !== undefined) filter.venue = venue;

  const category = optionalText(query.category, 'category', 50);
  if (category !== undefined) filter.category = category.toLowerCase();

  const dateFrom = optionalDate(query.dateFrom, 'dateFrom');
  if (dateFrom !== undefined) filter.dateFrom = dateFrom;

  const dateTo = optionalDate(query.dateTo, 'dateTo', true);
  if (dateTo !== undefined) filter.dateTo = dateTo;

  const minPrice = optionalPrice(query.minPrice, 'minPrice');
  if (minPrice !== undefined) filter.minPrice = minPrice;

  const maxPrice = optionalPrice(query.maxPrice, 'maxPrice');
  if (maxPrice !== undefined) filter.maxPrice = maxPrice;

  if (filter.dateFrom && filter.dateTo && filter.dateFrom.getTime() > filter.dateTo.getTime()) {
    throw new AppError(400, 'dateFrom must not be after dateTo');
  }
  if (filter.minPrice !== undefined && filter.maxPrice !== undefined && filter.minPrice > filter.maxPrice) {
    throw new AppError(400, 'minPrice must not be greater than maxPrice');
  }
  return filter;
}