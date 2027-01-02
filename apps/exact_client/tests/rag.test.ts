import { expect, test } from 'bun:test';
import { answerPrompt, checkedAnswer } from '../rag';

const passage = 'Fine of at least ₹15,000. Call 1930 or see cybercrime.gov.in.';

test("an answer may repeat the passage's facts, and no others", () => {
  const shown = (answer: string) => checkedAnswer(answer, 'I am 16, what now?', passage) !== '';
  expect(
    [
      'The fine is ₹15000.',
      '**Call 1930.**',
      'Visit cybercrime.gov.in.',
      'At 16, tell someone.',
      '1. Call 1930.\n2. Wait, e.g. a day.',
    ].map(shown)
  ).toEqual([true, true, true, true, true]);
  expect(
    ['Call 1091.', 'The fine is ₹50,000.', 'Visit cybercrime.com.', '౧౦౯౧'].map(shown)
  ).toEqual([false, false, false, false]);
  expect(checkedAnswer('**Call** 1930. ', '', passage)).toBe('Call 1930.');
});

test("the answer is asked for in the passage's language", () => {
  expect(answerPrompt('What is an FIR?', 'ఎఫ్‌ఐఆర్')).toContain('Telugu script');
  expect(answerPrompt('ఎఫ్‌ఐఆర్ అంటే ఏమిటి?', 'An FIR')).toContain('simple English');
});
