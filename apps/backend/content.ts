import { createHash } from 'node:crypto';
import type { IQuizItem } from './models/QuizItem';
import type { IResource } from './models/Resource';

// The app refuses a whole download when one part of it is wrong, so an item that
// breaks a rule is left out here and named in the log. Keep the limits in step
// with apps/exact_client/updates.ts.
export const SCHEMA = 1;
const MAX_ITEMS = 64;
const MAX_LENGTH = 60_000;

type StoredResource = Pick<IResource, 'id' | 'topic' | 'title' | 'content' | 'isPublished'>;
type StoredQuiz = Pick<IQuizItem, 'id' | 'topic' | 'title' | 'question' | 'options' | 'correctAnswer' | 'feedback'>;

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

// A line that starts with "## " opens a section. Text before the first one, or
// all of it when there is none, has no header.
function toSections(content: string) {
  const sections = [{ header: '', content: '' }];
  for (const line of content.replaceAll(/\r\n?/g, '\n').split('\n')) {
    if (line.startsWith('## ')) sections.push({ header: line.slice(3).trim(), content: '' });
    else sections.at(-1).content += `${line}\n`;
  }
  return sections
    .map(({ header, content: body }) => ({ header, content: body.trim() }))
    .filter((section, i) => i > 0 || section.content !== '');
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
  return valid ? { id: String(id), topic, title, sections } : null;
}

function toQuiz({ id, topic, title, question, options, correctAnswer, feedback }: StoredQuiz) {
  const valid =
    id >= 1 &&
    fits(topic, 60) &&
    topic !== 'All' &&
    topic !== 'Bookmarked' &&
    fits(title, 200) &&
    fits(question, 1000) &&
    fits(feedback, 2000) &&
    options.length >= 2 &&
    options.length <= 6 &&
    options.every((option) => fits(option, 300)) &&
    unique([...options]) &&
    options.includes(correctAnswer);
  return valid ? { id, topic, title, question, options: [...options], correctAnswer, feedback } : null;
}

/** What the app may read: published resources and quizzes, without drafts or database fields. */
export function publicContent(resources: Array<StoredResource>, quizItems: Array<StoredQuiz>) {
  const leaveOut = (kind: string, id: number) => {
    console.warn(`GET /content leaves out ${kind} ${id}: the app would refuse it`);
    return [];
  };
  const content = {
    quizzes: quizItems.flatMap((item) => toQuiz(item) ?? leaveOut('quiz', item.id)),
    resources: resources
      .filter((resource) => resource.isPublished === true)
      .flatMap((resource) => toResource(resource) ?? leaveOut('resource', resource.id)),
  };
  const tooLarge =
    content.quizzes.length > MAX_ITEMS ||
    content.resources.length > MAX_ITEMS ||
    JSON.stringify(content).length > MAX_LENGTH - 100;
  if (tooLarge) throw new Error('The published content is larger than the app accepts');
  return content;
}

export const contentHash = (content: ReturnType<typeof publicContent>) =>
  createHash('sha256').update(JSON.stringify(content)).digest('hex');
