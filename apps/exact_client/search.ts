import documents from './data/documents.json';
import {
  ABOUT_A_PERSON,
  ACTION_HEADINGS,
  ARTICLES,
  DANGER_RULES,
  DANGER_TOPICS,
  GENERIC,
  INTENTS,
  IRREGULAR,
  PERSONAL,
  STOPWORDS,
  TELUGU,
  TELUGU_DANGER,
  TOPICS,
} from './vocabulary';
import type { Rule } from './vocabulary';

/*
 * Keyword search over the app's documents, for chat without a network or a model.
 *
 * A wrong passage does more harm here than none, so a question needs real evidence:
 *  1. a topic rule (everyday wording, English or Telugu) that points at a title, or
 *  2. at least two uncommon words, together covering nearly all of the question.
 * BM25 then picks the section. ibex has no Intl, so letters are plain ranges.
 *
 * On a phone, each call from Contract starts from a copy of this file's state as it
 * was after loading, so a cache that fills during a call would be lost. The phrase
 * lists are prepared at load. Loading happens at launch, so the documents, which few
 * launches need, are read per question.
 *
 * Text is matched as a line: lower case words with one space around each. A phrase
 * with a space on both sides then matches whole words only.
 */

const NOTHING = { found: false, title: '', text: '' } as const;
export type Passage = { found: true; title: string; text: string } | typeof NOTHING;

type Document = (typeof documents)[number];
type Section = { heading: string; counts: Map<string, number>; length: number };

// Tuning. The fallback for questions without a topic is strict on purpose.
const MIN_TERMS = 2;
const MIN_COVERAGE = 0.8;
const MIN_LEAD = 1.2;
const K1 = 1.2;
const B = 0.5;

// ---------------------------------------------------------------- Words

