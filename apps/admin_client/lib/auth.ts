import { jwtVerify, SignJWT } from 'jose';

const secret = process.env.JWT_SECRET;
if (!secret) throw new Error('JWT_SECRET environment variable is not set!');

const key = new TextEncoder().encode(secret);

export const AUTH_COOKIE = 'auth_token';
/** How long a sign-in lasts, in seconds: the life of both the token and its cookie. */
export const SESSION_SECONDS = 60 * 60;

// The backend checks the same token in apps/backend/auth.ts: keep the algorithm, role and exp in step.
export const signAdminToken = () =>
  new SignJWT({ role: 'admin' })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject('admin_user')
    .setIssuedAt()
    .setExpirationTime(`${SESSION_SECONDS}s`)
    .sign(key);

export async function isAdminToken(token: string) {
  try {
    const { payload } = await jwtVerify(token, key, {
      algorithms: ['HS256'],
      requiredClaims: ['sub'],
    });
    return payload.role === 'admin';
  } catch {
    return false;
  }
}
