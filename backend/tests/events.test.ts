import request from 'supertest';
import { Types } from 'mongoose';
import type { Express } from 'express';
import { EventModel } from '../src/models/eventModel';
import {
  adminToken,
  buildTestApp,
  futureDate,
  pastDate,
  useTestDb,
  userToken,
  validEvent,
} from './helpers';

useTestDb();

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

const postEvent = (app: Express, token: string, body: Record<string, unknown> = validEvent()) =>
  request(app).post('/api/events').set(auth(token)).send(body);

const putEvent = (app: Express, token: string, id: string, body: Record<string, unknown>) =>
  request(app).put(`/api/events/${id}`).set(auth(token)).send(body);

const deleteEvent = (app: Express, token: string, id: string) =>
  request(app).delete(`/api/events/${id}`).set(auth(token));

/** Creates an event through the API and returns it. */
async function createdEvent(app: Express, token: string, overrides: Record<string, unknown> = {}) {
  const res = await postEvent(app, token, { ...validEvent(), ...overrides });
  return res.body.event as { id: string; [key: string]: any };
}

describe('POST /api/events', () => {
  it('returns 401 without a token', async () => {
    const { app } = buildTestApp();
    const res = await request(app).post('/api/events').send(validEvent());
    expect(res.status).toBe(401);
  });

  it('returns 403 for a normal user', async () => {
    const { app } = buildTestApp();
    const token = await userToken(app);
    const res = await postEvent(app, token);

    expect(res.status).toBe(403);
    expect(await EventModel.countDocuments()).toBe(0);
  });

  it('lets an admin create an event', async () => {
    const { app } = buildTestApp();
    const token = await adminToken(app);
    const body = validEvent();
    const res = await postEvent(app, token, body);

    expect(res.status).toBe(201);
    expect(res.body.event).toMatchObject({
      eventCode: 'CONC-001',
      name: body.name,
      venue: body.venue,
      category: 'concert',
      date: body.date,
      price: 499,
      seatsAvailable: 100,
    });
    expect(Types.ObjectId.isValid(res.body.event.id)).toBe(true);
    expect(await EventModel.countDocuments()).toBe(1);
  });

  it('trims and upper-cases the event code, and lower-cases the category', async () => {
    const { app } = buildTestApp();
    const token = await adminToken(app);
    const res = await postEvent(app, token, {
      ...validEvent(),
      eventCode: '  conc-001 ',
      category: '  Concert ',
    });

    expect(res.status).toBe(201);
    expect(res.body.event.eventCode).toBe('CONC-001');
    expect(res.body.event.category).toBe('concert');
  });

  it('allows a free event (price 0) and an event with zero seats', async () => {
    const { app } = buildTestApp();
    const token = await adminToken(app);
    const res = await postEvent(app, token, { ...validEvent(), price: 0, seatsAvailable: 0 });

    expect(res.status).toBe(201);
    expect(res.body.event).toMatchObject({ price: 0, seatsAvailable: 0 });
  });

  describe('unique event code', () => {
    it('rejects a duplicate code with 409 and a clear error', async () => {
      const { app } = buildTestApp();
      const token = await adminToken(app);
      await postEvent(app, token);
      const res = await postEvent(app, token, { ...validEvent(), name: 'Another show' });

      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/already exists/i);
      expect(res.body.error).toMatch(/CONC-001/);
    });

    it('treats codes case-insensitively', async () => {
      const { app } = buildTestApp();
      const token = await adminToken(app);
      await postEvent(app, token);
      const res = await postEvent(app, token, { ...validEvent(), eventCode: 'conc-001' });

      expect(res.status).toBe(409);
    });

    it('does not create a second record when rejecting a duplicate', async () => {
      const { app } = buildTestApp();
      const token = await adminToken(app);
      await postEvent(app, token);
      await postEvent(app, token);

      expect(await EventModel.countDocuments({ eventCode: 'CONC-001' })).toBe(1);
    });

    it('handles two simultaneous creates with the same code (one 201, one 409)', async () => {
      const { app } = buildTestApp();
      const token = await adminToken(app);
      const results = await Promise.all([postEvent(app, token), postEvent(app, token)]);

      expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
      expect(await EventModel.countDocuments({ eventCode: 'CONC-001' })).toBe(1);
    });
  });

  const invalidCases: Array<[string, Record<string, unknown>]> = [
    ['missing eventCode', { eventCode: undefined }],
    ['blank eventCode', { eventCode: '   ' }],
    ['blank name', { name: '' }],
    ['missing venue', { venue: undefined }],
    ['missing category', { category: undefined }],
    ['invalid date', { date: 'not-a-date' }],
    ['impossible date', { date: '2030-13-45' }],
    ['date in the past', { date: pastDate() }],
    ['negative price', { price: -1 }],
    ['non-numeric price', { price: 'free' }],
    ['negative seats', { seatsAvailable: -5 }],
    ['fractional seats', { seatsAvailable: 1.5 }],
    ['string seats', { seatsAvailable: '10' }],
    ['missing seats', { seatsAvailable: undefined }],
  ];

  it.each(invalidCases)('rejects %s with 400', async (_label, overrides) => {
    const { app } = buildTestApp();
    const token = await adminToken(app);
    const res = await postEvent(app, token, { ...validEvent(), ...overrides });

    expect(res.status).toBe(400);
    expect(res.body.error).toEqual(expect.any(String));
    expect(await EventModel.countDocuments()).toBe(0);
  });
});

