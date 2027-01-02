'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Loader2 } from 'lucide-react';
import { loadItems } from '@/lib/api';
import { KINDS } from '@/lib/content';
import type { Kind } from '@/lib/content';

function Count({ kind }: { kind: Kind }) {
  const [count, setCount] = useState<number | 'loading' | 'failed'>('loading');

  useEffect(() => {
    void loadItems(kind).then((answer) =>
      setCount(answer.kind === 'ok' ? answer.value.length : 'failed')
    );
  }, [kind]);

  if (count === 'loading') {
    return <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />;
  }
  if (count === 'failed') {
    return (
      <span className="text-lg text-muted-foreground" title="Backend endpoint not available">
        —
      </span>
    );
  }
  return count;
}

function StatCard({
  kind,
  description,
  delay,
}: {
  kind: Kind;
  description: string;
  delay: string;
}) {
  const { icon: Icon, heading, plural } = KINDS[kind];
  return (
    <div
      className={`rise ${delay} rounded-lg border bg-card p-6 shadow-sm transition-shadow hover:shadow-md`}
    >
      <div className="flex items-start justify-between">
        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-secondary text-primary">
          <Icon className="h-5 w-5" />
        </span>
        <span className="font-display text-4xl font-semibold tabular-nums tracking-tight">
          <Count kind={kind} />
        </span>
      </div>
      <h2 className="mt-4 font-display text-xl font-semibold tracking-tight">{heading}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      <Link
        href={`/${plural}`}
        className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        Manage
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  return hour < 18 ? 'Good afternoon' : 'Good evening';
}

export default function Home() {
  return (
    <div>
      <div className="rise mb-10">
        <p className="text-sm font-medium text-muted-foreground">{greeting()}</p>
        <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-primary sm:text-4xl">
          Content studio
        </h1>
        <p className="mt-2 max-w-lg text-sm leading-relaxed text-muted-foreground">
          Everything learners see in the Aarti app starts here. Keep quizzes and resources current,
          and the app picks them up on its next run.
        </p>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <StatCard
          kind="quiz"
          description="Questions, options, and feedback per topic."
          delay="rise-1"
        />
        <StatCard
          kind="resource"
          description="Supporting material for the resource library."
          delay="rise-2"
        />
      </div>

      <div className="rise rise-3 mt-10 rounded-xl border border-pink-soft bg-pink-soft/50 p-5">
        <h2 className="font-display text-base font-semibold tracking-tight">Getting started</h2>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
          <li>Pick a topic and add quiz questions with clear feedback.</li>
          <li>Publish resources learners can read from the Resources tab.</li>
          <li>Open the Aarti app to see everything live.</li>
        </ol>
      </div>
    </div>
  );
}
