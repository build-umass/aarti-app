'use server';

import bcrypt from 'bcrypt';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AUTH_COOKIE, SESSION_SECONDS, signAdminToken } from '@/lib/auth';

async function setAuthCookie(value: string, maxAge: number) {
  const store = await cookies();
  store.set(AUTH_COOKIE, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    sameSite: 'strict',
    maxAge,
  });
}

/** Opens the quizzes page, or answers with what went wrong. */
export async function signIn(form: FormData) {
  const hash = process.env.ADMIN_PASSWORD_HASH?.trim();
  if (!hash) {
    console.error('ADMIN_PASSWORD_HASH environment variable is not set or is empty!');
    return 'Server configuration error: Password hash missing or empty.';
  }
  const password = form.get('password');
  if (typeof password !== 'string' || !password) return 'Password is required.';
  if (!(await bcrypt.compare(password, hash))) {
    console.warn('Login attempt failed: Invalid password');
    return 'Invalid password';
  }
  await setAuthCookie(await signAdminToken(), SESSION_SECONDS);
  redirect('/quizzes');
}

export async function signOut() {
  await setAuthCookie('', 0);
  redirect('/signin');
}