describe('PUT /api/events/:id', () => {
  it('returns 401 without a token', async () => {
    const { app } = buildTestApp();
    const res = await request(app).put(`/api/events/${new Types.ObjectId()}`).send({ name: 'x' });
    expect(res.status).toBe(401);
  });

  it('returns 403 for a normal user', async () => {
    const { app } = buildTestApp();
    const admin = await adminToken(app);
    const event = await createdEvent(app, admin);
    const user = await userToken(app);
    const res = await putEvent(app, user, event.id, { name: 'Hacked' });

    expect(res.status).toBe(403);
    expect((await EventModel.findById(event.id))!.name).toBe('Rock Night');
  });

  it('lets an admin update event details', async () => {
    const { app } = buildTestApp();
    const token = await adminToken(app);
    const event = await createdEvent(app, token);
    const newDate = futureDate(60);

    const res = await putEvent(app, token, event.id, {
      name: 'Rock Night Reloaded',
      venue: 'Grand Hall',
      category: 'Theatre',
      date: newDate,
      price: 799,
    });

    expect(res.status).toBe(200);
    expect(res.body.event).toMatchObject({
      id: event.id,
      name: 'Rock Night Reloaded',
      venue: 'Grand Hall',
      category: 'theatre',
      date: newDate,
      price: 799,
    });

    const stored = await EventModel.findById(event.id);
    expect(stored!.name).toBe('Rock Night Reloaded');
    expect(stored!.price).toBe(799);
  });

  it('supports partial updates (only the fields sent change)', async () => {
    const { app } = buildTestApp();
    const token = await adminToken(app);
    const event = await createdEvent(app, token);
    const res = await putEvent(app, token, event.id, { price: 250 });

    expect(res.status).toBe(200);
    expect(res.body.event).toMatchObject({ price: 250, name: 'Rock Night', venue: 'City Arena' });
  });

  it('does not let PUT change seatsAvailable (seats change only via bookings and add-seats)', async () => {
    const { app } = buildTestApp();
    const token = await adminToken(app);
    const event = await createdEvent(app, token);
    const res = await putEvent(app, token, event.id, { name: 'Renamed', seatsAvailable: 5 });

    expect(res.status).toBe(200);
    expect(res.body.event.seatsAvailable).toBe(100);
  });

  describe('unique event code', () => {
    it('allows an event to keep its own code', async () => {
      const { app } = buildTestApp();
      const token = await adminToken(app);
      const event = await createdEvent(app, token);
      const res = await putEvent(app, token, event.id, { eventCode: 'CONC-001', name: 'Same code' });

      expect(res.status).toBe(200);
      expect(res.body.event).toMatchObject({ eventCode: 'CONC-001', name: 'Same code' });
    });

    it('allows changing to a code nobody uses', async () => {
      const { app } = buildTestApp();
      const token = await adminToken(app);
      const event = await createdEvent(app, token);
      const res = await putEvent(app, token, event.id, { eventCode: 'conc-002' });

      expect(res.status).toBe(200);
      expect(res.body.event.eventCode).toBe('CONC-002');
    });

    it("rejects another event's code with 409 and leaves the event unchanged", async () => {
      const { app } = buildTestApp();
      const token = await adminToken(app);
      await createdEvent(app, token, { eventCode: 'A-1' });
      const second = await createdEvent(app, token, { eventCode: 'B-2' });

      const res = await putEvent(app, token, second.id, { eventCode: 'A-1' });

      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/already exists/i);
      expect((await EventModel.findById(second.id))!.eventCode).toBe('B-2');
    });

    it('compares codes case-insensitively on update too', async () => {
      const { app } = buildTestApp();
      const token = await adminToken(app);
      await createdEvent(app, token, { eventCode: 'A-1' });
      const second = await createdEvent(app, token, { eventCode: 'B-2' });

      const res = await putEvent(app, token, second.id, { eventCode: 'a-1' });
      expect(res.status).toBe(409);
    });
  });

  it('returns 404 for an unknown event id', async () => {
    const { app } = buildTestApp();
    const token = await adminToken(app);
    const res = await putEvent(app, token, new Types.ObjectId().toString(), { name: 'x' });
    expect(res.status).toBe(404);
  });

  it('returns 404 for a malformed event id', async () => {
    const { app } = buildTestApp();
    const token = await adminToken(app);
    const res = await putEvent(app, token, 'not-an-id', { name: 'x' });
    expect(res.status).toBe(404);
  });

  it('returns 400 when no updatable field is sent', async () => {
    const { app } = buildTestApp();
    const token = await adminToken(app);
    const event = await createdEvent(app, token);
    const res = await putEvent(app, token, event.id, {});
    expect(res.status).toBe(400);
  });

  const invalidUpdates: Array<[string, Record<string, unknown>]> = [
    ['blank name', { name: '  ' }],
    ['blank event code', { eventCode: '' }],
    ['non-string venue', { venue: 42 }],
    ['negative price', { price: -1 }],
    ['invalid date', { date: 'nope' }],
    ['date in the past', { date: pastDate() }],
  ];

  it.each(invalidUpdates)('rejects %s with 400 and changes nothing', async (_label, body) => {
    const { app } = buildTestApp();
    const token = await adminToken(app);
    const event = await createdEvent(app, token);
    const res = await putEvent(app, token, event.id, body);

    expect(res.status).toBe(400);
    const stored = await EventModel.findById(event.id);
    expect(stored!.name).toBe('Rock Night');
    expect(stored!.price).toBe(499);
  });

  it('still lets an admin edit other fields of an event that already started', async () => {
    const { app } = buildTestApp();
    const token = await adminToken(app);
    const past = await EventModel.create({ ...validEvent(), date: new Date(pastDate()) });

    const res = await putEvent(app, token, past.id, {
      name: 'Corrected name',
      date: past.date.toISOString(), // same date as before, so it is not treated as a change
    });

    expect(res.status).toBe(200);
    expect(res.body.event.name).toBe('Corrected name');
  });
});

