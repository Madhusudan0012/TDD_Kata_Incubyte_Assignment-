import { AppError } from '../errors';
import { BookingRepository } from '../repositories/bookingRepository';
import { EventRepository } from '../repositories/eventRepository';
import { Booking } from '../types';
import { calculateTotalPrice } from '../utils/money';
import { validateBookingRequest } from '../validators/bookingValidator';

/** Business rules for booking tickets. */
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