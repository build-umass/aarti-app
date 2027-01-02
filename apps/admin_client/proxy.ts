import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { AUTH_COOKIE, isAdminToken } from '@/lib/auth';

export const config = { matcher: ['/quizzes/:path*', '/resources/:path*'] };

export async function proxy(request: NextRequest) {
  const token = request.cookies.get(AUTH_COOKIE)?.value;
  if (token && (await isAdminToken(token))) return NextResponse.next();

  const url = request.nextUrl.clone();
  url.pathname = '/signin';
  const response = NextResponse.redirect(url);
  response.cookies.delete(AUTH_COOKIE);
  return response;
}
