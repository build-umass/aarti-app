'use client';

import { useTransition } from 'react';
import type { ReactNode } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { unstable_rethrow, usePathname } from 'next/navigation';
import { BookOpen, HelpCircle, LayoutDashboard, LogOut } from 'lucide-react';
import { signOut } from '@/app/actions';
import { Button } from '@/components/ui';

const NAV = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/quizzes', label: 'Quizzes', icon: HelpCircle },
  { href: '/resources', label: 'Resources', icon: BookOpen },
];

function BrandMark() {
  return (
    <Link href="/" className="flex items-center gap-3 md:px-2">
      <Image
        src="/aarti-logo.png"
        alt="Aarti"
        width={120}
        height={68}
        priority
        className="h-10 w-auto"
      />
      <span className="block text-[11px] font-medium uppercase tracking-[0.14em] text-primary-foreground/60">
        Admin
      </span>
    </Link>
  );
}

/** Links with icons only, and from `md` up with their names. `children` go after them. */
function Nav({ children }: { children?: ReactNode }) {
  const pathname = usePathname();
  return (
    <nav
      className="flex items-center gap-1 md:mt-10 md:flex-col md:items-stretch"
      aria-label="Main"
    >
      {NAV.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={pathname === href ? 'page' : undefined}
          className={`rounded-lg p-2 transition-colors md:flex md:items-center md:gap-3 md:px-3 md:text-sm md:font-medium ${
            pathname === href
              ? 'bg-pink text-primary-foreground md:shadow-sm'
              : 'text-primary-foreground/70 hover:bg-primary-foreground/10 md:hover:text-primary-foreground'
          }`}
        >
          <Icon className="h-4 w-4" />
          <span className="sr-only md:not-sr-only">{label}</span>
        </Link>
      ))}
      {children}
    </nav>
  );
}

function SignOut() {
  const [isPending, startTransition] = useTransition();
  return (
    <Button
      look="ghost"
      size="icon"
      // Next redirects by throwing. After any other error the button can be pressed again.
      onClick={() => startTransition(() => signOut().catch(unstable_rethrow))}
      disabled={isPending}
      className="text-primary-foreground/70 md:w-full md:justify-start md:gap-3 md:px-3 md:hover:bg-primary-foreground/10 md:hover:text-primary-foreground"
    >
      <LogOut className="h-4 w-4" />
      <span className="sr-only md:not-sr-only">{isPending ? 'Signing out…' : 'Sign out'}</span>
    </Button>
  );
}

export default function AppShell({
  isSignedIn,
  children,
}: {
  isSignedIn: boolean;
  children: ReactNode;
}) {
  if (usePathname() === '/signin') return children;

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col bg-primary px-4 py-6 md:flex">
        <BrandMark />
        {isSignedIn && (
          <>
            <Nav />
            <div className="mt-auto pt-6">
              <SignOut />
            </div>
          </>
        )}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-primary-foreground/10 bg-primary px-4 py-3 md:hidden">
          <BrandMark />
          {isSignedIn && (
            <Nav>
              <SignOut />
            </Nav>
          )}
        </header>

        <main className="min-w-0 flex-1 px-5 py-8 md:px-10 md:py-10">
          <div className="mx-auto w-full max-w-5xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
