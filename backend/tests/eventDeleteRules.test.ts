import request from 'supertest';
import { BookingModel } from '../src/models/bookingModel';
import { EventModel } from '../src/models/eventModel';
import { auth, bookTickets, cancelBooking, daysFromNow, makeEvent, moveEvent } from './bookingHelpers';
import { adminToken, buildTestApp, useTestDb, userToken } from './helpers';

useTestDb();

const deleteEvent = (app: Parameters<typeof request>[0], token: string, id: string) =>
  request(app).delete(`/api/events/${id}`).set(auth(token));

describe('DELETE /api/events/:id when the event has bookings', () => {
  it('blocks deleting an upcoming event that has confirmed bookings (409)', async () => {
    const { app } = buildTestApp();
    const admin = await adminToken(app);
    const user = await userToken(app);
    const event = await makeEvent();
    await bookTickets(app, user, event.id, 2);

    const res = await deleteEvent(app, admin, event.id);

    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/confirmed bookings/i);
    expect(await EventModel.countDocuments()).toBe(1);
    expect(await BookingModel.countDocuments()).toBe(1);
  });

  it('allows deleting once every booking has been cancelled', async () => {
    const { app } = buildTestApp();
    const admin = await adminToken(app);
    const user = await userToken(app);
    const event = await makeEvent();
    const booked = await bookTickets(app, user, event.id, 2);
    await cancelBooking(app, user, booked.body.booking.id);

    const res = await deleteEvent(app, admin, event.id);
    expect(res.status).toBe(204);
    expect(await EventModel.countDocuments()).toBe(0);
  });

  it('allows deleting an event that already started, even with confirmed bookings', async () => {
    const { app } = buildTestApp();
    const admin = await adminToken(app);
    const user = await userToken(app);
    const event = await makeEvent({ date: daysFromNow(10) });
    await bookTickets(app, user, event.id, 2);
    await moveEvent(event.id, daysFromNow(-1));

    const res = await deleteEvent(app, admin, event.id);
    expect(res.status).toBe(204);
  });
});