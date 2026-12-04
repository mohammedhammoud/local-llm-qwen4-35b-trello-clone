import type { NextFunction, Request, Response } from 'express';
import { verifySessionToken, type SessionUser } from './auth.js';
import { findUserById } from './db.js';
import { ApiError } from './errors.js';

declare global {
  namespace Express {
    interface Request {
      user?: SessionUser;
    }
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (header === undefined || !header.startsWith('Bearer ')) {
    throw new ApiError(401, 'Authentication required');
  }
  let tokenPayload: unknown;
  try {
    tokenPayload = verifySessionToken(header.slice('Bearer '.length));
  } catch {
    throw new ApiError(401, 'Invalid or expired session');
  }
  if (typeof tokenPayload !== 'number') {
    throw new ApiError(401, 'Invalid or expired session');
  }
  const user = findUserById(tokenPayload);
  if (user === undefined) {
    throw new ApiError(401, 'Account no longer exists');
  }
  req.user = { id: user.id, name: user.name, email: user.email };
  next();
}

export function currentUser(req: Request): SessionUser {
  if (req.user === undefined) {
    throw new ApiError(401, 'Authentication required');
  }
  return req.user;
}