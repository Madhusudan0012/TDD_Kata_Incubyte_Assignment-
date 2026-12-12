import { AppError } from '../errors';
import { BookingRepository } from '../repositories/bookingRepository';
import { EventRepository } from '../repositories/eventRepository';
import { Booking, EventSummary, MyBooking, TicketEvent } from '../types';
import { calculateTotalPrice } from '../utils/money';
import { validateBookingRequest } from '../validators/bookingValidator';

const toSummary = (event: TicketEvent): EventSummary => ({
  id: event.id,
  eventCode: event.eventCode,
  name: event.name,
  venue: event.venue,
  category: event.category,
  date: event.date,
});

/** Business rules for booking, listing and cancelling tickets. */
export class BookingService {
  /** `now` is injectable so time-dependent rules can be tested without waiting. */
  constructor(
    private readonly events: EventRepository,
    private readonly bookings: BookingRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async bookTickets(userId: string, eventId: string, input: unknown): Promise<Booking> {
    const { tickets } = validateBookingRequest(input);
    const now = this.now();

    // One atomic step: check "not started" and "enough seats", and take the seats.
    const reserved = await this.events.reserveSeats(eventId, tickets, now);
    if (!reserved) throw await this.explainFailedReservation(eventId, tickets, now);

    try {
      return await this.bookings.create({
        userId,
        eventId,
        tickets,
        // Snapshot: the price read in the same step that took the seats.
        pricePerTicket: reserved.price,
        totalPrice: calculateTotalPrice(reserved.price, tickets),
        bookedAt: now,
      });
    } catch (err) {
      // Never keep seats for a booking that was not saved.
      await this.events.releaseSeats(eventId, tickets);
      throw err;
    }
  }

  /** The user's bookings, newest first, each with a summary of its event and a canCancel flag. */
  async listMyBookings(userId: string): Promise<MyBooking[]> {
    const bookings = await this.bookings.findByUser(userId);
    const eventIds = [...new Set(bookings.map((booking) => booking.eventId))];
    const events = await this.events.findByIds(eventIds);
    const eventsById = new Map(events.map((event): [string, TicketEvent] => [event.id, event]));
    const now = this.now();

    return bookings.map((booking) => {
      const event = eventsById.get(booking.eventId);
      return {
        ...booking,
        canCancel: booking.status === 'confirmed' && !!event && event.date.getTime() > now.getTime(),
        event: event ? toSummary(event) : null,
      };
    });
  }

  /**
   * Cancels a booking. Only its owner may cancel, only before the event starts,
   * and only once. The seats go back to the event.
   */
  async cancelBooking(userId: string, bookingId: string): Promise<Booking> {
    const booking = await this.bookings.findById(bookingId);
    if (!booking) throw new AppError(404, 'Booking not found');
    if (booking.userId !== userId) throw new AppError(403, 'You can only cancel your own bookings');
    if (booking.status === 'cancelled') throw new AppError(400, 'Booking is already cancelled');

    const event = await this.events.findById(booking.eventId);
    if (!event) {
      throw new AppError(400, 'Booking can no longer be cancelled because the event no longer exists');
    }
    const now = this.now();
    if (event.date.getTime() <= now.getTime()) {
      throw new AppError(400, 'Booking can no longer be cancelled because the event has already started');
    }

    // Atomic: of two simultaneous cancel requests, only one gets past this line,
    // so the seats are returned exactly once.
    const cancelled = await this.bookings.markCancelled(booking.id, now);
    if (!cancelled) throw new AppError(400, 'Booking is already cancelled');

    try {
      await this.events.releaseSeats(booking.eventId, booking.tickets);
    } catch (err) {
      // Never leave a booking cancelled while its seats are still held.
      await this.bookings.revertCancellation(booking.id);
      throw err;
    }
    return cancelled;
  }

  /** Works out which rule stopped the booking, so the user gets a specific message. */
  private async explainFailedReservation(eventId: string, tickets: number, now: Date): Promise<AppError> {
    const event = await this.events.findById(eventId);
    if (!event) return new AppError(404, 'Event not found');
    if (event.date.getTime() <= now.getTime()) {
      return new AppError(400, 'Event has already started and can no longer be booked');
    }
    if (event.seatsAvailable === 0) return new AppError(400, 'Event is sold out');
    if (event.seatsAvailable < tickets) {
      return new AppError(
        400,
        `Only ${event.seatsAvailable} seat${event.seatsAvailable === 1 ? '' : 's'} available, but ${tickets} requested`,
      );
    }
    // Seats were freed between the failed attempt and this lookup.
    return new AppError(409, 'Seat availability changed, please try again');
  }
}