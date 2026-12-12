import request from 'supertest';
import { Types } from 'mongoose';
import type { Express } from 'express';
import { BookingModel } from '../src/models/bookingModel';
import { EventDoc, EventModel } from '../src/models/eventModel';
import { BookingRepository } from '../src/repositories/bookingRepository';
import { EventRepository } from '../src/repositories/eventRepository';
import { BookingService } from '../src/services/bookingService';
import {
  auth,
  bookTickets,
  cancelBooking,
  daysFromNow,
  makeEvent,
  moveEvent,
  myBookings,
  registerAndLogin,
  seatsOf,
  userIdOf,
} from './bookingHelpers';
import { adminToken, buildTestApp, useTestDb, userToken } from './helpers';

useTestDb();

async function setup() {
  const { app } = buildTestApp();
  const token = await userToken(app);
  return { app, token };
}

/** Creates an event and books tickets on it through the API. */
async function bookedEvent(
  app: Express,
  token: string,
  tickets = 2,
  seats = 100,
  overrides: Partial<EventDoc> = {},
) {
  const event = await makeEvent({ seatsAvailable: seats, ...overrides });
  const res = await bookTickets(app, token, event.id, tickets);
  return { event, booking: res.body.booking as { id: string; [key: string]: any } };
}

describe('POST /api/bookings/:id/cancel', () => {
  it('returns 401 without a token', async () => {
    const { app } = buildTestApp();
    const res = await request(app).post(`/api/bookings/${new Types.ObjectId()}/cancel`);
    expect(res.status).toBe(401);
  });

  describe('successful cancellation', () => {
    it('marks the booking as cancelled', async () => {
      const { app, token } = await setup();
      const { booking } = await bookedEvent(app, token);
      const res = await cancelBooking(app, token, booking.id);

      expect(res.status).toBe(200);
      expect(res.body.booking).toMatchObject({ id: booking.id, status: 'cancelled', tickets: 2 });
      expect(res.body.booking.cancelledAt).toEqual(expect.any(String));
      expect((await BookingModel.findById(booking.id))!.status).toBe('cancelled');
    });

    it('returns the tickets to the seats available', async () => {
      const { app, token } = await setup();
      const { event, booking } = await bookedEvent(app, token, 3, 100);
      expect(await seatsOf(event.id)).toBe(97);

      await cancelBooking(app, token, booking.id);
      expect(await seatsOf(event.id)).toBe(100);
    });

    it('lets someone else book the freed seats', async () => {
      const { app, token } = await setup();
      const other = await registerAndLogin(app, 'Ravi Kumar', 'ravi@example.com');
      const { event, booking } = await bookedEvent(app, token, 3, 3);

      const blocked = await bookTickets(app, other, event.id, 3);
      expect(blocked.status).toBe(400);

      await cancelBooking(app, token, booking.id);
      const res = await bookTickets(app, other, event.id, 3);
      expect(res.status).toBe(201);
      expect(await seatsOf(event.id)).toBe(0);
    });

    it('keeps the price and details of the cancelled booking', async () => {
      const { app, token } = await setup();
      const { booking } = await bookedEvent(app, token, 2);
      const res = await cancelBooking(app, token, booking.id);

      expect(res.body.booking).toMatchObject({ pricePerTicket: 499, totalPrice: 998 });
    });

    it('is still allowed when the event starts soon', async () => {
      const { app, token } = await setup();
      const { booking } = await bookedEvent(app, token, 1, 10, { date: new Date(Date.now() + 5 * 60_000) });
      const res = await cancelBooking(app, token, booking.id);

      expect(res.status).toBe(200);
    });
  });

  describe('cancelling twice', () => {
    it('rejects the second cancellation and returns the seats only once', async () => {
      const { app, token } = await setup();
      const { event, booking } = await bookedEvent(app, token, 3, 100);

      await cancelBooking(app, token, booking.id);
      const second = await cancelBooking(app, token, booking.id);

      expect(second.status).toBe(400);
      expect(second.body.error).toMatch(/already cancelled/i);
      expect(await seatsOf(event.id)).toBe(100);
    });

    it('handles two simultaneous cancellations (one 200, one 400, seats returned once)', async () => {
      const { app, token } = await setup();
      const { event, booking } = await bookedEvent(app, token, 3, 100);

      const results = await Promise.all([
        cancelBooking(app, token, booking.id),
        cancelBooking(app, token, booking.id),
      ]);

      expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
      expect(await seatsOf(event.id)).toBe(100);
    });
  });

  describe('only the owner can cancel', () => {
    it("returns 403 when another user tries to cancel someone else's booking", async () => {
      const { app, token } = await setup();
      const other = await registerAndLogin(app, 'Ravi Kumar', 'ravi@example.com');
      const { event, booking } = await bookedEvent(app, token, 2, 100);

      const res = await cancelBooking(app, other, booking.id);

      expect(res.status).toBe(403);
      expect((await BookingModel.findById(booking.id))!.status).toBe('confirmed');
      expect(await seatsOf(event.id)).toBe(98);
    });

    it("does not let an admin cancel a user's booking", async () => {
      const { app, token } = await setup();
      const admin = await adminToken(app);
      const { booking } = await bookedEvent(app, token);

      const res = await cancelBooking(app, admin, booking.id);
      expect(res.status).toBe(403);
      expect((await BookingModel.findById(booking.id))!.status).toBe('confirmed');
    });
  });

  describe('events that already started', () => {
    it('rejects cancelling once the event has started', async () => {
      const { app, token } = await setup();
      const { event, booking } = await bookedEvent(app, token, 2, 100);
      await moveEvent(event.id, new Date(Date.now() - 60_000));

      const res = await cancelBooking(app, token, booking.id);

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/already started/i);
      expect((await BookingModel.findById(booking.id))!.status).toBe('confirmed');
      expect(await seatsOf(event.id)).toBe(98);
    });

    it('treats an event starting exactly now as started', async () => {
      const moment = new Date(Date.now() + 60_000);
      const event = await makeEvent({ date: moment, seatsAvailable: 10 });
      const userId = new Types.ObjectId().toString();
      const booking = await BookingModel.create({
        user: new Types.ObjectId(userId),
        event: event._id,
        tickets: 1,
        pricePerTicket: 499,
        totalPrice: 499,
        status: 'confirmed',
        bookedAt: new Date(),
      });
      const service = new BookingService(new EventRepository(), new BookingRepository(), () => moment);

      await expect(service.cancelBooking(userId, booking.id)).rejects.toMatchObject({ status: 400 });
      expect((await BookingModel.findById(booking.id))!.status).toBe('confirmed');
    });
  });

  describe('unknown bookings', () => {
    it('returns 404 for an unknown booking id', async () => {
      const { app, token } = await setup();
      const res = await cancelBooking(app, token, new Types.ObjectId().toString());
      expect(res.status).toBe(404);
    });

    it('returns 404 for a malformed booking id', async () => {
      const { app, token } = await setup();
      const res = await cancelBooking(app, token, 'not-an-id');
      expect(res.status).toBe(404);
    });
  });

  describe('failure handling', () => {
    it('restores the booking if the seats could not be returned', async () => {
      class FailingRelease extends EventRepository {
        async releaseSeats(): Promise<void> {
          throw new Error('database unavailable');
        }
      }
      const { app, token } = await setup();
      const { event, booking } = await bookedEvent(app, token, 2, 10);
      const service = new BookingService(new FailingRelease(), new BookingRepository());

      await expect(service.cancelBooking(userIdOf(token), booking.id)).rejects.toThrow('database unavailable');
      expect((await BookingModel.findById(booking.id))!.status).toBe('confirmed');
      expect(await seatsOf(event.id)).toBe(8);
    });
  });
});

