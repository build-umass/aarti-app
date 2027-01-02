import { createHmac, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

/** Whether a token is one that admin_client/lib/auth.ts signed for an admin and that has not expired. */
export function isAdminToken(token: string, secret: string) {
  const [header, payload, signature, ...rest] = token.split('.');
  if (!header || !payload || !signature || rest.length > 0) return false;

  const wanted = createHmac('sha256', secret).update(`${header}.${payload}`).digest();
  const given = Buffer.from(signature, 'base64url');
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return false;

  try {
    const { alg } = JSON.parse(Buffer.from(header, 'base64url').toString());
    const { role, exp } = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return alg === 'HS256' && role === 'admin' && typeof exp === 'number' && exp > Date.now() / 1000;
  } catch {
    return false;
  }
}

/** Lets a request through only with the cookie that the admin site sets at sign-in. */
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const secret = process.env.JWT_SECRET;
  const token = /(?:^|;\s*)auth_token=([^;]+)/.exec(req.get('cookie') ?? '')?.[1];

  // Without a secret nobody gets in, rather than everybody.
  if (!secret || !token || !isAdminToken(token, secret)) {
    res.status(401).json({ error: 'Sign in as an admin first' });
    return;
  }
  next();
}