/** Lower case words of Latin letters, digits and Telugu. Joiners vanish, other marks separate. */
function words(text: string): Array<string> {
  return text
    .toLowerCase()
    // Telugu writes the same doubled consonant in two ways.
    .replaceAll('ళ్ళ', 'ళ్ల')
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
    .replace(/(?<=\d),(?=\d)|['\u2019](?:s(?![a-z]))?/g, '')
    .split(/[^\u0C00-\u0C7Fa-z0-9]+/)
    .filter((word) => word !== '');
}

const asLine = (terms: Array<string>): string => ` ${terms.join(' ')} `;

const lineOf = (text: string): string => asLine(words(text));

const termsIn = (line: string): Array<string> => line.split(' ').filter((term) => term !== '');

/** The word without an ending, if at least `left` letters remain. */
const drop = (word: string, ending: string, left: number): string =>
  word.length >= left + ending.length && word.endsWith(ending)
    ? word.slice(0, -ending.length)
    : word;

function singular(word: string): string {
  if (!word.endsWith('s')) return word;
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (/(?:ss|sh|ch|x)es$/.test(word)) return word.slice(0, -2);
  return /[sui]s$/.test(word) ? word : word.slice(0, -1);
}

/** "stopping" is "stop", and "fired" is "fire", never "FIR". What is left needs a vowel. */
function verbStem(word: string): string {
  const cut = word.endsWith('g') ? drop(word, 'ing', 3) : drop(word, 'ed', 3);
  if (cut === word || !/[aeiouy]/.test(cut)) return word;
  return /^[^aeiou][aeiou][^aeiouwxy]$/.test(cut)
    ? `${cut}e`
    : cut.replace(/([bdgmnprt])\1$/, '$1');
}

/** A light stemmer: plurals, -ment, -ing, -ed and a final -e or -y. */
function stem(word: string): string {
  const known = IRREGULAR.get(word);
  if (known !== undefined) return known;
  if (!/^[a-z]{3,}[degsty]$/.test(word)) return word;
  const base = drop(verbStem(drop(singular(word), 'ment', 5)), 'e', 4);
  return base.length > 3 && base.endsWith('y') ? `${base.slice(0, -1)}i` : base;
}

const stemsOf = (terms: Array<string>, stemmer = stem): Array<string> =>
  terms.flatMap((word) => (ARTICLES.has(word) ? [] : [stemmer(word)]));

const STEMS = new Map<string, string>();

/** The stem of one of the app's own words, worked out once. A person's words are never kept. */
function knownStem(word: string): string {
  const known = STEMS.get(word);
  if (known !== undefined) return known;
  const made = stem(word);
  STEMS.set(word, made);
  return made;
}

/** The stems of a document's text. */
const stems = (text: string): Array<string> => stemsOf(words(text), knownStem);

/** The stems of words in the vocabulary, which are plain already. */
const plainStems = (text: string): Array<string> => stemsOf(text.split(' '), knownStem);

// ---------------------------------------------------------------- Rules

type Phrases = Array<string>;

const list = (text: string): Phrases => text.split('|').map((phrase) => asLine(plainStems(phrase)));

const matches = (line: string, phrases: Phrases): boolean =>
  phrases.some((phrase) => line.includes(phrase));

const prepare = <T extends Rule>(rule: T) => ({
  ...rule,
  all: rule.all.map(list),
  not: rule.not === undefined ? [] : list(rule.not),
});

const holds = (line: string, { all, not }: { all: Array<Phrases>; not: Phrases }): boolean =>
  all.every((group) => matches(line, group)) && !matches(line, not);

const stopwords = new Set(plainStems(STOPWORDS));
const generic = new Set(plainStems(GENERIC));
const titles = documents.map((document) => stems(document.title));
const topics = TOPICS.map((topic) => ({
  ...prepare(topic),
  title: plainStems(topic.title),
  danger: DANGER_TOPICS.has(topic.title) && topic.strict !== true,
}));
const dangers = DANGER_RULES.map(prepare);
const aboutPerson = list(ABOUT_A_PERSON);
const intents = INTENTS.map(({ any, add }) => ({ any: list(any), add: plainStems(add) }));
const personalWords = list(PERSONAL);

// ---------------------------------------------------------------- Telugu

const ENDING =
  '(?:ం|ము|ు|ా|పు|ి)?(?:లు|ల|ళ్లు|ళ్ల)?(?:కు|కి|ని|ను|నికి|న్ని|లో|లోని|తో|పై|మీద|న|నుంచి|నుండి|గురించి|కోసం|వల్ల|మంటే|ంటే)?';

/** A run of words as a pattern, in the notation that the vocabulary explains. */
const patternOf = (run: string): string =>
  run.replaceAll('*', '[^ ]*').replace(/[\u0C00-\u0C7F]+(?= |$)/g, `$&${ENDING}`);

type Run = { form: string; length: number; start: string; english: string };

const runsOf = ([forms, english]: [string, string]): Array<Run> =>
  forms.split('|').map((form) => {
    const [first = '', ...rest] = form.split(' ');
    return { form, length: rest.length, start: ` ${first.replace('*', '')}`, english };
  });

const teluguRuns = TELUGU.flatMap(runsOf).sort((a, b) => b.length - a.length);
const teluguDangers = runsOf([TELUGU_DANGER, '']);

/** Replaces each run that the line holds. The first one listed wins where two start at the same word. */
function replaceRuns(line: string, runs: Array<Run>): string {
  // One pattern of all the runs would take longer to compile than the whole search.
  const near = runs.filter((run) => line.includes(run.start));
  if (near.length === 0) return line;
  const pattern = new RegExp(
    ` (?:${near.map((run) => `(${patternOf(run.form)})`).join('|')})(?= )`,
    'g'
  );
  return line.replace(
    pattern,
    (_, ...groups: Array<string | undefined>) =>
      ` ${near.find((_run, i) => groups[i] !== undefined)?.english ?? ''}`
  );
}

// ---------------------------------------------------------------- Questions

const AGE = '(?:0?[1-9]|1[0-7])';
const TELUGU_YEARS = '(?:ఏళ్ల|ఏళ్లు|ఏండ్ల|ఏండ్లు|సంవత్సరాల|సంవత్సరాలు)';
const PERSON =
  '(?:i|she|he|bride|groom|girl|boy|daughter|son|sister|brother|friend|cousin|niece|nephew|student|child)';
const NOT_AN_AGE =
  '(?:lakh|lakhs|thousand|crore|crores|rupees|rs|percent|km|days|day|weeks|months|minutes|hours|am|pm|guests|people)';

/** "I am only 15", "she is 16", "a 9 year old" and "నాకు 15 ఏళ్లు" say what the word "minor" says. */
const MINORS_AGE = new RegExp(
  [
    ` ${AGE}(?= (?:year|years|yr|yrs) old )`,
    ` (?:im|aged|shes|hes|${PERSON} (?:am|is|was|turned))(?: (?:only|just|still|now|barely))* ${AGE}(?= )(?! (?:${NOT_AN_AGE}|${TELUGU_YEARS}) )`,
    // "నాకు 15 ఏళ్లు" is an age, "10 ఏళ్ల క్రితం" is ten years ago.
    `(?:కి|కు) ${AGE}(?= ${TELUGU_YEARS} (?!(?:క్రితం|కిందట|నుంచి|నుండి) ))`,
    ` ${AGE}(?= ${TELUGU_YEARS} (?:అమ్మాయి|బాలిక|బాలుడు|కూతురు|పాప|బాబు))`,
  ].join('|'),
  'g'
);

/** The stems of a question's line in English, as a line to look for phrases in. */
const toEnglish = (line: string): string =>
  asLine(stemsOf(termsIn(replaceRuns(line.replace(MINORS_AGE, '$& minor'), teluguRuns))));

// ---------------------------------------------------------------- Danger

/** Things that "are killing" people only in jest. */
const JEST =
  /(?:homework|exams?|assignments?|maths?|class|study|studies|heat|weather|traffic|shoes|heels|head|headache|back|boredom|suspense|jokes?|work|job|commute|diet|gym|workout|wait|waiting|curiosity) (?:is |are |will |really |just |literally )*kill(?:s|ing)? me/g;

/** "Help", "please help me": nothing else was said. */
const ONLY_HELP = /^(?=.* help ) (?:(?:help|please|pleas|me|us|i|need|now) )+$/;

/**
 * Whether the message suggests that someone is in danger: abuse, sexual violence,
 * self-harm or captivity. Chat then shows where to get help, so this leans towards
 * true: a false alarm costs little, a miss may cost a lot. It never affects findPassage.
 */
export function isUrgent(question: string): boolean {
  const line = lineOf(question);
  const english = toEnglish(lineOf(line.replace(JEST, ' ')));
  return (
    replaceRuns(line, teluguDangers) !== line ||
    ONLY_HELP.test(english) ||
    dangers.some((rule) => holds(english, rule)) ||
    (matches(english, aboutPerson) && topics.some((topic) => topic.danger && holds(english, topic)))
  );
}

// ---------------------------------------------------------------- Documents

/** The first of the items with the highest score. */
const highest = <T extends { score: number }>(items: Array<T>): T =>
  items.reduce((best, item) => (item.score > best.score ? item : best));

const termsOf = ({ title, content }: Document): Array<string> => stems(`${title} ${content}`);

/** The blocks between blank lines. */
function sectionsOf(content: string): Array<Section> {
  return content.split('\n\n').map((text) => {
    const heading = /^.*:(?=\s*\n|$)/.exec(text)?.[0] ?? '';
    const terms = stems(text);
    const title = stems(heading);
    const counts = new Map<string, number>();
    // A word of the heading counts three times.
    for (const term of [...terms, ...title, ...title])
      counts.set(term, (counts.get(term) ?? 0) + 1);
    return { heading: heading.toLowerCase(), counts, length: terms.length };
  });
}

/** BM25 of every section against the terms. A repeated term counts again. */
function rank(sections: Array<Section>, terms: Array<string>): Array<number> {
  const average = sections.reduce((sum, section) => sum + section.length, 0) / sections.length;
  const weighted = terms.map((term) => {
    const df = sections.filter((section) => section.counts.has(term)).length;
    return { term, idf: Math.log(1 + (sections.length - df + 0.5) / (df + 0.5)) };
  });
  return sections.map((section) =>
    weighted.reduce((sum, { term, idf }) => {
      const tf = section.counts.get(term) ?? 0;
      return sum + (idf * (tf * (K1 + 1))) / (tf + K1 * (1 - B + (B * section.length) / average));
    }, 0)
  );
}

type Choice = { document: Document; used: Array<string>; score: number };

/** The document that a topic rule points at. */
function byTopic(line: string, terms: Array<string>): Choice | undefined {
  const known = (): boolean => {
    const all = new Set(documents.flatMap(termsOf));
    return terms.every((term) => all.has(term));
  };
  const held = topics.filter((topic) => holds(line, topic) && (topic.strict !== true || known()));
  if (held.length === 0) return undefined;
  const choice = highest(
    documents.map((document, i) => {
      const title = titles[+i] ?? [];
      const rules = held.filter((topic) => topic.title.every((term) => title.includes(term)));
      const hits = rules
        .flatMap((rule) => rule.all.flat())
        .filter((phrase) => line.includes(phrase));
      return {
        document,
        used: [...title, ...hits.flatMap(termsIn)],
        score: Math.max(0, ...rules.map((rule) => rule.weight)),
      };
    })
  );
  return choice.score > 0 ? choice : undefined;
}

/** The document that holds the question's own words, such as "restitution of conjugal rights". */
function byWords(terms: Array<string>): Choice | undefined {
  const telling = terms.filter((term) => !generic.has(term) && !/^\d{1,2}$/.test(term));
  const [best, second] = documents
    .filter((document) => {
      const known = new Set(termsOf(document));
      return (
        telling.filter((term) => known.has(term)).length >= MIN_TERMS &&
        terms.filter((term) => known.has(term)).length / terms.length >= MIN_COVERAGE
      );
    })
    .map((document) => ({
      document,
      used: [],
      score: Math.max(...rank(sectionsOf(document.content), terms)),
    }))
    .sort((a, b) => b.score - a.score);
  return best !== undefined && best.score >= (second?.score ?? 0) * MIN_LEAD ? best : undefined;
}

/**
 * The section that answers the question. When only the topic matched, someone who
 * writes about themselves gets the section that says what to do or whom to call.
 * Otherwise it is the introduction, which defines the topic, with the section after it.
 */
function bestSection({ document, used }: Choice, line: string, telugu: boolean): string {
  const sections = sectionsOf(document.content);
  // The Telugu text has the same blocks in the same order.
  const text = (from: number, to: number) =>
    (telugu ? document.te : document.content).split('\n\n').slice(from, to).join('\n\n');
  const own = termsIn(line).filter(
    (term) => !stopwords.has(term) && !generic.has(term) && !used.includes(term)
  );
  const wanted = intents
    .filter((intent) => matches(line, intent.any))
    .flatMap((intent) => intent.add);
  const best = highest(
    rank(sections, [...own, ...wanted]).map((score, index) => ({ score, index }))
  );
  const personal = matches(line, personalWords);
  if (best.score > 0 && !(personal && best.index === 0)) return text(best.index, best.index + 1);

  const action = ACTION_HEADINGS.map((start) =>
    sections.findIndex((section) => section.heading.startsWith(start))
  ).find((index) => index !== -1);
  return personal && action !== undefined ? text(action, action + 1) : text(0, 2);
}

// ---------------------------------------------------------------- Search

/** The title is always the English one: articles are linked by it. */
export function findPassage(question: string, telugu = false): Passage {
  const line = toEnglish(lineOf(question));
  const terms = [...new Set(termsIn(line).filter((term) => !stopwords.has(term)))];
  if (terms.length === 0) return NOTHING;
  const choice = byTopic(line, terms) ?? byWords(terms);
  return choice === undefined
    ? NOTHING
    : { found: true, title: choice.document.title, text: bestSection(choice, line, telugu) };
}
