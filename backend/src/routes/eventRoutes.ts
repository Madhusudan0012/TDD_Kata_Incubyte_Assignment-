import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth';
import { AuthService } from '../services/authService';
import { EventService } from '../services/eventService';

export function eventRoutes(events: EventService, auth: AuthService): Router {
  const router = Router();

  // Every events endpoint requires a logged-in user.
  router.use(authenticate(auth));

  // Any logged-in user: browse and search upcoming events.
  router.get('/', async (_req, res) => {
    res.json({ events: await events.listUpcoming() });
  });

  router.get('/search', async (req, res) => {
    res.json({ events: await events.searchUpcoming(req.query) });
  });

  // Admin only: manage events.
  router.post('/', requireRole('admin'), async (req, res) => {
    const event = await events.createEvent(req.body);
    res.status(201).json({ event });
  });

  router.put('/:id', requireRole('admin'), async (req, res) => {
    const event = await events.updateEvent(String(req.params.id), req.body);
    res.json({ event });
  });

  router.delete('/:id', requireRole('admin'), async (req, res) => {
    await events.deleteEvent(String(req.params.id));
    res.status(204).send();
  });

  return router;
}