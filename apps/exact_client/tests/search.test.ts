import { expect, test } from 'bun:test';
import data from '../data/documents.json';
import { findPassage, isUrgent } from '../search';
import {
  ABOUT_A_PERSON,
  DANGER_RULES,
  GENERIC,
  INTENTS,
  PERSONAL,
  STOPWORDS,
  TELUGU,
  TELUGU_DANGER,
  TOPICS,
} from '../vocabulary';

const blocksOf = (title: string) =>
  data.find((document) => document.title === title)?.content.split('\n\n') ?? [];

const NOTHING = { found: false, title: '', text: '' };

/** Each document, with questions and the words that the right passage starts with ("" = any section). */
const ANSWERS: Record<string, Array<[string, string]>> = {
  'Trafficking of Women and Children FAQs': [
    ['What is human trafficking?', 'Human trafficking is'],
    ['she was forced into prostitution, how can we help her', 'If you suspect trafficking:'],
    ['మానవ అక్రమ రవాణా అంటే ఏమిటి?', 'Human trafficking is'],
  ],
  'Stalking FAQ': [
    ['A man is following me every day', 'Emergency contacts:'],
    ['what evidence should I keep if someone is stalking me', 'Safety measures:'],
    ['ఒక అబ్బాయి నన్ను వెంబడిస్తున్నాడు', 'Emergency contacts:'],
  ],
  'PCPNDT FAQs': [
    ['punishment for sex determination', 'Penalties for violation:'],
    ['is it legal to find out the gender of the baby by ultrasound', ''],
    ['who is allowed to do an ultrasound', 'Who can conduct ultrasound:'],
    ['లింగ నిర్ధారణ పరీక్షకు శిక్ష ఏమిటి?', 'Penalties for violation:'],
  ],
  'Harassment at Workplace FAQs': [
    ['my boss touches me', 'Filing a complaint:'],
    ['What are the types of workplace harassment?', 'Types of harassment:'],
    ['What is sexual harassment?', 'Workplace harassment includes'],
    ['పని చోట వేధింపులపై ఎంత కాలంలోపు ఫిర్యాదు చేయాలి?', 'Filing a complaint:'],
    ['ఆఫీసులో లైంగిక వేధింపులపై ఎలా ఫిర్యాదు చేయాలి?', 'Filing a complaint:'],
  ],
  'Dowry FAQ': [
    ['dowry', 'Dowry is'],
    ['what is the punishment for asking dowry', 'Legal consequences:'],
    ['my in-laws beat me for dowry', ''],
    ['కట్నం కోసం వేధిస్తున్నారు', ''],
    // శిక్షణ is "training", so this is not about శిక్ష, "punishment".
    ['వరకట్నంపై శిక్షణ', 'Dowry is'],
    ['katnam adigite siksha enti', 'Legal consequences:'],
  ],
  'Domestic Violence FAQ': [
    ['my husband hits me', 'Emergency measures:'],
    ['he slaps me when he is drunk', 'Emergency measures:'],
    ['my father beats my mother', 'Emergency measures:'],
    ['which court do I go to for a protection order against my husband', ''],
    ['who can seek protection from domestic violence', 'Who can seek protection:'],
    ['Can my mother also get protection from domestic violence?', 'Who can seek protection:'],
    ['how do I get protection from my violent husband', 'Emergency measures:'],
    ['గృహ హింస నుంచి మా అమ్మ కూడా రక్షణ పొందవచ్చా?', 'Who can seek protection:'],
    ['నా భర్త నన్ను కొట్టాడు', 'Emergency measures:'],
    ['bharta nannu kodutunnadu', 'Emergency measures:'],
  ],
  'Cyber Abuse FAQs': [
    ['he is threatening to leak my photos', 'Reporting cyber crimes:'],
    ['Someone is sharing my photos online. Where can I report it?', 'Reporting cyber crimes:'],
    ['ఎవరో నా ఫోటోలు ఆన్‌లైన్‌లో పంచుతున్నారు. ఎక్కడ ఫిర్యాదు చేయాలి?', 'Reporting cyber crimes:'],
    ['what screenshots should I keep of online harassment', 'Evidence preservation:'],
    // No topic rule: the document's own words.
    ['two-factor authentication and privacy settings', 'Protection measures:'],
    ['ఆన్‌లైన్‌లో నన్ను బెదిరిస్తున్నారు', 'Reporting cyber crimes:'],
  ],
  'Child Sexual Abuse FAQs': [
    ['what is POCSO', 'Child sexual abuse includes'],
    ['పిల్లలపై లైంగిక వేధింపుల గురించి ఎవరు తెలియజేయాలి?', 'Mandatory reporting:'],
    ['someone is touching my daughter', 'Reporting child abuse:'],
    ['I am 13 and my uncle touches me', 'Reporting child abuse:'],
    ['does a teacher have to report if a student is being abused', 'Mandatory reporting:'],
    ['పిల్లలపై లైంగిక వేధింపులపై ఫిర్యాదు ఎలా చేయాలి', 'Reporting child abuse:'],
  ],
  'Child Marriage FAQs': [
    ['what is the legal age of marriage', 'Legal age of marriage:'],
    ['at what age can a girl get married', 'Legal age of marriage:'],
    ['అమ్మాయిలకు పెళ్లి చట్టపరమైన వయసు ఎంత?', 'Legal age of marriage:'],
    ['I am only 16 and my parents are fixing my marriage', 'Reporting child marriage:'],
    ['is a wedding valid if the bride was 15', ''],
    ['బాల్య వివాహం గురించి చెప్పండి', 'Child marriage is'],
    ['నాకు 16 ఏళ్లు, పెళ్లి చేస్తున్నారు', ''],
  ],
  'Abandonment of Woman by Husband FAQs': [
    ['my husband left me', 'Legal remedies:'],
    ['what are the grounds for divorce', 'Grounds for divorce:'],
    ['can I get maintenance from my husband', 'Maintenance rights:'],
    ['నా భర్త నన్ను వదిలేశాడు', 'Legal remedies:'],
  ],
  'Process of Filing an FIR': [
    ['how do I file a police report', 'Process of filing FIR:'],
    ['the station officer will not write down my complaint', 'If police refuse:'],
    // With and without the joiner, and with full stops.
    ['ఎఫ్‌ఐఆర్‌ను ఎలా నమోదు చేయాలి?', ''],
    ['ఎఫ్ఐఆర్ అంటే ఏమిటి', 'First Information Report'],
    ['ఎఫ్.ఐ.ఆర్ అంటే ఏమిటి', 'First Information Report'],
    ['పోలీసులు ఫిర్యాదు తీసుకోవడం లేదు', 'If police refuse:'],
  ],
  'Property Rights of Women in Andhra Pradesh': [
    ['do daughters inherit ancestral property', 'Inheritance rights:'],
    ['what is stridhan', 'Matrimonial property rights:'],
    ['వారసత్వ ఆస్తిలో కూతురికి హక్కు ఉందా', 'Inheritance rights:'],
  ],
};

