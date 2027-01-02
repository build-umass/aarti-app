// The records of shapes.contract and updates.contract. A field that has a default there can be missing here.
export type QuizText = {
  topic: string;
  title: string;
  question: string;
  options: Array<string>;
  feedback: string;
};
export type Quiz = QuizText & {
  id: number;
  correctAnswer: string;
  document?: string;
  te?: QuizText | null;
};
type Article = { title: string; sections: Array<{ header: string; content: string }> };
type Resource = Article & {
  id: string;
  topic?: string;
  document?: string;
  te?: (Article & { topic: string }) | null;
};
export type Content = {
  schema: number;
  version: number;
  quizzes: Array<Quiz>;
  resources: Array<Resource>;
};

const SCHEMA = 1;
// A browser keeps 64 KiB for one saved value, and the app is not told when a value is too long.
const MAX_SAVED = 60_000;

// HTTPS anywhere, or this computer. The build needs some address, so .env names one that
// ends in .invalid, which can never exist (RFC 2606).
const SERVER =
  /^(?:https:\/\/(?![^/:]*\.invalid(?:[/:]|$))(?:\[[0-9a-f:]+\]|[^/:?#@[\]]+)|http:\/\/(?:localhost|127\.0\.0\.1|\[::1\]))(?::\d+)?(?:\/[^?#]*)?$/i;

/** The server when the app may use it, or "" to turn updates off. */
export const allowedServer = (url: string): string => (SERVER.test(url) ? url : '');

function check(valid: boolean, code: string, why: string): void {
  if (!valid) throw Object.assign(new Error(why), { code });
}

const DIGIT = String.raw`[0-9\u0966-\u096f\u0c66-\u0c6f\uff10-\uff19]`;
const PHONE = new RegExp(`${DIGIT}(?:[ \\t\\u00a0().\\-\\u2010-\\u2015]{0,3}${DIGIT}){6,}`);
const YEARS = /\b(?:19|20)\d\d ?[-\u2010-\u2015] ?(?:19|20)\d\d\b/g;
const LINK = /https?:|www\.|tel:|sms:|mailto:/i;
// Control characters but tab and line feed, and the ones that make text read in another order than it is stored.
const HIDDEN = /[^\P{Cc}\t\n]|[\u202a-\u202e\u2066-\u2069]/u;

const within = (value: number, min: number, max: number): boolean => value >= min && value <= max;

const isPositive = (value: number): boolean => Number.isSafeInteger(value) && value >= 1;

function checkText(text: string): void {
  check(text.length <= 6000, 'E_TEXT', 'A text is too long');
  check(!HIDDEN.test(text), 'E_TEXT', 'A text has hidden characters');
  // Numbers to call ship with the app. A tampered one could endanger someone.
  check(
    !LINK.test(text) && !PHONE.test(text.replaceAll(YEARS, '')),
    'E_CONTACT',
    'A text has a phone number or a link'
  );
}

function checkLabel(text: string, max: number): void {
  check(text.trim() !== '' && text.length <= max, 'E_TEXT', 'A text is blank or too long');
}

function checkUnique(values: Array<string | number>, what: string): void {
  check(new Set(values).size === values.length, 'E_DUPLICATE', `Two ${what} are the same`);
}

function checkQuizText({ topic, title, question, feedback, options }: QuizText): void {
  checkLabel(topic, 60);
  checkLabel(title, 200);
  checkLabel(question, 1000);
  checkLabel(feedback, 2000);
  check(within(options.length, 2, 6), 'E_COUNT', 'A quiz needs 2 to 6 options');
  options.forEach((option) => checkLabel(option, 300));
  checkUnique(options, 'options');
}

function checkQuiz(quiz: Quiz): void {
  check(isPositive(quiz.id), 'E_ID', 'A quiz id is not a positive integer');
  checkQuizText(quiz);
  // The quiz screen uses these two names for its own filters.
  check(!['All', 'Bookmarked'].includes(quiz.topic), 'E_TEXT', 'A topic has a reserved name');
  check(
    quiz.options.includes(quiz.correctAnswer),
    'E_ANSWER',
    'An answer is not among its options'
  );
  // Without Telugu, or with another number of options, the app shows English.
  if (quiz.te) checkQuizText(quiz.te);
}

function checkResourceText({ title, sections }: Article): void {
  checkLabel(title, 200);
  check(within(sections.length, 1, 16), 'E_COUNT', 'A resource needs 1 to 16 sections');
  // One section can go without a header. The screen tells sections apart by it.
  checkUnique(
    sections.map((section) => section.header),
    'section headers'
  );
  for (const { header, content } of sections) {
    check(header.length <= 200, 'E_TEXT', 'A header is too long');
    checkLabel(content, 6000);
  }
}

function checkResource(resource: Resource): void {
  // The id becomes part of a route.
  check(/^[A-Za-z0-9_-]{1,40}$/.test(resource.id), 'E_ID', 'A resource id has other characters');
  checkResourceText(resource);
  if (resource.te) checkResourceText(resource.te);
}

/** The download when every part of it is valid and newer than what the app has. Throws otherwise. */
export function review(download: Content, have: number): Content {
  const { schema, version, quizzes, resources } = download;
  check(schema === SCHEMA, 'E_SCHEMA', 'This app cannot read that content');
  check(isPositive(version), 'E_VERSION', 'The version is not a positive integer');
  check(version > have, 'E_OLD', 'The app has this version or a newer one');
  check(quizzes.length > 0 && resources.length > 0, 'E_EMPTY', 'The download is incomplete');
  check(
    quizzes.length <= 64 && resources.length <= 64,
    'E_COUNT',
    'The download has too many items'
  );
  checkUnique(
    quizzes.map((quiz) => quiz.id),
    'quiz ids'
  );
  quizzes.forEach(checkQuiz);
  checkUnique(
    resources.map((resource) => resource.id),
    'resource ids'
  );
  resources.forEach(checkResource);
  // This visits every string, so a field added later, such as a translation, is checked too.
  const saved = JSON.stringify(download, (_key, value: unknown) => {
    if (typeof value === 'string') checkText(value);
    return value;
  });
  check(saved.length <= MAX_SAVED, 'E_SIZE', 'The download is too large to keep');
  return download;
}
