import request from 'supertest';
import jwt from 'jsonwebtoken';
import type { Express } from 'express';
import { EventDoc, EventModel } from '../src/models/eventModel';
import { validEvent } from './helpers';

const DAY_MS = 24 * 60 * 60 * 1000;
export const daysFromNow = (days: number) => new Date(Date.now() + days * DAY_MS);

/** Inserts an event straight into the database (so tests can also create past events). */
let counter = 0;
export const makeEvent = (overrides: Partial<EventDoc> = {}) =>
  EventModel.create({
    ...validEvent(),
    date: daysFromNow(30),
    eventCode: `H-${++counter}`,
    ...overrides,
  });

export const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

export const bookTickets = (app: Express, token: string, eventId: string, tickets = 1) =>
  request(app).post(`/api/events/${eventId}/book`).set(auth(token)).send({ tickets });

export const cancelBooking = (app: Express, token: string, bookingId: string) =>
  request(app).post(`/api/bookings/${bookingId}/cancel`).set(auth(token));

export const myBookings = (app: Express, token: string) =>
  request(app).get('/api/bookings/me').set(auth(token));

export const seatsOf = async (eventId: string) => (await EventModel.findById(eventId))!.seatsAvailable;

export const userIdOf = (token: string) => (jwt.decode(token) as jwt.JwtPayload).sub as string;

/** Moves an event's start time, e.g. into the past to simulate the event having started. */
export const moveEvent = (eventId: string, date: Date) => EventModel.updateOne({ _id: eventId }, { date });

export async function registerAndLogin(app: Express, name: string, email: string) {
  await request(app).post('/api/auth/register').send({ name, email, password: 'Password@123' });
  const res = await request(app).post('/api/auth/login').send({ email, password: 'Password@123' });
  return res.body.token as string;
}