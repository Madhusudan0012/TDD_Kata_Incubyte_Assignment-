import request from 'supertest';
import type { Express } from 'express';
import { EventDoc, EventModel } from '../src/models/eventModel';
import { buildTestApp, useTestDb, userToken, validEvent } from './helpers';

useTestDb();

const DAY_MS = 24 * 60 * 60 * 1000;
const daysFromNow = (days: number) => new Date(Date.now() + days * DAY_MS);

/** Inserts an event straight into the database (so tests can also create past events). */
let counter = 0;
const make = (overrides: Partial<EventDoc> = {}) =>
  EventModel.create({
    ...validEvent(),
    date: daysFromNow(30),
    eventCode: `EV-${++counter}`,
    ...overrides,
  });

async function setup() {
  const { app } = buildTestApp();
  const token = await userToken(app); // listing and search are open to any logged-in user
  return { app, token };
}

const get = (app: Express, token: string, url: string) =>
  request(app).get(url).set('Authorization', `Bearer ${token}`);

const search = (app: Express, token: string, params: Record<string, string> = {}) =>
  request(app).get('/api/events/search').query(params).set('Authorization', `Bearer ${token}`);

const codes = (res: { body: any }): string[] =>
  res.body.events.map((e: { eventCode: string }) => e.eventCode);

describe('GET /api/events (upcoming events)', () => {
  it('returns 401 without a token', async () => {
    const { app } = buildTestApp();
    const res = await request(app).get('/api/events');
    expect(res.status).toBe(401);
  });

  it('returns only upcoming events, for any logged-in user', async () => {
    const { app, token } = await setup();
    await make({ eventCode: 'UP-1', date: daysFromNow(5) });
    await make({ eventCode: 'OLD-1', date: daysFromNow(-5) });

    const res = await get(app, token, '/api/events');

    expect(res.status).toBe(200);
    expect(codes(res)).toEqual(['UP-1']);
  });

  it('excludes an event that started a minute ago', async () => {
    const { app, token } = await setup();
    await make({ eventCode: 'STARTED', date: new Date(Date.now() - 60_000) });

    const res = await get(app, token, '/api/events');
    expect(codes(res)).toEqual([]);
  });

  it('sorts by date, soonest first', async () => {
    const { app, token } = await setup();
    await make({ eventCode: 'A', date: daysFromNow(30) });
    await make({ eventCode: 'B', date: daysFromNow(5) });
    await make({ eventCode: 'C', date: daysFromNow(15) });

    const res = await get(app, token, '/api/events');
    expect(codes(res)).toEqual(['B', 'C', 'A']);
  });

  it('keeps sold-out upcoming events in the list', async () => {
    const { app, token } = await setup();
    await make({ eventCode: 'SOLD', seatsAvailable: 0 });

    const res = await get(app, token, '/api/events');
    expect(codes(res)).toEqual(['SOLD']);
    expect(res.body.events[0].seatsAvailable).toBe(0);
  });

  it('returns an empty list when nothing is upcoming', async () => {
    const { app, token } = await setup();
    const res = await get(app, token, '/api/events');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ events: [] });
  });

  it('returns the full event shape', async () => {
    const { app, token } = await setup();
    await make({ eventCode: 'SHAPE', name: 'Rock Night', venue: 'City Arena', category: 'concert', price: 499 });

    const res = await get(app, token, '/api/events');
    expect(res.body.events[0]).toMatchObject({
      id: expect.any(String),
      eventCode: 'SHAPE',
      name: 'Rock Night',
      venue: 'City Arena',
      category: 'concert',
      price: 499,
      seatsAvailable: 100,
      date: expect.any(String),
    });
  });
});

