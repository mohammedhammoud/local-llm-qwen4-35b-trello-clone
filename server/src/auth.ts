import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { UserRow } from './db.js';

export interface SessionUser {
  id: number;
  name: string;
  email: string;
}

function loadJwtSecret(secretFilePath: string): string {
  const fromEnv = process.env.JWT_SECRET;
  if (fromEnv !== undefined && fromEnv.length > 0) {
    return fromEnv;
  }
  if (existsSync(secretFilePath)) {
    return readFileSync(secretFilePath, 'utf8').trim();
  }
  const generated = randomBytes(48).toString('hex');
  writeFileSync(secretFilePath, generated, { mode: 0o600 });
  return generated;
}

const dataDir = process.env.DATA_DIR ?? join(process.cwd(), 'data');
const jwtSecret = loadJwtSecret(join(dataDir, 'jwt-secret'));

const BCRYPT_ROUNDS = 10;

export function hashPassword(plain: string): string {
  return bcrypt.hashSync(plain, BCRYPT_ROUNDS);
}

export function verifyPassword(plain: string, hash: string): boolean {
  return bcrypt.compareSync(plain, hash);
}

export function signSessionToken(user: UserRow): string {
  return jwt.sign({ sub: user.id }, jwtSecret, { expiresIn: '30d' });
}

export function verifySessionToken(token: string): number | undefined {
  const payload = jwt.verify(token, jwtSecret) as jwt.JwtPayload;
  const subject = payload.sub;
  return typeof subject === 'number' ? subject : undefined;
}