import { model, Schema } from 'mongoose';

export interface EventDoc {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  date: Date;
  price: number;
  seatsAvailable: number;
  createdAt: Date;
}

const eventSchema = new Schema<EventDoc>(
  {
    // The unique index is the real guarantee that no two events share a code, even under concurrent requests.
    eventCode: { type: String, required: true, unique: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    venue: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true, lowercase: true },
    date: { type: Date, required: true },
    price: { type: Number, required: true, min: 0 },
    seatsAvailable: { type: Number, required: true, min: 0 },
  },
  { timestamps: true },
);

// Listing and searching upcoming events filters and sorts by date.
eventSchema.index({ date: 1 });

export const EventModel = model<EventDoc>('Event', eventSchema);