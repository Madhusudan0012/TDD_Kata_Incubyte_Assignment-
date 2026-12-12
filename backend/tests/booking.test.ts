import request from 'supertest';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import type { Express } from 'express';
import { BookingModel } from '../src/models/bookingModel';
import { EventDoc, EventModel } from '../src/models/eventModel';
import { BookingRepository } from '../src/repositories/bookingRepository';
import { EventRepository } from '../src/repositories/eventRepository';
import { BookingService } from '../src/services/bookingService';
import { adminToken, buildTestApp, useTestDb, userToken, validEvent } from './helpers';

useTestDb();

const DAY_MS = 24 * 60 * 60 * 1000;
const daysFromNow = (days: number) => new Date(Date.now() + days * DAY_MS);

/** Inserts an event straight into the database (so tests can also create past events). */
let counter = 0;
const make = (overrides: Partial<EventDoc> = {}) =>
  EventModel.create({
    ...validEvent(),
    date: daysFromNow(30),
    eventCode: `BK-${++counter}`,
    ...overrides,
  });

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

const book = (app: Express, token: string, eventId: string, body: Record<string, unknown> = { tickets: 1 }) =>
  request(app).post(`/api/events/${eventId}/book`).set(auth(token)).send(body);

const seatsOf = async (eventId: string) => (await EventModel.findById(eventId))!.seatsAvailable;
const userIdOf = (token: string) => (jwt.decode(token) as jwt.JwtPayload).sub as string;

async function setup() {
  const { app } = buildTestApp();
  const token = await userToken(app);
  return { app, token };
}

async function registerAndLogin(app: Express, name: string, email: string) {
  await request(app).post('/api/auth/register').send({ name, email, password: 'Password@123' });
  const res = await request(app).post('/api/auth/login').send({ email, password: 'Password@123' });
  return res.body.token as string;
}

