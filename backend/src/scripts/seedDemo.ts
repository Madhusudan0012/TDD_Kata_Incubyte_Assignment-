/**
 * Fills the database with demo data so the app looks alive: demo users, a spread of events,
 * and bookings (including a cancelled one and one for an event that already happened).
 *
 *   npm run seed:demo             create the demo data (does nothing if it already exists)
 *   npm run seed:demo -- --reset  delete the demo data, then create it again
 *   npm run seed:demo -- --clean  delete the demo data only
 *
 * Everything goes through the real services, so the booking rules, seat counts and prices are
 * exactly what the API would produce. Demo records are easy to spot and remove:
 * users end in @demo.eventful.test and event codes start with DEMO-.
 */
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { Types } from 'mongoose';
import { loadConfig } from '../config';
import { connectDb, disconnectDb } from '../db';
import { BookingModel } from '../models/bookingModel';
import { EventModel } from '../models/eventModel';
import { UserModel } from '../models/userModel';
import { BookingRepository } from '../repositories/bookingRepository';
import { EventRepository } from '../repositories/eventRepository';
import { UserRepository } from '../repositories/userRepository';
import { BookingService } from '../services/bookingService';
import { EventService } from '../services/eventService';
import { Booking, TicketEvent, User } from '../types';

const DEMO_PASSWORD = 'Demo@12345';
const EMAIL_DOMAIN = 'demo.eventful.test';
const DEMO_EMAIL = /@demo\.eventful\.test$/;
const DEMO_CODE = /^DEMO-/;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const emailOf = (key: string) => `demo.${key}@${EMAIL_DOMAIN}`;

const DEMO_USERS = [
  { key: 'asha', name: 'Asha Rao' },
  { key: 'ravi', name: 'Ravi Kumar' },
  { key: 'meera', name: 'Meera Iyer' },
  { key: 'kabir', name: 'Kabir Singh' },
  { key: 'zoya', name: 'Zoya Khan' },
];

interface DemoEvent {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  daysFromNow: number;
  utcHour: number;
  utcMinute: number;
  price: number;
  seats: number;
}

// Times are in UTC (13:30 UTC is 7:00 pm in India).
const DEMO_EVENTS: DemoEvent[] = [
  { eventCode: 'DEMO-CON-01', name: 'Midnight Indie Rock Night', venue: 'Phoenix Arena, Mumbai', category: 'concert', daysFromNow: 4, utcHour: 13, utcMinute: 30, price: 999, seats: 120 },
  { eventCode: 'DEMO-CON-02', name: 'Sufi Sunday Live', venue: 'Heritage Lawn, Jaipur', category: 'concert', daysFromNow: 9, utcHour: 12, utcMinute: 30, price: 599, seats: 80 },
  { eventCode: 'DEMO-CON-03', name: 'Electronic Dreams Festival', venue: 'Grand Ground, Bengaluru', category: 'concert', daysFromNow: 21, utcHour: 11, utcMinute: 0, price: 2499, seats: 12 },
  { eventCode: 'DEMO-CNF-01', name: 'Tech Summit India 2027', venue: 'Convention Centre, Hyderabad', category: 'conference', daysFromNow: 14, utcHour: 3, utcMinute: 30, price: 4999, seats: 200 },
  { eventCode: 'DEMO-CNF-02', name: 'Product Leaders Meetup', venue: 'Innovation Hub, Pune', category: 'conference', daysFromNow: 6, utcHour: 12, utcMinute: 0, price: 0, seats: 60 },
  { eventCode: 'DEMO-CNF-03', name: 'AI in Practice Workshop', venue: 'Tech Park Auditorium, Gurugram', category: 'conference', daysFromNow: 30, utcHour: 4, utcMinute: 0, price: 1499, seats: 30 },
  { eventCode: 'DEMO-SPT-01', name: 'City Marathon 10K', venue: 'Marine Drive, Mumbai', category: 'sports', daysFromNow: 17, utcHour: 0, utcMinute: 30, price: 499, seats: 500 },
  { eventCode: 'DEMO-SPT-02', name: 'Premier Futsal Finals', venue: 'Indoor Stadium, Delhi', category: 'sports', daysFromNow: 11, utcHour: 13, utcMinute: 0, price: 799, seats: 6 },
  { eventCode: 'DEMO-SPT-03', name: 'Weekend Cricket Carnival', venue: 'Riverside Ground, Kolkata', category: 'sports', daysFromNow: 25, utcHour: 5, utcMinute: 30, price: 350, seats: 150 },
  { eventCode: 'DEMO-THR-01', name: 'Shakespeare in the Park', venue: 'Open Air Theatre, Chandigarh', category: 'theatre', daysFromNow: 8, utcHour: 13, utcMinute: 30, price: 450, seats: 90 },
  { eventCode: 'DEMO-THR-02', name: 'Stand-up Comedy Special', venue: 'Laugh Hall, Delhi', category: 'theatre', daysFromNow: 3, utcHour: 14, utcMinute: 0, price: 699, seats: 8 },
  { eventCode: 'DEMO-THR-03', name: 'Classical Dance Evening', venue: 'Kala Mandir, Chennai', category: 'theatre', daysFromNow: 40, utcHour: 13, utcMinute: 0, price: 1200, seats: 70 },
];

