import { describe, expect, test } from 'bun:test';
import { allowedServer, review } from '../updates';
import type { Content, Quiz, QuizText } from '../updates';

const rights: Quiz = {
  id: 1,
  topic: 'Safety',
  title: 'Your rights',
  question: 'Who can report a crime to the police?',
  options: ['Only the victim', 'Anyone who knows of it'],
  correctAnswer: 'Anyone who knows of it',
  feedback: 'ఎవరైనా పోలీసులకు చెప్పవచ్చు. The figures cover 2005-2010.',
};
const telugu: QuizText = {
  topic: 'ఆరోగ్యం',
  title: 'శుభ్రమైన నీరు',
  question: 'తాగడానికి నీటిని ఏది సురక్షితం చేస్తుంది?',
  options: ['మరిగించడం', 'చల్లబరచడం'],
  feedback: 'మరిగించడం చాలా క్రిములను చంపుతుంది.',
};
const water: Quiz = {
  id: 2,
  topic: 'Health',
  title: 'Clean water',
  question: 'What makes water safe to drink?',
  options: ['Boiling it', 'Cooling it'],
  correctAnswer: 'Boiling it',
  feedback: 'Boiling kills most germs.',
  te: telugu,
};
const online = {
  id: '7',
  title: 'Staying safe online',
  sections: [{ header: 'Privacy', content: 'Keep your password to yourself.' }],
};
const money = {
  id: '8',
  title: 'Saving money',
  sections: [{ header: 'Start small', content: 'Put a little aside each week.' }],
};

// What GET /content answers, in full.
const download: Content = {
  schema: 1,
  version: 2_000_000_000,
  quizzes: [rights, water],
  resources: [online, money],
};

const long = [{ header: 'All of it', content: 'a '.repeat(2800) }];

const invalid: Array<[string, string, Partial<Content>]> = [
  ['another schema', 'E_SCHEMA', { schema: 2 }],
  ['a fractional version', 'E_VERSION', { version: 2_000_000_000.5 }],
  ['the version the app has', 'E_OLD', { version: 1_999_999_999 }],
  ['an older version', 'E_OLD', { version: 1_999_999_998 }],
  ['no quizzes', 'E_EMPTY', { quizzes: [] }],
  ['no resources', 'E_EMPTY', { resources: [] }],
  [
    '65 resources',
    'E_COUNT',
    { resources: Array.from({ length: 65 }, (_, i) => ({ ...online, id: `${i}` })) },
  ],
  ['two quizzes with one id', 'E_DUPLICATE', { quizzes: [rights, { ...water, id: 1 }] }],
  ['two resources with one id', 'E_DUPLICATE', { resources: [online, { ...money, id: '7' }] }],
  [
    'two equal options',
    'E_DUPLICATE',
    { quizzes: [rights, { ...water, options: ['Boiling it', 'Boiling it'] }] },
  ],
  ['an id that leaves its route', 'E_ID', { resources: [{ ...online, id: '../settings' }, money] }],
  [
    'an answer outside the options',
    'E_ANSWER',
    { quizzes: [rights, { ...water, correctAnswer: 'Freezing it' }] },
  ],
  ['one option', 'E_COUNT', { quizzes: [rights, { ...water, options: ['Boiling it'] }] }],
  ['a resource without sections', 'E_COUNT', { resources: [online, { ...money, sections: [] }] }],
  ['a blank question', 'E_TEXT', { quizzes: [{ ...rights, question: '  ' }, water] }],
  ['a topic named as a filter', 'E_TEXT', { quizzes: [{ ...rights, topic: 'Bookmarked' }, water] }],
  [
    'a blank Telugu title',
    'E_TEXT',
    { quizzes: [rights, { ...water, te: { ...telugu, title: '' } }] },
  ],
  [
    'a phone number in the Telugu',
    'E_CONTACT',
    { quizzes: [rights, { ...water, te: { ...telugu, feedback: '1800-000-0000' } }] },
  ],
  [
    'text that reads backwards',
    'E_TEXT',
    { quizzes: [{ ...rights, feedback: '\u202Eabc' }, water] },
  ],
  [
    'a phone number',
    'E_CONTACT',
    {
      resources: [
        online,
        {
          ...money,
          sections: [{ header: 'Start small', content: 'Call 1800-000-0000 for help.' }],
        },
      ],
    },
  ],
  [
    'a phone number in Telugu digits',
    'E_CONTACT',
    { quizzes: [{ ...rights, feedback: '౧౮౦౦ ౦౦౦ ౦౦౦౦' }, water] },
  ],
  [
    'a link',
    'E_CONTACT',
    {
      resources: [
        { ...online, sections: [{ header: 'Privacy', content: 'See www.example.com' }] },
        money,
      ],
    },
  ],
  [
    'more than a browser can keep',
    'E_SIZE',
    {
      resources: Array.from({ length: 11 }, (_, i) => ({
        id: `${i}`,
        title: 'Long',
        sections: long,
      })),
    },
  ],
];

describe('a download', () => {
  test('passes whole when every part is valid', () => {
    expect(review(structuredClone(download), 1_999_999_999)).toEqual(download);
  });

  test.each(invalid)('with %s is refused with %s', (_, code, change) => {
    expect(() => review({ ...download, ...change }, 1_999_999_999)).toThrow(
      expect.objectContaining({ code })
    );
  });
});

test('only HTTPS, or this computer, can serve content', () => {
  const allowed: Array<[string, boolean]> = [
    ['https://content.example/api', true],
    ['http://127.0.0.1:3002', true],
    ['http://localhost:3002', true],
    ['http://content.example', false],
    ['http://localhost.example', false],
    ['http://127.0.0.1@content.example', false],
    ['https://off.invalid', false],
    ['', false],
  ];
  expect(allowed.map(([url]) => [url, allowedServer(url) !== ''])).toEqual(allowed);
});
