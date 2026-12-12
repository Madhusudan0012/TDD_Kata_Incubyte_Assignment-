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
}