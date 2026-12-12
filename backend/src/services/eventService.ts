import { AppError } from '../errors';
import { BookingRepository } from '../repositories/bookingRepository';
import { EventRepository } from '../repositories/eventRepository';
import { TicketEvent } from '../types';
import { isDuplicateKeyError } from '../utils/mongoErrors';
import {
  validateEventUpdate,
  validateNewEvent,
  validateSearchQuery,
} from '../validators/eventValidator';
import { validateAddSeatsRequest } from '../validators/seatsValidator';

const duplicateCode = (eventCode: string) => new AppError(409, `Event code ${eventCode} already exists`);
const eventNotFound = () => new AppError(404, 'Event not found');

/** Business rules for events: admin management, plus listing and searching for everyone. */
export class EventService {
  /** `now` is injectable so time-dependent rules can be tested without waiting. */
  constructor(
    private readonly events: EventRepository,
    private readonly bookings: BookingRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** All events that have not started yet, soonest first. */
  async listUpcoming(): Promise<TicketEvent[]> {
    return this.events.findUpcoming(this.now());
  }

  /** Upcoming events narrowed by the query-string filters. */
  async searchUpcoming(query: unknown): Promise<TicketEvent[]> {
    const filter = validateSearchQuery(query);
    return this.events.findUpcoming(this.now(), filter);
  }

  async createEvent(input: unknown): Promise<TicketEvent> {
    const data = validateNewEvent(input);
    this.assertInFuture(data.date);

    if (await this.events.findByCode(data.eventCode)) throw duplicateCode(data.eventCode);

    try {
      return await this.events.create(data);
    } catch (err) {
      // Two simultaneous requests can both pass the check above; the unique index stops the loser.
      if (isDuplicateKeyError(err)) throw duplicateCode(data.eventCode);
      throw err;
    }
  }

  async updateEvent(id: string, input: unknown): Promise<TicketEvent> {
    const patch = validateEventUpdate(input);

    const existing = await this.events.findById(id);
    if (!existing) throw eventNotFound();

    // Only a real date change must be in the future, so an event that already started
    // can still have its name, venue, etc. corrected.
    if (patch.date && patch.date.getTime() !== existing.date.getTime()) {
      this.assertInFuture(patch.date);
    }

    // An event may keep its own code; only a clash with a different event is an error.
    if (patch.eventCode && patch.eventCode !== existing.eventCode) {
      const clash = await this.events.findByCode(patch.eventCode);
      if (clash && clash.id !== existing.id) throw duplicateCode(patch.eventCode);
    }

    let updated: TicketEvent | undefined;
    try {
      updated = await this.events.update(id, patch);
    } catch (err) {
      if (isDuplicateKeyError(err) && patch.eventCode) throw duplicateCode(patch.eventCode);
      throw err;
    }

    if (!updated) throw eventNotFound(); // deleted by someone else in the meantime
    return updated;
  }

  /**
   * Deletes an event. An upcoming event that still has confirmed bookings cannot be deleted,
   * because customers hold tickets for it. Once an event has started, or all its bookings
   * are cancelled, it can be removed.
   */
  async deleteEvent(id: string): Promise<void> {
    const event = await this.events.findById(id);
    if (!event) throw eventNotFound();

    const hasStarted = event.date.getTime() <= this.now().getTime();
    if (!hasStarted && (await this.bookings.hasConfirmedBookings(event.id))) {
      throw new AppError(409, 'Cannot delete an event that has confirmed bookings');
    }

    const deleted = await this.events.delete(id);
    if (!deleted) throw eventNotFound();
  }

  /** Adds seats to an event (admin only). Seats are added atomically. */
  async addSeats(id: string, input: unknown): Promise<TicketEvent> {
    const { seats } = validateAddSeatsRequest(input);
    const updated = await this.events.addSeats(id, seats);
    if (!updated) throw eventNotFound();
    return updated;
  }

  private assertInFuture(date: Date): void {
    if (date.getTime() <= this.now().getTime()) {
      throw new AppError(400, 'date must be in the future');
    }
  }
}