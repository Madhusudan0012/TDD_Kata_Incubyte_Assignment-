import express from 'express';
import { Config } from './config';
import { errorHandler, notFound } from './middleware/errorHandler';
import { UserRepository } from './repositories/userRepository';
import { authRoutes } from './routes/authRoutes';
import { AuthService } from './services/authService';

export function createApp(config: Config) {
  const app = express();
  app.use(express.json());

  const auth = new AuthService(new UserRepository(), config);
  app.use('/api/auth', authRoutes(auth));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}