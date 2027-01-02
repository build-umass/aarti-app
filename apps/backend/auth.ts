import { createHmac, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { refuseUnless } from './refusal';

type Part = { alg?: unknown; role?: unknown; exp?: unknown };

const isPart = (value: unknown): value is Part => typeof value === 'object' && value !== null;

function decode(text: string) {
  const value: unknown = JSON.parse(Buffer.from(text, 'base64url').toString());
  return isPart(value) ? value : {};
}

/** Whether a token is one that admin_client/lib/auth.ts signed for an admin and that has not expired. */
function isAdminToken(token: string, secret: string) {
  const end = token.lastIndexOf('.');
  const signed = token.slice(0, end);
  const wanted = createHmac('sha256', secret).update(signed).digest();
  const given = Buffer.from(token.slice(end + 1), 'base64url');
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return false;

  try {
    const [header, claims, extra] = signed.split('.').map(decode);
    if (header?.alg !== 'HS256' || claims?.role !== 'admin' || extra) return false;
    return typeof claims.exp === 'number' && claims.exp > Date.now() / 1000;
  } catch {
    return false;
  }
}

/** Lets a request through only with the cookie that the admin site sets at sign-in. */
export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  const secret = process.env.JWT_SECRET;
  const token = /(?:^|;\s*)auth_token=([^;]+)/.exec(req.get('cookie') ?? '')?.[1];

  // Without a secret nobody gets in, rather than everybody.
  refuseUnless(secret && token && isAdminToken(token, secret), 401, 'Sign in as an admin first');
  next();
}
