import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { AuthService } from '../services/authService';

export function authRoutes(auth: AuthService): Router {
  const router = Router();

  router.post('/register', async (req, res) => {
    const user = await auth.register(req.body);
    res.status(201).json({ user });
  });

  // Any account (user or admin). The response includes the role.
  router.post('/login', async (req, res) => {
    res.json(await auth.login(req.body));
  });

  // Admin-only entry point for the "Admin login" tab.
  router.post('/admin/login', async (req, res) => {
    res.json(await auth.login(req.body, { requireRole: 'admin' }));
  });

  router.get('/me', authenticate(auth), async (req, res) => {
    res.json({ user: await auth.getProfile(req.user!.userId) });
  });

  return router;
}