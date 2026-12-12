import { HydratedDocument, Types } from 'mongoose';
import { BookingDoc, BookingModel } from '../models/bookingModel';
import { Booking, NewBooking } from '../types';

const toBooking = (doc: HydratedDocument<BookingDoc>): Booking => ({
  id: doc.id,
  userId: doc.user.toString(),
  eventId: doc.event.toString(),
  tickets: doc.tickets,
  pricePerTicket: doc.pricePerTicket,
  totalPrice: doc.totalPrice,
  status: doc.status,
  bookedAt: doc.bookedAt,
  cancelledAt: doc.cancelledAt ?? undefined,
});

/** All database access for bookings lives here. */
export class BookingRepository {
  async create(data: NewBooking): Promise<Booking> {
    const doc = await BookingModel.create({
      user: new Types.ObjectId(data.userId),
      event: new Types.ObjectId(data.eventId),
      tickets: data.tickets,
      pricePerTicket: data.pricePerTicket,
      totalPrice: data.totalPrice,
      status: 'confirmed',
      bookedAt: data.bookedAt,
    });
    return toBooking(doc);
  }

  async findById(id: string): Promise<Booking | undefined> {
    if (!Types.ObjectId.isValid(id)) return undefined; // avoids a CastError
    const doc = await BookingModel.findById(id);
    return doc ? toBooking(doc) : undefined;
  }

  /** A user's bookings, newest first. */
  async findByUser(userId: string): Promise<Booking[]> {
    const docs = await BookingModel.find({ user: new Types.ObjectId(userId) }).sort({
      bookedAt: -1,
      _id: -1,
    });
    return docs.map((doc) => toBooking(doc));
  }

  /**
   * Flips a booking from confirmed to cancelled in ONE atomic step.
   * Only one of several simultaneous cancel requests can succeed; the others get undefined.
   */
  async markCancelled(id: string, cancelledAt: Date): Promise<Booking | undefined> {
    if (!Types.ObjectId.isValid(id)) return undefined;
    const doc = await BookingModel.findOneAndUpdate(
      { _id: new Types.ObjectId(id), status: 'confirmed' },
      { $set: { status: 'cancelled', cancelledAt } },
      { returnDocument: 'after' },
    );
    return doc ? toBooking(doc) : undefined;
  }

  /** Undoes a cancellation (used when the seats could not be returned). */
  async revertCancellation(id: string): Promise<void> {
    if (!Types.ObjectId.isValid(id)) return;
    await BookingModel.updateOne(
      { _id: new Types.ObjectId(id) },
      { $set: { status: 'confirmed' }, $unset: { cancelledAt: 1 } },
    );
  }

  async hasConfirmedBookings(eventId: string): Promise<boolean> {
    if (!Types.ObjectId.isValid(eventId)) return false;
    const found = await BookingModel.exists({ event: new Types.ObjectId(eventId), status: 'confirmed' });
    return found !== null;
  }
}