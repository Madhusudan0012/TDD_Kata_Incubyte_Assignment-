import request from 'supertest';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { UserModel } from '../src/models/userModel';
import { buildTestApp, insertAdmin, testConfig, useTestDb, validUser } from './helpers';

useTestDb();

describe('POST /api/auth/register', () => {
  it('creates a user and never returns the password', async () => {
    const { app } = buildTestApp();
    const res = await request(app).post('/api/auth/register').send(validUser);

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ name: validUser.name, email: validUser.email, role: 'user' });
    expect(Types.ObjectId.isValid(res.body.user.id)).toBe(true);
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);
  });

  it('stores a hashed password, not the plain text', async () => {
    const { app } = buildTestApp();
    await request(app).post('/api/auth/register').send(validUser);

    const stored = await UserModel.findOne({ email: validUser.email });
    expect(stored!.passwordHash).not.toBe(validUser.password);
    expect(stored!.passwordHash).toMatch(/^\$2[aby]\$/);
  });

  it('ignores a role sent in the body (no privilege escalation)', async () => {
    const { app } = buildTestApp();
    const res = await request(app).post('/api/auth/register').send({ ...validUser, role: 'admin' });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('user');
  });

  it('rejects a duplicate email, case-insensitively, with 409', async () => {
    const { app } = buildTestApp();
    await request(app).post('/api/auth/register').send(validUser);
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...validUser, email: validUser.email.toUpperCase() });

    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/already registered/i);
  });

  it('handles two simultaneous registrations with the same email (one 201, one 409)', async () => {
    const { app } = buildTestApp();
    const results = await Promise.all([
      request(app).post('/api/auth/register').send(validUser),
      request(app).post('/api/auth/register').send(validUser),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await UserModel.countDocuments({ email: validUser.email })).toBe(1);
  });

  it.each([
    ['missing name', { email: 'a@b.com', password: 'Password@123' }],
    ['blank name', { name: '  ', email: 'a@b.com', password: 'Password@123' }],
    ['invalid email', { name: 'A', email: 'not-an-email', password: 'Password@123' }],
    ['missing email', { name: 'A', password: 'Password@123' }],
    ['short password', { name: 'A', email: 'a@b.com', password: 'short' }],
    ['non-string password', { name: 'A', email: 'a@b.com', password: 12345678 }],
  ])('rejects %s with 400', async (_label, body) => {
    const { app } = buildTestApp();
    const res = await request(app).post('/api/auth/register').send(body);

    expect(res.status).toBe(400);
    expect(res.body.error).toEqual(expect.any(String));
  });

  it('returns 400 for malformed JSON', async () => {
    const { app } = buildTestApp();
    const res = await request(app)
      .post('/api/auth/register')
      .set('Content-Type', 'application/json')
      .send('{"name": ');

    expect(res.status).toBe(400);
  });
});

describe('POST /api/auth/login', () => {
  it('returns a JWT and the user for valid credentials', async () => {
    const { app } = buildTestApp();
    await request(app).post('/api/auth/register').send(validUser);

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: validUser.email, password: validUser.password });

    expect(res.status).toBe(200);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({ email: validUser.email, role: 'user' });
  });

  it('embeds the user id and role in the token', async () => {
    const { app } = buildTestApp();
    await request(app).post('/api/auth/register').send(validUser);
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: validUser.email, password: validUser.password });

    const payload = jwt.verify(res.body.token, testConfig.jwtSecret) as jwt.JwtPayload;
    expect(payload.sub).toBe(res.body.user.id);
    expect(payload.role).toBe('user');
    expect(payload.exp).toBeDefined();
  });

  it('gives the same 401 for a wrong password and an unknown email', async () => {
    const { app } = buildTestApp();
    await request(app).post('/api/auth/register').send(validUser);

    const wrongPassword = await request(app)
      .post('/api/auth/login')
      .send({ email: validUser.email, password: 'WrongPass@1' });
    const unknownEmail = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'Password@123' });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body.error).toBe(unknownEmail.body.error); // no user enumeration
  });

  it('rejects missing credentials with 400', async () => {
    const { app } = buildTestApp();
    const res = await request(app).post('/api/auth/login').send({ email: validUser.email });
    expect(res.status).toBe(400);
  });

  it('lets an admin log in through the normal endpoint and returns role admin', async () => {
    const { app } = buildTestApp();
    const admin = await insertAdmin();
    const res = await request(app).post('/api/auth/login').send(admin);

    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('admin');
  });
});

describe('POST /api/auth/admin/login', () => {
  it('logs in an admin', async () => {
    const { app } = buildTestApp();
    const admin = await insertAdmin();
    const res = await request(app).post('/api/auth/admin/login').send(admin);

    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('admin');
    expect(res.body.token).toEqual(expect.any(String));
  });

  it('returns 403 for a regular user with correct credentials', async () => {
    const { app } = buildTestApp();
    await request(app).post('/api/auth/register').send(validUser);
    const res = await request(app)
      .post('/api/auth/admin/login')
      .send({ email: validUser.email, password: validUser.password });

    expect(res.status).toBe(403);
    expect(res.body.token).toBeUndefined();
  });

  it('returns 401 for a wrong admin password', async () => {
    const { app } = buildTestApp();
    const admin = await insertAdmin();
    const res = await request(app)
      .post('/api/auth/admin/login')
      .send({ email: admin.email, password: 'WrongPass@1' });

    expect(res.status).toBe(401);
  });
});

describe('GET /api/auth/me', () => {
  async function loginToken(app: any) {
    await request(app).post('/api/auth/register').send(validUser);
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: validUser.email, password: validUser.password });
    return res.body.token as string;
  }

  it('returns the current user for a valid token', async () => {
    const { app } = buildTestApp();
    const token = await loginToken(app);
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(validUser.email);
  });

  it('returns 401 without a token', async () => {
    const { app } = buildTestApp();
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
  });

  it('returns 401 for a garbage token', async () => {
    const { app } = buildTestApp();
    const res = await request(app).get('/api/auth/me').set('Authorization', 'Bearer not.a.jwt');
    expect(res.status).toBe(401);
  });

  it('returns 401 for an expired token', async () => {
    const { app } = buildTestApp();
    const expired = jwt.sign({ role: 'user' }, testConfig.jwtSecret, {
      subject: new Types.ObjectId().toString(),
      expiresIn: -10,
    });
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
  });

  it('returns 401 for a token signed with the wrong secret', async () => {
    const { app } = buildTestApp();
    const forged = jwt.sign({ role: 'admin' }, 'wrong-secret', {
      subject: new Types.ObjectId().toString(),
    });
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${forged}`);
    expect(res.status).toBe(401);
  });

  it('returns 401 for a validly signed token whose subject is not an ObjectId', async () => {
    const { app } = buildTestApp();
    const bad = jwt.sign({ role: 'user' }, testConfig.jwtSecret, { subject: '1' });
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${bad}`);
    expect(res.status).toBe(401);
  });

  it('returns 404 when the token is valid but the user no longer exists', async () => {
    const { app } = buildTestApp();
    const ghost = jwt.sign({ role: 'user' }, testConfig.jwtSecret, {
      subject: new Types.ObjectId().toString(),
    });
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${ghost}`);
    expect(res.status).toBe(404);
  });
});