/** [user, event code, tickets]. Seat counts are chosen so the list shows a sold-out and two low-stock events. */
const DEMO_BOOKINGS: Array<[string, string, number]> = [
  ['asha', 'DEMO-CON-01', 2],
  ['asha', 'DEMO-CNF-01', 1],
  ['asha', 'DEMO-THR-01', 4],
  ['asha', 'DEMO-SPT-02', 2],
  ['asha', 'DEMO-CON-03', 1],
  ['ravi', 'DEMO-CON-01', 3],
  ['ravi', 'DEMO-SPT-02', 2],
  ['ravi', 'DEMO-THR-02', 3],
  ['ravi', 'DEMO-CNF-02', 2],
  ['ravi', 'DEMO-SPT-01', 1],
  ['meera', 'DEMO-SPT-02', 2], // fills the last seats: the Futsal Finals are now sold out
  ['meera', 'DEMO-THR-02', 4], // leaves 1 seat for the comedy special
  ['meera', 'DEMO-CON-03', 2],
  ['meera', 'DEMO-CNF-01', 2],
  ['kabir', 'DEMO-CON-03', 4],
  ['kabir', 'DEMO-SPT-01', 2],
  ['kabir', 'DEMO-CNF-01', 2],
  ['kabir', 'DEMO-THR-01', 2],
  ['zoya', 'DEMO-CON-02', 2],
  ['zoya', 'DEMO-CNF-03', 2],
  ['zoya', 'DEMO-THR-03', 2],
  ['zoya', 'DEMO-CON-03', 3], // leaves 2 seats for the Electronic Dreams Festival
  ['zoya', 'DEMO-SPT-03', 4],
];

function startsIn(days: number, utcHour: number, utcMinute: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  date.setUTCHours(utcHour, utcMinute, 0, 0);
  return date.toISOString();
}

function mustGet<T>(map: Map<string, T>, key: string): T {
  const value = map.get(key);
  if (!value) throw new Error(`Demo data plan refers to "${key}", which was not created`);
  return value;
}

async function clearDemoData(): Promise<void> {
  const users = await UserModel.find({ email: DEMO_EMAIL }).select('_id');
  const events = await EventModel.find({ eventCode: DEMO_CODE }).select('_id');
  await BookingModel.deleteMany({
    $or: [
      { user: { $in: users.map((user) => user._id) } },
      { event: { $in: events.map((event) => event._id) } },
    ],
  });
  await EventModel.deleteMany({ eventCode: DEMO_CODE });
  await UserModel.deleteMany({ email: DEMO_EMAIL });
}