describe('GET /api/bookings/me', () => {
  it('returns 401 without a token', async () => {
    const { app } = buildTestApp();
    const res = await request(app).get('/api/bookings/me');
    expect(res.status).toBe(401);
  });

  it('returns an empty list when the user has no bookings', async () => {
    const { app, token } = await setup();
    const res = await myBookings(app, token);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ bookings: [] });
  });

  it("returns only the logged-in user's bookings", async () => {
    const { app, token } = await setup();
    const other = await registerAndLogin(app, 'Ravi Kumar', 'ravi@example.com');
    const first = await makeEvent();
    const second = await makeEvent();
    await bookTickets(app, token, first.id, 1);
    await bookTickets(app, token, second.id, 1);
    await bookTickets(app, other, first.id, 1);

    expect((await myBookings(app, token)).body.bookings).toHaveLength(2);
    expect((await myBookings(app, other)).body.bookings).toHaveLength(1);
  });

  it('lists the newest booking first', async () => {
    const { app, token } = await setup();
    const earlier = await makeEvent({ name: 'First Show' });
    const later = await makeEvent({ name: 'Second Show' });
    await bookTickets(app, token, earlier.id, 1);
    await bookTickets(app, token, later.id, 1);

    const res = await myBookings(app, token);
    expect(res.body.bookings.map((b: any) => b.event.name)).toEqual(['Second Show', 'First Show']);
  });

  it('includes the booking details and a summary of the event', async () => {
    const { app, token } = await setup();
    const { event } = await bookedEvent(app, token, 2);

    const res = await myBookings(app, token);
    expect(res.body.bookings[0]).toMatchObject({
      id: expect.any(String),
      tickets: 2,
      pricePerTicket: 499,
      totalPrice: 998,
      status: 'confirmed',
      bookedAt: expect.any(String),
      canCancel: true,
      event: {
        id: event.id,
        eventCode: event.eventCode,
        name: 'Rock Night',
        venue: 'City Arena',
        category: 'concert',
        date: expect.any(String),
      },
    });
  });

  it('marks a cancelled booking as not cancellable', async () => {
    const { app, token } = await setup();
    const { booking } = await bookedEvent(app, token);
    await cancelBooking(app, token, booking.id);

    const res = await myBookings(app, token);
    expect(res.body.bookings[0]).toMatchObject({ status: 'cancelled', canCancel: false });
  });

  it('marks a booking as not cancellable once the event has started', async () => {
    const { app, token } = await setup();
    const { event } = await bookedEvent(app, token);
    await moveEvent(event.id, daysFromNow(-1));

    const res = await myBookings(app, token);
    expect(res.body.bookings[0]).toMatchObject({ status: 'confirmed', canCancel: false });
  });

  it('still lists a booking whose event was deleted (event is null)', async () => {
    const { app, token } = await setup();
    const { event, booking } = await bookedEvent(app, token);
    await cancelBooking(app, token, booking.id);
    await EventModel.deleteOne({ _id: event.id });

    const res = await myBookings(app, token);
    expect(res.status).toBe(200);
    expect(res.body.bookings[0]).toMatchObject({ event: null, canCancel: false });
  });
});