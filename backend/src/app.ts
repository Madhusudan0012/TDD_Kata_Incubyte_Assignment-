import express from 'express';
import { Config } from './config';
import { errorHandler, notFound } from './middleware/errorHandler';
import { BookingRepository } from './repositories/bookingRepository';
import { EventRepository } from './repositories/eventRepository';
import { UserRepository } from './repositories/userRepository';
import { authRoutes } from './routes/authRoutes';
import { bookingRoutes } from './routes/bookingRoutes';
import { eventRoutes } from './routes/eventRoutes';
import { AuthService } from './services/authService';
import { BookingService } from './services/bookingService';
import { EventService } from './services/eventService';

export function createApp(config: Config) {
  const app = express();
  app.use(express.json());

  const eventRepository = new EventRepository();
  const bookingRepository = new BookingRepository();

  const auth = new AuthService(new UserRepository(), config);
  const events = new EventService(eventRepository, bookingRepository);
  const bookings = new BookingService(eventRepository, bookingRepository);

  app.use('/api/auth', authRoutes(auth));
  app.use('/api/events', eventRoutes(events, bookings, auth));
  app.use('/api/bookings', bookingRoutes(bookings, auth));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}