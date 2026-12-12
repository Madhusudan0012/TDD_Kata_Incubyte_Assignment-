import { model, Schema, Types } from 'mongoose';
import { BookingStatus } from '../types';

export interface BookingDoc {
  user: Types.ObjectId;
  event: Types.ObjectId;
  tickets: number;
  pricePerTicket: number;
  totalPrice: number;
  status: BookingStatus;
  bookedAt: Date;
  cancelledAt?: Date;
}

const bookingSchema = new Schema<BookingDoc>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    event: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    tickets: { type: Number, required: true, min: 1 },
    pricePerTicket: { type: Number, required: true, min: 0 },
    totalPrice: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ['confirmed', 'cancelled'], default: 'confirmed', required: true },
    bookedAt: { type: Date, required: true },
    cancelledAt: { type: Date },
  },
  { timestamps: true },
);

export const BookingModel = model<BookingDoc>('Booking', bookingSchema);