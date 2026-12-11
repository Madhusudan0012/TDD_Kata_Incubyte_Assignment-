import { RequestHandler } from 'express';
import { AppError } from '../errors';
import { AuthService } from '../services/authService';
import { Role, TokenPayload } from '../types';

declare global {
  namespace Express {
    interface Request {
      user?: TokenPayload;
    }
  }
}

/** Requires a valid `Authorization: Bearer <jwt>` header; attaches req.user. */
export function authenticate(auth: AuthService): RequestHandler {
  return (req, _res, next) => {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      throw new AppError(401, 'Authentication required');
    }
    try {
      req.user = auth.verifyToken(header.slice('Bearer '.length));
    } catch {
      throw new AppError(401, 'Invalid or expired token');
    }
    next();
  };
}

/** Use after `authenticate`. 401 if not logged in, 403 if the role isn't allowed. */
export function requireRole(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) throw new AppError(401, 'Authentication required');
    if (!roles.includes(req.user.role)) {
      throw new AppError(403, 'Forbidden: insufficient permissions');
    }
    next();
  };
}