async function createDemoData(bcryptRounds: number): Promise<void> {
  const eventRepository = new EventRepository();
  const bookingRepository = new BookingRepository();
  const userRepository = new UserRepository();
  const eventService = new EventService(eventRepository, bookingRepository);
  const bookingService = new BookingService(eventRepository, bookingRepository);

  console.log('Creating demo users...');
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, bcryptRounds);
  const users = new Map<string, User>();
  for (const { key, name } of DEMO_USERS) {
    users.set(key, await userRepository.create({ name, email: emailOf(key), passwordHash, role: 'user' }));
  }

  console.log('Creating demo events...');
  const events = new Map<string, TicketEvent>();
  for (const demo of DEMO_EVENTS) {
    const event = await eventService.createEvent({
      eventCode: demo.eventCode,
      name: demo.name,
      venue: demo.venue,
      category: demo.category,
      date: startsIn(demo.daysFromNow, demo.utcHour, demo.utcMinute),
      price: demo.price,
      seatsAvailable: demo.seats,
    });
    events.set(event.eventCode, event);
  }

  console.log('Creating demo bookings...');
  const made = new Map<string, Booking>();
  let index = 0;
  for (const [userKey, eventCode, tickets] of DEMO_BOOKINGS) {
    const user = mustGet(users, userKey);
    const event = mustGet(events, eventCode);
    const booking = await bookingService.bookTickets(user.id, event.id, { tickets });
    // Spread the booking times over the last few days so "My bookings" looks lived-in.
    const hoursAgo = 2 + ((index++ * 37) % 150);
    await BookingModel.updateOne({ _id: booking.id }, { bookedAt: new Date(Date.now() - hoursAgo * HOUR) });
    made.set(`${userKey}:${eventCode}`, booking);
  }

  // One cancelled booking (cancelled through the real cancel rules, so the seats go back).
  const toCancel = mustGet(made, 'ravi:DEMO-CNF-02');
  await bookingService.cancelBooking(mustGet(users, 'ravi').id, toCancel.id);

  // One event that already happened, with confirmed bookings: shows "can no longer be cancelled".
  // It is inserted directly, because the API (rightly) refuses to create or book past events.
  const past = await EventModel.create({
    eventCode: 'DEMO-OLD-01',
    name: 'New Year Jazz Night',
    venue: 'Blue Room, Goa',
    category: 'concert',
    date: new Date(Date.now() - 10 * DAY),
    price: 899,
    seatsAvailable: 46, // 50 seats, 4 sold
  });
  for (const [userKey, tickets] of [['asha', 2], ['zoya', 2]] as Array<[string, number]>) {
    await BookingModel.create({
      user: new Types.ObjectId(mustGet(users, userKey).id),
      event: past._id,
      tickets,
      pricePerTicket: 899,
      totalPrice: 899 * tickets,
      status: 'confirmed',
      bookedAt: new Date(Date.now() - 20 * DAY),
    });
  }
}

async function printSummary(): Promise<void> {
  const upcoming = (await new EventRepository().findUpcoming(new Date())).filter((event) =>
    DEMO_CODE.test(event.eventCode),
  );
  console.log('\nDemo events (seats left after the demo bookings):');
  for (const event of upcoming) {
    const left = event.seatsAvailable === 0 ? 'SOLD OUT' : `${event.seatsAvailable} left`;
    console.log(`  ${event.eventCode.padEnd(12)} ${event.name.padEnd(30)} ${left}`);
  }
  console.log('\nDemo user logins (password for all: ' + DEMO_PASSWORD + '):');
  for (const { key, name } of DEMO_USERS) console.log(`  ${emailOf(key).padEnd(34)} ${name}`);
  console.log('\nAdmin: use the account from "npm run seed:admin".');
  console.log('Remove all demo data later with: npm run seed:demo -- --clean');
}

async function main(): Promise<void> {
  const args = new Set(process.argv.slice(2));
  const config = loadConfig();
  await connectDb(config.mongoUri);

  try {
    if (args.has('--clean')) {
      await clearDemoData();
      console.log('Demo data removed.');
      return;
    }
    if (args.has('--reset')) {
      await clearDemoData();
    } else if (await EventModel.exists({ eventCode: DEMO_CODE })) {
      console.log('Demo data already exists. Run with --reset to recreate it, or --clean to remove it.');
      return;
    }
    await createDemoData(config.bcryptRounds);
    await printSummary();
  } finally {
    await disconnectDb();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});