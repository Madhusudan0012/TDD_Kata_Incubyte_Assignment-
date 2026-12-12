import express from 'express';
import { Config } from './config';
import { errorHandler, notFound } from './middleware/errorHandler';
import { BookingRepository } from './repositories/bookingRepository';
import { EventRepository } from './repositories/eventRepository';
import { UserRepository } from './repositories/userRepository';
import { authRoutes } from './routes/authRoutes';
import { eventRoutes } from './routes/eventRoutes';
import { AuthService } from './services/authService';
import { BookingService } from './services/bookingService';
import { EventService } from './services/eventService';

export function createApp(config: Config) {
  const app = express();
  app.use(express.json());

  const eventRepository = new EventRepository();
  const auth = new AuthService(new UserRepository(), config);
  const events = new EventService(eventRepository);
  const bookings = new BookingService(eventRepository, new BookingRepository());

  app.use('/api/auth', authRoutes(auth));
  app.use('/api/events', eventRoutes(events, bookings, auth));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}