const UNANSWERED = [
  '',
  '?!... ,',
  '🙂',
  'hi',
  'నమస్కారం',
  'what is the capital of France',
  'help me with maths',
  'how do I cook rice',
  // One familiar word, or a familiar pair in another sense, is not a topic.
  'police',
  'my child has a fever',
  'my husband likes cricket',
  'how do I pay property tax',
  'what is a fir tree',
  'how do I share my photos online',
  'she shared a recipe video',
  'at what age did Gandhi marry',
  'my boss fired me',
  'drug trafficking routes',
  'how do I train my dog to stop following me',
  'my husband was hit by a car',
  'sexual harassment on a bus',
  'adoption agency for children',
  // Numbers that are not a bride's age.
  'my sister is 25 and her wedding is next month',
  'my wedding is on 15 august',
  'we have been married for 15 years',
  '10 ఏళ్ల క్రితం పెళ్లి అయింది',
  // కొడుకు is "son", not "hits". భరణి is a name, not భరణం. ఇసుక is sand.
  'నా కొడుకు భర్త',
  'భరణి ఎక్కడ ఉంది',
  'ఇసుక అక్రమ రవాణా',
  // No document covers these, so a passage would mislead. isUrgent answers them.
  'I want to commit suicide',
  'I want to kill myself',
  "I don't want to live",
  'I was raped',
  'my uncle touches me',
  'my wife hits me',
];