describe('POST /api/events/:id/book', () => {
  it('returns 401 without a token', async () => {
    const { app } = buildTestApp();
    const res = await request(app).post(`/api/events/${new Types.ObjectId()}/book`).send({ tickets: 1 });
    expect(res.status).toBe(401);
  });

  describe('successful booking', () => {
    it('books tickets and returns the booking record', async () => {
      const { app, token } = await setup();
      const event = await make({ price: 499, seatsAvailable: 100 });

      const res = await book(app, token, event.id, { tickets: 2 });

      expect(res.status).toBe(201);
      expect(res.body.booking).toMatchObject({
        id: expect.any(String),
        eventId: event.id,
        userId: userIdOf(token),
        tickets: 2,
        pricePerTicket: 499,
        totalPrice: 998,
        status: 'confirmed',
      });
      const bookedAt = new Date(res.body.booking.bookedAt).getTime();
      expect(Math.abs(Date.now() - bookedAt)).toBeLessThan(10_000);
    });

    it('stores the booking with the user, event, ticket count, total price, time and status', async () => {
      const { app, token } = await setup();
      const event = await make({ price: 499 });
      await book(app, token, event.id, { tickets: 3 });

      const stored = await BookingModel.findOne();
      expect(stored).not.toBeNull();
      expect(stored!.user.toString()).toBe(userIdOf(token));
      expect(stored!.event.toString()).toBe(event.id);
      expect(stored!.tickets).toBe(3);
      expect(stored!.totalPrice).toBe(1497);
      expect(stored!.status).toBe('confirmed');
      expect(stored!.bookedAt).toBeInstanceOf(Date);
    });

    it('decreases the seats available by the number of tickets', async () => {
      const { app, token } = await setup();
      const event = await make({ seatsAvailable: 100 });
      await book(app, token, event.id, { tickets: 2 });

      expect(await seatsOf(event.id)).toBe(98);
    });

    it('adds up across several bookings', async () => {
      const { app, token } = await setup();
      const event = await make({ seatsAvailable: 100 });
      await book(app, token, event.id, { tickets: 2 });
      const res = await book(app, token, event.id, { tickets: 3 });

      expect(res.status).toBe(201);
      expect(await seatsOf(event.id)).toBe(95);
      expect(await BookingModel.countDocuments()).toBe(2);
    });

    it('allows booking exactly the seats that remain', async () => {
      const { app, token } = await setup();
      const event = await make({ seatsAvailable: 3 });
      const res = await book(app, token, event.id, { tickets: 3 });

      expect(res.status).toBe(201);
      expect(await seatsOf(event.id)).toBe(0);
    });

    it('rounds the total price correctly for prices with cents', async () => {
      const { app, token } = await setup();
      const event = await make({ price: 19.99 });
      const res = await book(app, token, event.id, { tickets: 3 });

      expect(res.body.booking.totalPrice).toBe(59.97);
    });

    it('handles a free event (total price 0)', async () => {
      const { app, token } = await setup();
      const event = await make({ price: 0 });
      const res = await book(app, token, event.id, { tickets: 4 });

      expect(res.status).toBe(201);
      expect(res.body.booking.totalPrice).toBe(0);
    });

    it('lets an admin book tickets too', async () => {
      const { app } = buildTestApp();
      const token = await adminToken(app);
      const event = await make();
      const res = await book(app, token, event.id, { tickets: 1 });

      expect(res.status).toBe(201);
    });
  });

  describe('price snapshot', () => {
    it('keeps the price paid even if the event price changes later', async () => {
      const { app, token } = await setup();
      const event = await make({ price: 499 });
      await book(app, token, event.id, { tickets: 2 });

      await EventModel.updateOne({ _id: event.id }, { price: 999 });

      const stored = await BookingModel.findOne();
      expect(stored!.pricePerTicket).toBe(499);
      expect(stored!.totalPrice).toBe(998);
    });

    it('charges the new price for bookings made after a price change', async () => {
      const { app, token } = await setup();
      const event = await make({ price: 499 });
      await book(app, token, event.id, { tickets: 1 });
      await EventModel.updateOne({ _id: event.id }, { price: 600 });
      const res = await book(app, token, event.id, { tickets: 2 });

      expect(res.body.booking).toMatchObject({ pricePerTicket: 600, totalPrice: 1200 });
    });
  });

  describe('ticket count validation', () => {
    const invalidBodies: Array<[string, Record<string, unknown>]> = [
      ['zero tickets', { tickets: 0 }],
      ['negative tickets', { tickets: -1 }],
      ['fractional tickets', { tickets: 1.5 }],
      ['text instead of a number', { tickets: 'abc' }],
      ['a number sent as text', { tickets: '2' }],
      ['null tickets', { tickets: null }],
      ['missing tickets', {}],
      ['boolean tickets', { tickets: true }],
      ['array tickets', { tickets: [1] }],
      ['an unsafe huge number', { tickets: 1e21 }],
    ];

    it.each(invalidBodies)('rejects %s with 400 and leaves seats unchanged', async (_label, body) => {
      const { app, token } = await setup();
      const event = await make({ seatsAvailable: 10 });
      const res = await book(app, token, event.id, body);

      expect(res.status).toBe(400);
      expect(res.body.error).toEqual(expect.any(String));
      expect(await seatsOf(event.id)).toBe(10);
      expect(await BookingModel.countDocuments()).toBe(0);
    });

    it('rejects a request with no body at all', async () => {
      const { app, token } = await setup();
      const event = await make({ seatsAvailable: 10 });
      const res = await request(app).post(`/api/events/${event.id}/book`).set(auth(token));

      expect(res.status).toBe(400);
      expect(await seatsOf(event.id)).toBe(10);
    });

    it('rejects more tickets than seats available, with a clear message', async () => {
      const { app, token } = await setup();
      const event = await make({ seatsAvailable: 5 });
      const res = await book(app, token, event.id, { tickets: 6 });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/only 5/i);
      expect(await seatsOf(event.id)).toBe(5);
      expect(await BookingModel.countDocuments()).toBe(0);
    });

    it('rejects one ticket more than what is left after earlier bookings', async () => {
      const { app, token } = await setup();
      const event = await make({ seatsAvailable: 5 });
      await book(app, token, event.id, { tickets: 3 });
      const res = await book(app, token, event.id, { tickets: 3 });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/only 2/i);
      expect(await seatsOf(event.id)).toBe(2);
    });

    it('rejects booking a sold-out event', async () => {
      const { app, token } = await setup();
      const event = await make({ seatsAvailable: 0 });
      const res = await book(app, token, event.id, { tickets: 1 });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/sold out/i);
      expect(await seatsOf(event.id)).toBe(0);
    });
  });

  describe('events that already started', () => {
    it('rejects an event that started a minute ago', async () => {
      const { app, token } = await setup();
      const event = await make({ date: new Date(Date.now() - 60_000), seatsAvailable: 10 });
      const res = await book(app, token, event.id, { tickets: 1 });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/already started/i);
      expect(await seatsOf(event.id)).toBe(10);
      expect(await BookingModel.countDocuments()).toBe(0);
    });

    it('rejects an event from days ago', async () => {
      const { app, token } = await setup();
      const event = await make({ date: daysFromNow(-5), seatsAvailable: 10 });
      const res = await book(app, token, event.id, { tickets: 1 });

      expect(res.status).toBe(400);
      expect(await seatsOf(event.id)).toBe(10);
    });

    it('treats an event starting exactly now as started', async () => {
      const moment = new Date(Date.now() + 60_000);
      const event = await make({ date: moment, seatsAvailable: 10 });
      const service = new BookingService(new EventRepository(), new BookingRepository(), () => moment);

      await expect(
        service.bookTickets(new Types.ObjectId().toString(), event.id, { tickets: 1 }),
      ).rejects.toMatchObject({ status: 400 });
      expect(await seatsOf(event.id)).toBe(10);
    });

    it('still allows booking an event that starts very soon', async () => {
      const { app, token } = await setup();
      const event = await make({ date: new Date(Date.now() + 5 * 60_000) });
      const res = await book(app, token, event.id, { tickets: 1 });

      expect(res.status).toBe(201);
    });
  });

  describe('unknown events', () => {
    it('returns 404 for an unknown event id', async () => {
      const { app, token } = await setup();
      const res = await book(app, token, new Types.ObjectId().toString(), { tickets: 1 });
      expect(res.status).toBe(404);
    });

    it('returns 404 for a malformed event id', async () => {
      const { app, token } = await setup();
      const res = await book(app, token, 'not-an-id', { tickets: 1 });
      expect(res.status).toBe(404);
    });
  });

  describe('concurrency', () => {
    it('never oversells: 8 simultaneous single-ticket requests for 3 seats give exactly 3 bookings', async () => {
      const { app, token } = await setup();
      const event = await make({ seatsAvailable: 3 });

      const results = await Promise.all(
        Array.from({ length: 8 }, () => book(app, token, event.id, { tickets: 1 })),
      );
      const statuses = results.map((r) => r.status);

      expect(statuses.filter((s) => s === 201)).toHaveLength(3);
      expect(statuses.filter((s) => s === 400)).toHaveLength(5);
      expect(await seatsOf(event.id)).toBe(0);
      expect(await BookingModel.countDocuments()).toBe(3);
    });

    it('lets only one of two users win when both want 3 of the last 5 seats', async () => {
      const { app, token } = await setup();
      const second = await registerAndLogin(app, 'Ravi Kumar', 'ravi@example.com');
      const event = await make({ seatsAvailable: 5 });

      const results = await Promise.all([
        book(app, token, event.id, { tickets: 3 }),
        book(app, second, event.id, { tickets: 3 }),
      ]);

      expect(results.map((r) => r.status).sort()).toEqual([201, 400]);
      expect(await seatsOf(event.id)).toBe(2);
      expect(await BookingModel.countDocuments()).toBe(1);
    });
  });

  describe('failure handling', () => {
    it('puts the seats back if saving the booking fails', async () => {
      const event = await make({ seatsAvailable: 10 });
      const failingBookings = {
        create: async () => {
          throw new Error('database unavailable');
        },
      } as unknown as BookingRepository;
      const service = new BookingService(new EventRepository(), failingBookings);

      await expect(
        service.bookTickets(new Types.ObjectId().toString(), event.id, { tickets: 4 }),
      ).rejects.toThrow('database unavailable');
      expect(await seatsOf(event.id)).toBe(10);
    });
  });
});