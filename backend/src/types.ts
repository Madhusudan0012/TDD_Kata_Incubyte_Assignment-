export type Role = 'user' | 'admin';

export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  createdAt: Date;
}

/** Safe-to-expose user shape (no password hash). */
export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface TokenPayload {
  userId: string;
  role: Role;
}

export interface TicketEvent {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  date: Date;
  price: number;
  seatsAvailable: number;
  createdAt: Date;
}

/** Everything needed to create an event. */
export type NewEvent = Omit<TicketEvent, 'id' | 'createdAt'>;

/**
 * Fields an admin may change through PUT.
 * Seats are deliberately excluded: they change only through bookings, cancellations and add-seats.
 */
export type EventPatch = Partial<Omit<NewEvent, 'seatsAvailable'>>;

/** Optional filters for searching upcoming events. Every provided filter must match (AND). */
export interface EventSearchFilter {
  name?: string; // partial match, case-insensitive
  venue?: string; // partial match, case-insensitive
  category?: string; // whole-value match (stored lower-case)
  dateFrom?: Date; // inclusive
  dateTo?: Date; // inclusive
  minPrice?: number; // inclusive
  maxPrice?: number; // inclusive
}

export type BookingStatus = 'confirmed' | 'cancelled';

export interface Booking {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  /** Ticket price at the moment of booking. Later price changes never affect it. */
  pricePerTicket: number;
  totalPrice: number;
  status: BookingStatus;
  bookedAt: Date;
  /** Set when the booking is cancelled. */
  cancelledAt?: Date;
}

/** Everything needed to record a new (confirmed) booking. */
export type NewBooking = Omit<Booking, 'id' | 'status' | 'cancelledAt'>;

/** The few event fields shown next to a booking. */
export interface EventSummary {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  date: Date;
}

/** A booking as shown on the "My Bookings" page. */
export interface MyBooking extends Booking {
  /** True only for a confirmed booking whose event has not started. */
  canCancel: boolean;
  /** Null if the event no longer exists. */
  event: EventSummary | null;
}