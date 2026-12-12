import { HydratedDocument, Types } from 'mongoose';
import { EventDoc, EventModel } from '../models/eventModel';
import { EventPatch, EventSearchFilter, NewEvent, TicketEvent } from '../types';

const toEvent = (doc: HydratedDocument<EventDoc>): TicketEvent => ({
  id: doc.id,
  eventCode: doc.eventCode,
  name: doc.name,
  venue: doc.venue,
  category: doc.category,
  date: doc.date,
  price: doc.price,
  seatsAvailable: doc.seatsAvailable,
  createdAt: doc.createdAt,
});

/** Makes user text safe to use inside a regular expression, so "c++" matches literally. */
const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** All database access for events lives here, so services never touch Mongoose directly. */
export class EventRepository {
  async create(data: NewEvent): Promise<TicketEvent> {
    return toEvent(await EventModel.create(data));
  }

  async findById(id: string): Promise<TicketEvent | undefined> {
    if (!Types.ObjectId.isValid(id)) return undefined; // avoids a CastError
    const doc = await EventModel.findById(id);
    return doc ? toEvent(doc) : undefined;
  }

  /** Several events in one query (used to show event details next to bookings). */
  async findByIds(ids: string[]): Promise<TicketEvent[]> {
    const objectIds = ids.filter((id) => Types.ObjectId.isValid(id)).map((id) => new Types.ObjectId(id));
    if (objectIds.length === 0) return [];
    const docs = await EventModel.find({ _id: { $in: objectIds } });
    return docs.map((doc) => toEvent(doc));
  }

  async findByCode(eventCode: string): Promise<TicketEvent | undefined> {
    const doc = await EventModel.findOne({ eventCode });
    return doc ? toEvent(doc) : undefined;
  }

  /**
   * Events that have not started yet (date after `now`), soonest first, narrowed by any filters.
   * Past events are never returned, whatever the date filters say.
   */
  async findUpcoming(now: Date, filter: EventSearchFilter = {}): Promise<TicketEvent[]> {
    const query: Record<string, any> = {};

    const dateRange: Record<string, Date> = { $gt: now };
    if (filter.dateFrom) dateRange.$gte = filter.dateFrom;
    if (filter.dateTo) dateRange.$lte = filter.dateTo;
    query.date = dateRange;

    if (filter.name) query.name = { $regex: escapeRegex(filter.name), $options: 'i' };
    if (filter.venue) query.venue = { $regex: escapeRegex(filter.venue), $options: 'i' };
    if (filter.category) query.category = filter.category;

    if (filter.minPrice !== undefined || filter.maxPrice !== undefined) {
      const priceRange: Record<string, number> = {};
      if (filter.minPrice !== undefined) priceRange.$gte = filter.minPrice;
      if (filter.maxPrice !== undefined) priceRange.$lte = filter.maxPrice;
      query.price = priceRange;
    }

    const docs = await EventModel.find(query).sort({ date: 1, _id: 1 });
    return docs.map((doc) => toEvent(doc));
  }

  /** Applies the patch and returns the updated event, or undefined if it no longer exists. */
  async update(id: string, patch: EventPatch): Promise<TicketEvent | undefined> {
    if (!Types.ObjectId.isValid(id)) return undefined;
    const doc = await EventModel.findByIdAndUpdate(
      id,
      { $set: patch },
      { returnDocument: 'after', runValidators: true },
    );
    return doc ? toEvent(doc) : undefined;
  }

  /** Returns true if an event was deleted. */
  async delete(id: string): Promise<boolean> {
    if (!Types.ObjectId.isValid(id)) return false;
    const doc = await EventModel.findByIdAndDelete(id);
    return doc !== null;
  }

  /**
   * Takes `tickets` seats off an event in ONE atomic database operation.
   * The filter only matches if the event has not started and still has enough seats,
   * so two simultaneous requests can never both take the last seats (no read-then-write gap).
   * Returns the event as it is after the change (including the price at this moment),
   * or undefined if the event is missing, started, or short of seats.
   */
  async reserveSeats(id: string, tickets: number, now: Date): Promise<TicketEvent | undefined> {
    if (!Types.ObjectId.isValid(id)) return undefined;
    const doc = await EventModel.findOneAndUpdate(
      { _id: new Types.ObjectId(id), date: { $gt: now }, seatsAvailable: { $gte: tickets } },
      { $inc: { seatsAvailable: -tickets } },
      { returnDocument: 'after' },
    );
    return doc ? toEvent(doc) : undefined;
  }

  /** Gives seats back (used for cancellations, and when a booking could not be saved). */
  async releaseSeats(id: string, tickets: number): Promise<void> {
    if (!Types.ObjectId.isValid(id)) return;
    await EventModel.updateOne({ _id: new Types.ObjectId(id) }, { $inc: { seatsAvailable: tickets } });
  }

  /**
   * Adds seats with an atomic increment, so simultaneous requests add up correctly.
   * Returns the updated event, or undefined if it does not exist.
   */
  async addSeats(id: string, seats: number): Promise<TicketEvent | undefined> {
    if (!Types.ObjectId.isValid(id)) return undefined;
    const doc = await EventModel.findOneAndUpdate(
      { _id: new Types.ObjectId(id) },
      { $inc: { seatsAvailable: seats } },
      { returnDocument: 'after' },
    );
    return doc ? toEvent(doc) : undefined;
  }
}