describe('GET /api/events/search', () => {
  it('returns 401 without a token', async () => {
    const { app } = buildTestApp();
    const res = await request(app).get('/api/events/search');
    expect(res.status).toBe(401);
  });

  it('with no filters behaves like the upcoming list (past events excluded)', async () => {
    const { app, token } = await setup();
    await make({ eventCode: 'UP-1', date: daysFromNow(5) });
    await make({ eventCode: 'OLD-1', date: daysFromNow(-5) });

    const res = await search(app, token);
    expect(res.status).toBe(200);
    expect(codes(res)).toEqual(['UP-1']);
  });

  describe('name', () => {
    it('matches part of the name, ignoring case', async () => {
      const { app, token } = await setup();
      await make({ eventCode: 'R1', name: 'Rock Night' });
      await make({ eventCode: 'J1', name: 'Jazz Evening' });
      await make({ eventCode: 'R2', name: 'Rock Marathon' });

      const res = await search(app, token, { name: 'rOCk' });
      expect(codes(res).sort()).toEqual(['R1', 'R2']);
    });

    it('treats special characters literally, not as a regular expression', async () => {
      const { app, token } = await setup();
      await make({ eventCode: 'CPP', name: 'C++ Conf' });
      await make({ eventCode: 'DOT', name: 'Room a.b' });
      await make({ eventCode: 'X', name: 'Room axb' });

      const plus = await search(app, token, { name: 'c++' });
      expect(plus.status).toBe(200);
      expect(codes(plus)).toEqual(['CPP']);

      const dot = await search(app, token, { name: 'a.b' });
      expect(codes(dot)).toEqual(['DOT']);
    });
  });

  describe('venue', () => {
    it('matches part of the venue, ignoring case', async () => {
      const { app, token } = await setup();
      await make({ eventCode: 'CITY', venue: 'City Arena' });
      await make({ eventCode: 'HALL', venue: 'Grand Hall' });

      const res = await search(app, token, { venue: 'ARENA' });
      expect(codes(res)).toEqual(['CITY']);
    });
  });

  describe('category', () => {
    it('matches the whole category, ignoring case', async () => {
      const { app, token } = await setup();
      await make({ eventCode: 'CON', category: 'concert' });
      await make({ eventCode: 'SPO', category: 'sports' });

      const res = await search(app, token, { category: 'Concert' });
      expect(codes(res)).toEqual(['CON']);
    });

    it('does not match a partial category', async () => {
      const { app, token } = await setup();
      await make({ eventCode: 'CON', category: 'concert' });

      const res = await search(app, token, { category: 'conc' });
      expect(codes(res)).toEqual([]);
    });
  });

  describe('date range', () => {
    it('returns events between dateFrom and dateTo', async () => {
      const { app, token } = await setup();
      await make({ eventCode: 'D10', date: daysFromNow(10) });
      await make({ eventCode: 'D20', date: daysFromNow(20) });
      await make({ eventCode: 'D30', date: daysFromNow(30) });

      const res = await search(app, token, {
        dateFrom: daysFromNow(15).toISOString(),
        dateTo: daysFromNow(25).toISOString(),
      });
      expect(codes(res)).toEqual(['D20']);
    });

    it('includes events exactly on the boundaries', async () => {
      const { app, token } = await setup();
      const date = daysFromNow(12);
      await make({ eventCode: 'EDGE', date });

      const res = await search(app, token, { dateFrom: date.toISOString(), dateTo: date.toISOString() });
      expect(codes(res)).toEqual(['EDGE']);
    });

    it('supports only dateFrom or only dateTo', async () => {
      const { app, token } = await setup();
      await make({ eventCode: 'D10', date: daysFromNow(10) });
      await make({ eventCode: 'D30', date: daysFromNow(30) });

      const from = await search(app, token, { dateFrom: daysFromNow(20).toISOString() });
      expect(codes(from)).toEqual(['D30']);

      const to = await search(app, token, { dateTo: daysFromNow(20).toISOString() });
      expect(codes(to)).toEqual(['D10']);
    });

    it('treats a date-only dateTo as the end of that day', async () => {
      const { app, token } = await setup();
      const evening = daysFromNow(40);
      evening.setUTCHours(20, 0, 0, 0);
      const nextMorning = new Date(evening.getTime() + 12 * 60 * 60 * 1000);
      const day = evening.toISOString().slice(0, 10);

      await make({ eventCode: 'EVE', date: evening });
      await make({ eventCode: 'NEXT', date: nextMorning });

      const res = await search(app, token, { dateFrom: day, dateTo: day });
      expect(codes(res)).toEqual(['EVE']);
    });

    it('never returns past events, even when the range covers them', async () => {
      const { app, token } = await setup();
      await make({ eventCode: 'OLD', date: daysFromNow(-10) });
      await make({ eventCode: 'NEW', date: daysFromNow(10) });

      const pastOnly = await search(app, token, {
        dateFrom: daysFromNow(-20).toISOString(),
        dateTo: daysFromNow(-5).toISOString(),
      });
      expect(codes(pastOnly)).toEqual([]);

      const startsInPast = await search(app, token, { dateFrom: daysFromNow(-20).toISOString() });
      expect(codes(startsInPast)).toEqual(['NEW']);
    });
  });

  describe('price range', () => {
    async function seedPrices() {
      await make({ eventCode: 'FREE', price: 0 });
      await make({ eventCode: 'P100', price: 100 });
      await make({ eventCode: 'P500', price: 500 });
      await make({ eventCode: 'P1000', price: 1000 });
    }

    it('returns events between minPrice and maxPrice', async () => {
      const { app, token } = await setup();
      await seedPrices();

      const res = await search(app, token, { minPrice: '200', maxPrice: '600' });
      expect(codes(res)).toEqual(['P500']);
    });

    it('includes events exactly on the boundaries', async () => {
      const { app, token } = await setup();
      await seedPrices();

      const res = await search(app, token, { minPrice: '100', maxPrice: '500' });
      expect(codes(res).sort()).toEqual(['P100', 'P500']);
    });

    it('supports only minPrice or only maxPrice', async () => {
      const { app, token } = await setup();
      await seedPrices();

      const min = await search(app, token, { minPrice: '500' });
      expect(codes(min).sort()).toEqual(['P1000', 'P500']);

      const max = await search(app, token, { maxPrice: '100' });
      expect(codes(max).sort()).toEqual(['FREE', 'P100']);
    });

    it('treats minPrice 0 as a real filter that includes free events', async () => {
      const { app, token } = await setup();
      await seedPrices();

      const res = await search(app, token, { minPrice: '0', maxPrice: '0' });
      expect(codes(res)).toEqual(['FREE']);
    });
  });

  describe('combined filters', () => {
    it('applies every filter together (AND)', async () => {
      const { app, token } = await setup();
      await make({ eventCode: 'C1', category: 'concert', price: 300, name: 'Rock Night' });
      await make({ eventCode: 'C2', category: 'concert', price: 900, name: 'Rock Night' });
      await make({ eventCode: 'T1', category: 'theatre', price: 300, name: 'Rock Opera' });
      await make({ eventCode: 'C3', category: 'concert', price: 300, name: 'Jazz Night' });

      const res = await search(app, token, { category: 'concert', name: 'rock', maxPrice: '600' });
      expect(codes(res)).toEqual(['C1']);
    });

    it('returns 200 and an empty list when nothing matches', async () => {
      const { app, token } = await setup();
      await make({ eventCode: 'C1', name: 'Rock Night' });

      const res = await search(app, token, { name: 'opera' });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ events: [] });
    });

    it('sorts results by date, soonest first', async () => {
      const { app, token } = await setup();
      await make({ eventCode: 'LATE', category: 'concert', date: daysFromNow(40) });
      await make({ eventCode: 'SOON', category: 'concert', date: daysFromNow(3) });

      const res = await search(app, token, { category: 'concert' });
      expect(codes(res)).toEqual(['SOON', 'LATE']);
    });
  });

  describe('query handling', () => {
    it('ignores blank filters (as sent by an empty search form)', async () => {
      const { app, token } = await setup();
      await make({ eventCode: 'ONE' });
      await make({ eventCode: 'TWO' });

      const res = await search(app, token, { name: '', venue: '  ', category: '', minPrice: '', dateFrom: '' });
      expect(res.status).toBe(200);
      expect(codes(res).sort()).toEqual(['ONE', 'TWO']);
    });

    it('ignores unknown query parameters', async () => {
      const { app, token } = await setup();
      await make({ eventCode: 'ONE' });

      const res = await search(app, token, { colour: 'red' });
      expect(res.status).toBe(200);
      expect(codes(res)).toEqual(['ONE']);
    });

    it('rejects a repeated parameter with 400', async () => {
      const { app, token } = await setup();
      const res = await get(app, token, '/api/events/search?name=a&name=b');
      expect(res.status).toBe(400);
    });

    const invalidQueries: Array<[string, Record<string, string>]> = [
      ['an invalid dateFrom', { dateFrom: 'nope' }],
      ['an impossible dateTo', { dateTo: '2030-13-45' }],
      ['dateFrom after dateTo', { dateFrom: '2031-01-02', dateTo: '2031-01-01' }],
      ['a non-numeric minPrice', { minPrice: 'abc' }],
      ['a negative minPrice', { minPrice: '-5' }],
      ['a malformed maxPrice', { maxPrice: '1e2x' }],
      ['minPrice above maxPrice', { minPrice: '500', maxPrice: '100' }],
      ['an over-long name', { name: 'x'.repeat(101) }],
    ];

    it.each(invalidQueries)('rejects %s with 400', async (_label, params) => {
      const { app, token } = await setup();
      const res = await search(app, token, params);

      expect(res.status).toBe(400);
      expect(res.body.error).toEqual(expect.any(String));
    });
  });
});