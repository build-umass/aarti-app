import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { createApp } from './app';
import type { IContentVersion } from './models/ContentVersion';
import { ContentVersion } from './models/ContentVersion';
import { QuizItem } from './models/QuizItem';
import { Resource } from './models/Resource';

// MongoDB is the only part replaced. The fakes answer whole documents and ignore
// the filter of find, so a draft must not pass even when the query lets it through.
const dates = { createdAt: new Date('2026-12-01'), updatedAt: new Date('2026-12-02') };
type Answer = { version: number; resources: Array<unknown> };

let resources: Array<object>;
let quizzes: Array<object>;
let saved: IContentVersion | null;
let url: string;
let close: () => void;

beforeEach(async () => {
  resources = [
    { id: 1, topic: 'Safety', title: 'Online', content: 'Tell someone you trust.\n## Passwords\nKeep them to yourself.', isPublished: true, ...dates },
    { id: 2, topic: 'Safety', title: 'Draft', content: 'Not reviewed yet.', isPublished: false, ...dates },
    { id: 3, topic: 'Safety', title: 'Never published', content: 'Not reviewed yet.', ...dates },
    { id: 4, topic: 'Safety', title: 'Number', content: 'Call 1800-000-0000.', isPublished: true, ...dates },
  ];
  quizzes = [
    { id: 1, topic: 'Health', title: 'Water', question: 'What makes water safe?', options: ['Boiling', 'Cooling'], correctAnswer: 'Boiling', feedback: 'Boiling kills most germs.', ...dates },
    { id: 2, topic: 'Health', title: 'Broken', question: 'Which one?', options: ['One', 'Two'], correctAnswer: 'Three', feedback: 'None.', ...dates },
  ];
  saved = null;
  const find = (model: typeof Resource | typeof QuizItem, stored: () => Array<object>) =>
    mock.method(model as typeof Resource, 'find', () => ({ sort: async () => stored().map((item) => new model(item)) }));
  find(Resource, () => resources);
  find(QuizItem, () => quizzes);
  mock.method(ContentVersion, 'findById', async () => saved);
  mock.method(ContentVersion, 'updateOne', async (filter: Partial<IContentVersion>, change: any) => {
    if (saved === null) saved = { _id: 'content', ...change.$setOnInsert };
    else if (saved.hash === filter.hash) saved = { ...saved, hash: change.hash, version: change.version };
  });
  mock.method(console, 'warn', () => undefined);

  const server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/content`;
  close = () => server.close();
});

afterEach(() => {
  close();
  mock.restoreAll();
});

test('serves published, valid items and nothing else of the database', async () => {
  const { version, ...content } = (await (await fetch(url)).json()) as Answer;
  assert.equal(Number.isInteger(version), true);
  assert.deepEqual(content, {
    schema: 1,
    quizzes: [
      { id: 1, topic: 'Health', title: 'Water', question: 'What makes water safe?', options: ['Boiling', 'Cooling'], correctAnswer: 'Boiling', feedback: 'Boiling kills most germs.' },
    ],
    resources: [
      { id: '1', topic: 'Safety', title: 'Online', sections: [{ header: '', content: 'Tell someone you trust.' }, { header: 'Passwords', content: 'Keep them to yourself.' }] },
    ],
  });
});

test('answers 304 until the content changes, and a deletion raises the version', async () => {
  const first = ((await (await fetch(url)).json()) as Answer).version;
  const headers = { 'If-None-Match': `"c1-${first}"` };
  assert.equal((await fetch(url, { headers })).status, 304);

  resources.shift();
  const changed = await fetch(url, { headers });
  assert.equal(changed.status, 200);
  const next = (await changed.json()) as Answer;
  assert.equal(next.version > first, true);
  assert.deepEqual(next.resources, []);
});
