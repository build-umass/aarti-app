import type { Item, Kind } from '@/lib/content';

const API_BASE_URL = 'http://localhost:3002';

/** `reason` is what the backend says is wrong with a request, in words for its sender, or empty. */
type Answer<T> = { kind: 'ok'; value: T } | { kind: 'failed'; reason: string };

/** An answer from the server. Nothing is known about its fields until they are parsed. */
interface Wire {
  id?: unknown;
  topic?: unknown;
  title?: unknown;
  question?: unknown;
  options?: unknown;
  correctAnswer?: unknown;
  feedback?: unknown;
  content?: unknown;
  isPublished?: unknown;
  error?: unknown;
}

const isWire = (data: unknown): data is Wire => typeof data === 'object' && data !== null;

const text = (value: unknown) => (typeof value === 'string' ? value : '');

/** Keeps only the fields that an admin can edit, so that database fields are not sent back. */
function parseItem(kind: Kind, data: unknown): Item {
  if (!isWire(data)) throw new TypeError(`The server did not send a ${kind}`);
  const common = { id: Number(data.id), topic: text(data.topic), title: text(data.title) };
  if (kind === 'resource') {
    const isPublished = data.isPublished === true;
    return { kind, ...common, content: text(data.content), isPublished };
  }
  return {
    kind,
    ...common,
    question: text(data.question),
    options: Array.isArray(data.options) ? data.options.map(text) : [],
    correctAnswer: text(data.correctAnswer),
    feedback: text(data.feedback),
  };
}

function parseList(kind: Kind, data: unknown) {
  if (!Array.isArray(data)) throw new TypeError(`The server did not send a list of ${kind} items`);
  return data.map((item) => parseItem(kind, item));
}

/** Calls the backend with the sign-in cookie, and never throws. */
async function call<T>(
  path: string,
  init: RequestInit,
  parse: (data: unknown) => T
): Promise<Answer<T>> {
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, { credentials: 'include', ...init });
    const data: unknown = await response.json();
    if (response.ok) return { kind: 'ok', value: parse(data) };
    console.error(`${path} answered ${response.status}:`, data);
    const reason = response.status === 400 && isWire(data) ? text(data.error) : '';
    return { kind: 'failed', reason };
  } catch (error) {
    console.error(`Error calling ${path}:`, error);
    return { kind: 'failed', reason: '' };
  }
}

export const loadItems = (kind: Kind) => call(`/${kind}`, {}, (data) => parseList(kind, data));

/** Sends a request about one item. Every such request answers with that item. */
export const sendItem = (kind: Kind, path: string, init: RequestInit) =>
  call(`/${kind}${path}`, init, (data) => parseItem(kind, data));
