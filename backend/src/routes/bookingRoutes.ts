import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { AuthService } from '../services/authService';
import { BookingService } from '../services/bookingService';

export function bookingRoutes(bookings: BookingService, auth: AuthService): Router {
  const router = Router();

  // Every bookings endpoint requires a logged-in user.
  router.use(authenticate(auth));

  // The logged-in user's own bookings.
  router.get('/me', async (req, res) => {
    res.json({ bookings: await bookings.listMyBookings(req.user!.userId) });
  });

  // Cancel a booking (owner only, before the event starts).
  router.post('/:id/cancel', async (req, res) => {
    const booking = await bookings.cancelBooking(req.user!.userId, String(req.params.id));
    res.json({ booking });
  });

  return router;
}