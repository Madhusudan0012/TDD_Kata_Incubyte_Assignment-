import express from 'express';
import request from 'supertest';
import { Types } from 'mongoose';
import { BookingModel } from '../src/models/bookingModel';
import { errorHandler } from '../src/middleware/errorHandler';
import {
  auth,
  bookTickets,
  cancelBooking,
  makeEvent,
  registerAndLogin,
  seatsOf,
} from './bookingHelpers';
import { adminToken, buildTestApp, useTestDb, userToken } from './helpers';

useTestDb();

async function setup() {
  const { app } = buildTestApp();
  const token = await userToken(app);
  return { app, token };
}

/**
 * The core invariant of the booking system: seats left + tickets held by confirmed bookings
 * always equals the seats the event ever had. If this holds after a race, nothing was
 * oversold and nothing was lost.
 */
async function expectSeatsConsistent(eventId: string, totalSeatsEverOffered: number) {
  const confirmed = await BookingModel.aggregate([
    { $match: { event: new Types.ObjectId(eventId), status: 'confirmed' } },
    { $group: { _id: null, tickets: { $sum: '$tickets' } } },
  ]);
  const sold: number = confirmed[0]?.tickets ?? 0;
  const seats = await seatsOf(eventId);

  expect(seats).toBeGreaterThanOrEqual(0);
  expect(seats + sold).toBe(totalSeatsEverOffered);
}

describe('last-seat race conditions', () => {
  it('30 simultaneous single-ticket requests for 10 seats give exactly 10 bookings', async () => {
    const { app, token } = await setup();
    const event = await makeEvent({ seatsAvailable: 10 });

    const results = await Promise.all(
      Array.from({ length: 30 }, () => bookTickets(app, token, event.id, 1)),
    );
    const statuses = results.map((r) => r.status);

    expect(statuses.filter((s) => s === 201)).toHaveLength(10);
    expect(statuses.filter((s) => s === 400)).toHaveLength(20);
    expect(await seatsOf(event.id)).toBe(0);
    expect(await BookingModel.countDocuments()).toBe(10);
  });

  it('never oversells when requests ask for different amounts at once', async () => {
    const { app, token } = await setup();
    const event = await makeEvent({ seatsAvailable: 10 });

    const results = await Promise.all(
      Array.from({ length: 6 }, () => bookTickets(app, token, event.id, 4)),
    );
    const successes = results.filter((r) => r.status === 201);

    expect(successes).toHaveLength(2); // 4 + 4 = 8 of 10; a third would need 12
    expect(await seatsOf(event.id)).toBe(2);
    await expectSeatsConsistent(event.id, 10);
  });

  it('keeps the seat count exact through a random mix of bookings, then returns every seat on cancel', async () => {
    const { app, token } = await setup();
    const initial = 20;
    const event = await makeEvent({ seatsAvailable: initial });

    const sizes = Array.from({ length: 15 }, () => 1 + Math.floor(Math.random() * 3));
    const results = await Promise.all(sizes.map((n) => bookTickets(app, token, event.id, n)));

    expect(results.every((r) => r.status === 201 || r.status === 400)).toBe(true);
    await expectSeatsConsistent(event.id, initial);

    const booked = results.filter((r) => r.status === 201);
    await Promise.all(booked.map((r) => cancelBooking(app, token, r.body.booking.id)));

    expect(await seatsOf(event.id)).toBe(initial);
    await expectSeatsConsistent(event.id, initial);
  });

  it('stays consistent when a cancellation and a new booking race for the same seats', async () => {
    const { app, token } = await setup();
    const other = await registerAndLogin(app, 'Ravi Kumar', 'ravi@example.com');
    const event = await makeEvent({ seatsAvailable: 5 });
    const first = await bookTickets(app, token, event.id, 5); // sold out now

    const [cancelled, rival] = await Promise.all([
      cancelBooking(app, token, first.body.booking.id),
      bookTickets(app, other, event.id, 5),
    ]);

    expect(cancelled.status).toBe(200);
    expect([201, 400]).toContain(rival.status); // depends on who got there first
    await expectSeatsConsistent(event.id, 5);
  });

  it('stays consistent when an admin adds seats while someone books', async () => {
    const { app, token } = await setup();
    const admin = await adminToken(app);
    const event = await makeEvent({ seatsAvailable: 0 });

    const [added, booked] = await Promise.all([
      request(app).post(`/api/events/${event.id}/add-seats`).set(auth(admin)).send({ seats: 5 }),
      bookTickets(app, token, event.id, 5),
    ]);

    expect(added.status).toBe(200);
    expect([201, 400]).toContain(booked.status);
    await expectSeatsConsistent(event.id, 5);
  });
});

describe('401 vs 403 on every protected endpoint', () => {
  const id = new Types.ObjectId().toString();

  const endpoints: Array<{ method: 'get' | 'post' | 'put' | 'delete'; path: string; admin: boolean }> = [
    { method: 'get', path: '/api/events', admin: false },
    { method: 'get', path: '/api/events/search', admin: false },
    { method: 'post', path: `/api/events/${id}/book`, admin: false },
    { method: 'get', path: '/api/bookings/me', admin: false },
    { method: 'post', path: `/api/bookings/${id}/cancel`, admin: false },
    { method: 'post', path: '/api/events', admin: true },
    { method: 'put', path: `/api/events/${id}`, admin: true },
    { method: 'delete', path: `/api/events/${id}`, admin: true },
    { method: 'post', path: `/api/events/${id}/add-seats`, admin: true },
  ];

  it.each(endpoints)('$method $path returns 401 without a token', async ({ method, path }) => {
    const { app } = buildTestApp();
    const res = await request(app)[method](path);
    expect(res.status).toBe(401);
  });

  it.each(endpoints)('$method $path returns 401 for a garbage token', async ({ method, path }) => {
    const { app } = buildTestApp();
    const res = await request(app)[method](path).set('Authorization', 'Bearer not.a.jwt');
    expect(res.status).toBe(401);
  });

  it.each(endpoints.filter((e) => e.admin))(
    '$method $path returns 403 for a normal user',
    async ({ method, path }) => {
      const { app } = buildTestApp();
      const token = await userToken(app);
      const res = await request(app)[method](path).set(auth(token)).send({});
      expect(res.status).toBe(403);
    },
  );
});

describe('request handling edge cases', () => {
  it('returns 400 for malformed JSON on a protected route and changes nothing', async () => {
    const { app, token } = await setup();
    const event = await makeEvent({ seatsAvailable: 10 });
    const res = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set(auth(token))
      .set('Content-Type', 'application/json')
      .send('{"tickets": ');

    expect(res.status).toBe(400);
    expect(await seatsOf(event.id)).toBe(10);
  });

  it('returns 413 for an oversized request body', async () => {
    const { app, token } = await setup();
    const res = await request(app)
      .post(`/api/events/${new Types.ObjectId()}/book`)
      .set(auth(token))
      .send({ tickets: 1, padding: 'x'.repeat(200_000) });

    expect(res.status).toBe(413);
    expect(res.body.error).toEqual(expect.any(String));
  });

  it('returns a JSON 404 for an unknown route', async () => {
    const { app } = buildTestApp();
    const res = await request(app).get('/api/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Route not found' });
  });

  it('hides the details of unexpected errors behind a generic 500', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const app = express();
    app.get('/boom', () => {
      throw new Error('secret connection string');
    });
    app.use(errorHandler);

    const res = await request(app).get('/boom');

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'Internal server error' });
    expect(JSON.stringify(res.body)).not.toMatch(/secret/);
    spy.mockRestore();
  });
});