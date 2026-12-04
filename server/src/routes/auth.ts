import { Router } from 'express';
import { z } from 'zod';
import { createUser, findUserByEmail, type UserRow } from '../db.js';
import { hashPassword, signSessionToken, verifyPassword } from '../auth.js';
import { ApiError, asyncHandler } from '../errors.js';
import { currentUser, requireAuth } from '../middleware.js';

const registerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  email: z.string().trim().toLowerCase().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(200),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

function publicUser(user: UserRow): { id: number; name: string; email: string } {
  return { id: user.id, name: user.name, email: user.email };
}

export const authRouter = Router();

authRouter.post(
  '/register',
  asyncHandler(async (req, res) => {
    const body = registerSchema.parse(req.body);
    if (findUserByEmail(body.email) !== undefined) {
      throw new ApiError(409, 'An account with this email already exists');
    }
    const user = createUser(body.name, body.email, hashPassword(body.password));
    res.status(201).json({ token: signSessionToken(user), user: publicUser(user) });
  })
);

authRouter.post(
  '/login',
  asyncHandler(async (req, res) => {
    const body = loginSchema.parse(req.body);
    const user = findUserByEmail(body.email);
    if (user === undefined || !verifyPassword(body.password, user.password_hash)) {
      throw new ApiError(401, 'Invalid email or password');
    }
    res.json({ token: signSessionToken(user), user: publicUser(user) });
  })
);

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json({ user: currentUser(req) });
  })
);