import request from 'supertest';
import { Types } from 'mongoose';
import type { Express } from 'express';
import { auth, bookTickets, makeEvent, seatsOf } from './bookingHelpers';
import { adminToken, buildTestApp, useTestDb, userToken } from './helpers';

useTestDb();

const addSeats = (app: Express, token: string, eventId: string, body: Record<string, unknown>) =>
  request(app).post(`/api/events/${eventId}/add-seats`).set(auth(token)).send(body);

describe('POST /api/events/:id/add-seats', () => {
  it('returns 401 without a token', async () => {
    const { app } = buildTestApp();
    const res = await request(app).post(`/api/events/${new Types.ObjectId()}/add-seats`).send({ seats: 5 });
    expect(res.status).toBe(401);
  });

  it('returns 403 for a normal user and changes nothing', async () => {
    const { app } = buildTestApp();
    const user = await userToken(app);
    const event = await makeEvent({ seatsAvailable: 100 });
    const res = await addSeats(app, user, event.id, { seats: 50 });

    expect(res.status).toBe(403);
    expect(await seatsOf(event.id)).toBe(100);
  });

  it('lets an admin add seats and returns the updated event', async () => {
    const { app } = buildTestApp();
    const admin = await adminToken(app);
    const event = await makeEvent({ seatsAvailable: 100 });
    const res = await addSeats(app, admin, event.id, { seats: 50 });

    expect(res.status).toBe(200);
    expect(res.body.event).toMatchObject({ id: event.id, seatsAvailable: 150 });
    expect(await seatsOf(event.id)).toBe(150);
  });

  it('makes a sold-out event bookable again', async () => {
    const { app } = buildTestApp();
    const admin = await adminToken(app);
    const user = await userToken(app);
    const event = await makeEvent({ seatsAvailable: 0 });

    expect((await bookTickets(app, user, event.id, 1)).status).toBe(400);

    await addSeats(app, admin, event.id, { seats: 5 });
    const res = await bookTickets(app, user, event.id, 5);

    expect(res.status).toBe(201);
    expect(await seatsOf(event.id)).toBe(0);
  });

  it('adds up correctly when several requests arrive at once', async () => {
    const { app } = buildTestApp();
    const admin = await adminToken(app);
    const event = await makeEvent({ seatsAvailable: 100 });

    const results = await Promise.all(
      Array.from({ length: 5 }, () => addSeats(app, admin, event.id, { seats: 10 })),
    );

    expect(results.every((r) => r.status === 200)).toBe(true);
    expect(await seatsOf(event.id)).toBe(150);
  });

  const invalidBodies: Array<[string, Record<string, unknown>]> = [
    ['zero seats', { seats: 0 }],
    ['negative seats', { seats: -5 }],
    ['fractional seats', { seats: 1.5 }],
    ['text instead of a number', { seats: 'abc' }],
    ['a number sent as text', { seats: '10' }],
    ['null seats', { seats: null }],
    ['missing seats', {}],
    ['boolean seats', { seats: true }],
    ['an unsafe huge number', { seats: 1e21 }],
  ];

  it.each(invalidBodies)('rejects %s with 400 and changes nothing', async (_label, body) => {
    const { app } = buildTestApp();
    const admin = await adminToken(app);
    const event = await makeEvent({ seatsAvailable: 100 });
    const res = await addSeats(app, admin, event.id, body);

    expect(res.status).toBe(400);
    expect(res.body.error).toEqual(expect.any(String));
    expect(await seatsOf(event.id)).toBe(100);
  });

  it('rejects a request with no body at all', async () => {
    const { app } = buildTestApp();
    const admin = await adminToken(app);
    const event = await makeEvent({ seatsAvailable: 100 });
    const res = await request(app).post(`/api/events/${event.id}/add-seats`).set(auth(admin));

    expect(res.status).toBe(400);
    expect(await seatsOf(event.id)).toBe(100);
  });

  it('returns 404 for an unknown event id', async () => {
    const { app } = buildTestApp();
    const admin = await adminToken(app);
    const res = await addSeats(app, admin, new Types.ObjectId().toString(), { seats: 5 });
    expect(res.status).toBe(404);
  });

  it('returns 404 for a malformed event id', async () => {
    const { app } = buildTestApp();
    const admin = await adminToken(app);
    const res = await addSeats(app, admin, 'not-an-id', { seats: 5 });
    expect(res.status).toBe(404);
  });
});