import './globals.css';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Fraunces, Manrope } from 'next/font/google';
import { cookies } from 'next/headers';
import AppShell from '@/components/AppShell';
import Toaster from '@/components/Toaster';
import { AUTH_COOKIE } from '@/lib/auth';

const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-fraunces',
  axes: ['opsz', 'SOFT', 'WONK'],
});

const manrope = Manrope({ subsets: ['latin'], variable: '--font-manrope' });

export const metadata: Metadata = {
  title: 'Aarti Admin',
  description: 'Manage Aarti quizzes and learning resources',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Only decides whether to show the menu. The proxy and the backend check the token.
  const isSignedIn = Boolean((await cookies()).get(AUTH_COOKIE)?.value);

  return (
    <html lang="en" className={`${fraunces.variable} ${manrope.variable}`}>
      <body className="font-sans antialiased">
        <Toaster>
          <AppShell isSignedIn={isSignedIn}>{children}</AppShell>
        </Toaster>
      </body>
    </html>
  );
}
