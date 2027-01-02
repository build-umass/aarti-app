import assert from 'node:assert/strict';
import type { TestContext } from 'node:test';
import { test } from 'node:test';
import type { StoredVersion } from './models';
import { ContentVersion, QuizItem, Resource } from './models';
import { serve } from './test-server';

const dates = { createdAt: new Date('2026-12-01'), updatedAt: new Date('2026-12-02') };
const resources = [
  {
    id: 1,
    topic: 'Safety',
    title: 'Online',
    content: 'Tell someone you trust.\n## Passwords\nKeep them to yourself.',
    isPublished: true,
    ...dates,
  },
  {
    id: 2,
    topic: 'Safety',
    title: 'Draft',
    content: 'Not reviewed yet.',
    isPublished: false,
    ...dates,
  },
  { id: 3, topic: 'Safety', title: 'Never published', content: 'Not reviewed yet.', ...dates },
  {
    id: 4,
    topic: 'Safety',
    title: 'Number',
    content: 'Call 1800-000-0000.',
    isPublished: true,
    ...dates,
  },
];
const water = {
  id: 1,
  topic: 'Health',
  title: 'Water',
  question: 'What makes water safe?',
  options: ['Boiling', 'Cooling'],
  correctAnswer: 'Boiling',
  feedback: 'Boiling kills most germs.',
};
const quizzes = [
  { ...water, ...dates },
  {
    id: 2,
    topic: 'Health',
    title: 'Broken',
    question: 'Which one?',
    options: ['One', 'Two'],
    correctAnswer: 'Three',
    feedback: 'None.',
    ...dates,
  },
];

type Change = { hash: string; version: number; $setOnInsert?: Omit<StoredVersion, '_id'> };

// MongoDB is the only part replaced. The fakes answer whole documents and ignore
// the filter of find, so a draft must not pass even when the query lets it through.
async function serveContent(t: TestContext, stored: { resources: Array<object> }) {
  let saved: StoredVersion | null = null;
  t.mock.method(Resource, 'find', () => ({
    sort: async () => stored.resources.map((item) => new Resource(item)),
  }));
  t.mock.method(QuizItem, 'find', () => ({
    sort: async () => quizzes.map((item) => new QuizItem(item)),
  }));
  t.mock.method(ContentVersion, 'findById', async () => saved);
  t.mock.method(
    ContentVersion,
    'updateOne',
    async (filter: Partial<StoredVersion>, change: Change) => {
      if (saved === null) saved = { _id: 'content', hash: '', version: 0, ...change.$setOnInsert };
      else if (saved.hash === filter.hash)
        saved = { ...saved, hash: change.hash, version: change.version };
    }
  );
  t.mock.method(console, 'warn', () => undefined);
  return `${await serve(t)}/content`;
}

/** The version in the tag of an answer, which must also be the one in its body. */
const versionOf = (response: Response) =>
  Number(/^"c1-(\d+)"$/.exec(response.headers.get('etag') ?? '')?.[1]);

void test('serves published, valid items and nothing else of the database', async (t) => {
  const response = await fetch(await serveContent(t, { resources }));
  const version = versionOf(response);
  assert.equal(Number.isInteger(version), true);
  assert.deepEqual(await response.json(), {
    schema: 1,
    version,
    quizzes: [water],
    resources: [
      {
        id: '1',
        topic: 'Safety',
        title: 'Online',
        sections: [
          { header: '', content: 'Tell someone you trust.' },
          { header: 'Passwords', content: 'Keep them to yourself.' },
        ],
      },
    ],
  });
});

void test('answers 304 until the content changes, and a deletion raises the version', async (t) => {
  const stored = { resources };
  const url = await serveContent(t, stored);
  const first = versionOf(await fetch(url));
  const headers = { 'If-None-Match': `"c1-${first}"` };
  assert.equal((await fetch(url, { headers })).status, 304);

  stored.resources = resources.slice(1);
  const changed = await fetch(url, { headers });
  assert.equal(changed.status, 200);
  const version = versionOf(changed);
  assert.equal(version > first, true);
  assert.deepEqual(await changed.json(), { schema: 1, version, quizzes: [water], resources: [] });
});