describe('DELETE /api/events/:id', () => {
  it('returns 401 without a token', async () => {
    const { app } = buildTestApp();
    const res = await request(app).delete(`/api/events/${new Types.ObjectId()}`);
    expect(res.status).toBe(401);
  });

  it('returns 403 for a normal user and keeps the event', async () => {
    const { app } = buildTestApp();
    const admin = await adminToken(app);
    const event = await createdEvent(app, admin);
    const user = await userToken(app);
    const res = await deleteEvent(app, user, event.id);

    expect(res.status).toBe(403);
    expect(await EventModel.countDocuments()).toBe(1);
  });

  it('lets an admin delete an event (204)', async () => {
    const { app } = buildTestApp();
    const token = await adminToken(app);
    const event = await createdEvent(app, token);
    const res = await deleteEvent(app, token, event.id);

    expect(res.status).toBe(204);
    expect(await EventModel.findById(event.id)).toBeNull();
  });

  it('frees the event code so it can be used again', async () => {
    const { app } = buildTestApp();
    const token = await adminToken(app);
    const event = await createdEvent(app, token);
    await deleteEvent(app, token, event.id);

    const res = await postEvent(app, token);
    expect(res.status).toBe(201);
  });

  it('returns 404 for an unknown event id', async () => {
    const { app } = buildTestApp();
    const token = await adminToken(app);
    const res = await deleteEvent(app, token, new Types.ObjectId().toString());
    expect(res.status).toBe(404);
  });

  it('returns 404 for a malformed event id', async () => {
    const { app } = buildTestApp();
    const token = await adminToken(app);
    const res = await deleteEvent(app, token, 'not-an-id');
    expect(res.status).toBe(404);
  });

  it('returns 404 when deleting the same event twice', async () => {
    const { app } = buildTestApp();
    const token = await adminToken(app);
    const event = await createdEvent(app, token);
    await deleteEvent(app, token, event.id);
    const res = await deleteEvent(app, token, event.id);
    expect(res.status).toBe(404);
  });
});