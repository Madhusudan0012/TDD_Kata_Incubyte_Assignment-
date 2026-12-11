import express from 'express';
import request from 'supertest';
import { authenticate, requireRole } from '../src/middleware/auth';
import { errorHandler } from '../src/middleware/errorHandler';
import { UserRepository } from '../src/repositories/userRepository';
import { AuthService } from '../src/services/authService';
import { insertAdmin, testConfig, useTestDb, validUser } from './helpers';

useTestDb();

function buildGuardedApp() {
  const auth = new AuthService(new UserRepository(), testConfig);

  const app = express();
  app.get('/admin-only', authenticate(auth), requireRole('admin'), (_req, res) => {
    res.json({ ok: true });
  });
  app.use(errorHandler);
  return { app, auth };
}

describe('authenticate + requireRole middleware', () => {
  it('401 when no token is sent', async () => {
    const { app } = buildGuardedApp();
    expect((await request(app).get('/admin-only')).status).toBe(401);
  });

  it('403 when a normal user hits an admin route', async () => {
    const { app, auth } = buildGuardedApp();
    await auth.register(validUser);
    const { token } = await auth.login(validUser);

    const res = await request(app).get('/admin-only').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
  });

  it('200 when an admin hits an admin route', async () => {
    const { app, auth } = buildGuardedApp();
    const admin = await insertAdmin();
    const { token } = await auth.login(admin);

    const res = await request(app).get('/admin-only').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
  });
});