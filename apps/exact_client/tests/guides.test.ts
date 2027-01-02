import { expect, test } from 'bun:test';
import guides from '../data/guides.json';

const telugu = /[\u0C00-\u0C7F]/;

// People edit this file by hand. A repeated id hides a step, and a blank
// translation or a missing source would ship unnoticed.
test('every guide has unique ids, both languages and an https source for each step', () => {
  const problems: Array<string> = [];
  const words = (place: string, value: { en: string; te: string }) => {
    if (!value.en.trim() || telugu.test(value.en)) problems.push(`${place}: English`);
    if (!telugu.test(value.te)) problems.push(`${place}: Telugu`);
  };
  const unique = (place: string, ids: Array<string>) => {
    if (new Set(ids).size !== ids.length) problems.push(`${place}: repeated id`);
  };
  unique(
    'guides',
    guides.map((g) => g.id)
  );
  for (const g of guides) {
    words(`${g.id} title`, g.title);
    words(`${g.id} summary`, g.summary);
    words(`${g.id} source`, g.source);
    if (g.steps.length === 0) problems.push(`${g.id}: no steps`);
    unique(
      g.id,
      g.steps.map((s) => s.id)
    );
    for (const s of g.steps) {
      const place = `${g.id}/${s.id}`;
      words(`${place} title`, s.title);
      words(`${place} body`, s.body);
      unique(
        `${place} checklist`,
        s.checklist.map((c) => c.en)
      );
      s.checklist.forEach((c, i) => words(`${place} checklist ${i}`, c));
      if (s.sources.length === 0 || !s.sources.every((url) => url.startsWith('https://')))
        problems.push(`${place}: source`);
    }
  }
  expect(problems).toEqual([]);
});
