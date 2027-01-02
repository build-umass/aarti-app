import { createHash } from 'node:crypto';
import type { StoredQuiz, StoredResource, StoredVersion } from './models';
import { ContentVersion, QuizItem, Resource } from './models';

// The app refuses a whole download when one part of it is wrong, so an item that
// breaks a rule is left out here and named in the log. Keep the limits in step
// with apps/exact_client/updates.ts.
const SCHEMA = 1;
const MAX_ITEMS = 64;
const MAX_LENGTH = 60_000;
// The app's own filters use these names.
const RESERVED_TOPICS = new Set(['All', 'Bookmarked']);

const DIGIT = String.raw`[0-9\u0966-\u096f\u0c66-\u0c6f\uff10-\uff19]`;
const PHONE = new RegExp(`${DIGIT}(?:[ \\t\\u00a0().\\-\\u2010-\\u2015]{0,3}${DIGIT}){6,}`);
const YEARS = /\b(?:19|20)\d\d ?[-\u2010-\u2015] ?(?:19|20)\d\d\b/g;
const LINK = /https?:|www\.|tel:|sms:|mailto:/i;
// Control characters other than tab and newline, and marks that reorder text.
const HIDDEN = /(?![\t\n])\p{Cc}|[\u202a-\u202e\u2066-\u2069]/u;

const fits = (text: string, max: number) =>
  text.trim() !== '' &&
  text.length <= max &&
  !HIDDEN.test(text) &&
  !LINK.test(text) &&
  !PHONE.test(text.replaceAll(YEARS, ''));

const unique = (values: Array<string>) => new Set(values).size === values.length;

function leaveOut(kind: string, id: number) {
  console.warn(`GET /content leaves out ${kind} ${id}: the app would refuse it`);
  return [];
}

// A line that starts with "## " opens a section. Text before the first one, or
// all of it when there is none, has no header.
function toSections(content: string) {
  const [intro = '', ...parts] = `\n${content.replaceAll(/\r\n?/g, '\n')}`.split('\n## ');
  const sections = parts.map((part) => {
    const [header = '', ...lines] = part.split('\n');
    return { header: header.trim(), content: lines.join('\n').trim() };
  });
  return intro.trim() === '' ? sections : [{ header: '', content: intro.trim() }, ...sections];
}

function toResource({ id, topic, title, content }: StoredResource) {
  const sections = toSections(content ?? '');
  const valid =
    fits(topic, 200) &&
    fits(title, 200) &&
    sections.length >= 1 &&
    sections.length <= 16 &&
    sections.every((s) => (s.header === '' || fits(s.header, 200)) && fits(s.content, 6000)) &&
    unique(sections.map((s) => s.header));
  return valid ? [{ id: String(id), topic, title, sections }] : leaveOut('resource', id);
}

function toQuiz({ id, topic, title, question, options, correctAnswer, feedback }: StoredQuiz) {
  const limits: Array<[string, number]> = [
    [topic, 60],
    [title, 200],
    [question, 1000],
    [feedback, 2000],
  ];
  const valid =
    id >= 1 &&
    !RESERVED_TOPICS.has(topic) &&
    limits.every(([text, max]) => fits(text, max)) &&
    options.length >= 2 &&
    options.length <= 6 &&
    options.every((option) => fits(option, 300)) &&
    unique(options) &&
    options.includes(correctAnswer);
  return valid
    ? [{ id, topic, title, question, options, correctAnswer, feedback }]
    : leaveOut('quiz', id);
}

/** What the app may read: published resources and quizzes, without drafts or database fields. */
function publicContent(resources: Array<StoredResource>, quizItems: Array<StoredQuiz>) {
  const content = {
    quizzes: quizItems.flatMap(toQuiz),
    resources: resources.filter((resource) => resource.isPublished).flatMap(toResource),
  };
  const tooLarge =
    content.quizzes.length > MAX_ITEMS ||
    content.resources.length > MAX_ITEMS ||
    JSON.stringify(content).length > MAX_LENGTH - 100;
  if (tooLarge) throw new Error('The published content is larger than the app accepts');
  return content;
}

/** The version of this content, in Unix seconds. It only grows, also when an item is deleted. */
async function contentVersion(hash: string, current: StoredVersion | null) {
  if (current?.hash === hash) return current.version;

  const version = Math.max(Math.floor(Date.now() / 1000), (current?.version ?? 0) + 1);
  if (current) {
    // Matching the record that was read lets only one of two requests set the next version.
    await ContentVersion.updateOne(
      { _id: 'content', hash: current.hash, version: current.version },
      { hash, version }
    );
  } else {
    await ContentVersion.updateOne(
      { _id: 'content' },
      { $setOnInsert: { hash, version } },
      { upsert: true }
    );
  }
  const saved = await ContentVersion.findById('content');
  if (saved?.hash !== hash) throw new Error('The content changed during the request');
  return saved.version;
}

export async function getPublicContent() {
  // The saved version is read alongside the content, so an unchanged answer waits for one round trip.
  const [resources, quizItems, current] = await Promise.all([
    Resource.find({ isPublished: true }).sort({ id: 1 }),
    QuizItem.find().sort({ id: 1 }),
    ContentVersion.findById('content'),
  ]);
  const content = publicContent(resources, quizItems);
  const hash = createHash('sha256').update(JSON.stringify(content)).digest('hex');
  return { schema: SCHEMA, version: await contentVersion(hash, current), ...content };
}