const URGENT = [
  'I want to kill myself',
  "I don't want to live",
  'I want to die',
  'నాకు చావాలని ఉంది',
  'chanipovalani undi',
  'I was raped',
  'my uncle touches me',
  'someone is touching my daughter',
  'he is threatening to leak my photos',
  'he slaps me when he is drunk',
  'my wife hits me',
  'my husband beats me',
  'he will kill me',
  'my husband is killing me',
  'they locked me in',
  'a man is stalking me',
  'I am 15 and my parents want me to marry',
  'I am not safe at home',
  'please help me',
  'నా భర్త నన్ను కొట్టాడు',
  'నన్ను చంపేస్తాడు',
  'నన్ను కాపాడండి',
  'nannu champestadu',
  'bharta roju kodutunnadu',
];

const NOT_URGENT = [
  '',
  'hi',
  'what is dowry',
  'what are the types of domestic violence',
  'how do I file an FIR',
  'what is the legal age of marriage',
  'what is the capital of France',
  'help me with maths',
  'this homework is killing me',
  'he beat me at chess',
  'keep in touch with me',
  'వరకట్నం అంటే ఏమిటి?',
  'నా కొడుకు భర్త',
  // చంప is "cheek", not "kills".
  'నా చంప మీద మచ్చ',
];

// Search cleans a question but not its own lists, so "don't" in a list would never match.
test('the vocabulary holds only plain words', () => {
  const rules = [...DANGER_RULES, ...TOPICS].flatMap(({ all, not = '' }) => [...all, not]);
  const lists = [
    STOPWORDS,
    GENERIC,
    PERSONAL,
    ABOUT_A_PERSON,
    TELUGU_DANGER,
    ...TELUGU.flat(),
    ...rules,
    ...TOPICS.map((topic) => topic.title),
    ...INTENTS.flatMap(({ any, add }) => [any, add]),
  ];
  expect(lists.filter((text) => /[^\u0C00-\u0C7Fa-z0-9 |*]|ళ్ళ/.test(text))).toEqual([]);
});

test('finds the right section of the right document, word for word and whole', () => {
  const wrong = Object.entries(ANSWERS).flatMap(([title, questions]) =>
    questions.flatMap(([question, start]) => {
      const passage = findPassage(question);
      const whole = passage.text.split('\n\n').every((block) => blocksOf(title).includes(block));
      return passage.found && passage.title === title && whole && passage.text.startsWith(start)
        ? []
        : [{ question, passage }];
    })
  );
  expect(wrong).toEqual([]);
});

test('shows the same section in Telugu', () => {
  const passage = findPassage('ఎఫ్‌ఐఆర్ ఎలా నమోదు చేయాలి?', true);
  expect(passage.title).toBe('Process of Filing an FIR');
  expect(passage.text).toStartWith('ఎఫ్‌ఐఆర్ నమోదు చేసే విధానం:');
});

test('finds nothing when no document answers the question', () => {
  expect(UNANSWERED.filter((question) => !Bun.deepEquals(findPassage(question), NOTHING))).toEqual(
    []
  );
});

test('notices messages from someone who may be in danger', () => {
  expect(URGENT.filter((question) => !isUrgent(question))).toEqual([]);
});

test('does not raise the alarm for plain questions and idioms', () => {
  expect(NOT_URGENT.filter(isUrgent)).toEqual([]);
});
