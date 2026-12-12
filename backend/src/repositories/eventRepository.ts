import { HydratedDocument, Types } from 'mongoose';
import { EventDoc, EventModel } from '../models/eventModel';
import { EventPatch, NewEvent, TicketEvent } from '../types';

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

  async findByCode(eventCode: string): Promise<TicketEvent | undefined> {
    const doc = await EventModel.findOne({ eventCode });
    return doc ? toEvent(doc) : undefined;
  }

  /** Applies the patch and returns the updated event, or undefined if it no longer exists. */
  async update(id: string, patch: EventPatch): Promise<TicketEvent | undefined> {
    if (!Types.ObjectId.isValid(id)) return undefined;
    const doc = await EventModel.findByIdAndUpdate(
      id,
      { $set: patch },
      { new: true, runValidators: true },
    );
    return doc ? toEvent(doc) : undefined;
  }

  /** Returns true if an event was deleted. */
  async delete(id: string): Promise<boolean> {
    if (!Types.ObjectId.isValid(id)) return false;
    const doc = await EventModel.findByIdAndDelete(id);
    return doc !== null;
  }
}