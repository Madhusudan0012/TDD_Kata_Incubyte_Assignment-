import { loadConfig } from '../src/config';

describe('loadConfig', () => {
  it('refuses to start without a JWT secret', () => {
    expect(() => loadConfig({})).toThrow('JWT_SECRET is required');
  });

  it('applies sensible defaults', () => {
    const config = loadConfig({ JWT_SECRET: 'secret' });

    expect(config).toMatchObject({
      port: 4000,
      jwtSecret: 'secret',
      jwtExpiresIn: '1h',
      bcryptRounds: 10,
      mongoUri: 'mongodb://127.0.0.1:27017/event_booking',
    });
  });

  it('reads overrides from the environment', () => {
    const config = loadConfig({
      JWT_SECRET: 'secret',
      PORT: '5000',
      JWT_EXPIRES_IN: '15m',
      BCRYPT_ROUNDS: '12',
      MONGODB_URI: 'mongodb://example.test/db',
    });

    expect(config).toMatchObject({
      port: 5000,
      jwtExpiresIn: '15m',
      bcryptRounds: 12,
      mongoUri: 'mongodb://example.test/db',
    });
  });
});