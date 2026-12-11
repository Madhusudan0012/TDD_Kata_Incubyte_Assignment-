import type { SignOptions } from 'jsonwebtoken';

export interface Config {
  port: number;
  jwtSecret: string;
  jwtExpiresIn: SignOptions['expiresIn'];
  bcryptRounds: number;
  mongoUri: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  if (!env.JWT_SECRET) throw new Error('JWT_SECRET is required');
  return {
    port: Number(env.PORT ?? 4000),
    jwtSecret: env.JWT_SECRET,
    jwtExpiresIn: (env.JWT_EXPIRES_IN ?? '1h') as SignOptions['expiresIn'],
    bcryptRounds: Number(env.BCRYPT_ROUNDS ?? 10),
    mongoUri: env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/event_booking',
  };
}