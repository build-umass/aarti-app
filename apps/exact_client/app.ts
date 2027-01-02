import { findPassage, isUrgent } from './search';
import type { Passage } from './search';
import { allowedServer } from './updates';

export { checkPin, makePin } from './privacy';
export { answerPrompt, checkedAnswer } from './rag';
export { review as reviewContent } from './updates';

/** What the documents hold on a question, and whether the person may need help now. */
export function lookUp(question: string, language: string): Passage & { urgent: boolean } {
  const urgent = isUrgent(question);
  try {
    return {
      urgent,
      ...findPassage(question, language === 'te' || /[\u0C00-\u0C7F]/.test(question)),
    };
  } catch (error) {
    // The help card must show even when the search fails.
    if (urgent) return { urgent, found: false, title: '', text: '' };
    throw error;
  }
}

/** For the salt and the hash of the PIN in privacy.ts. */
export const grants = 'crypto.random';

/** Where newer quizzes and resources come from, or "" when this build has no server. */
export const contentServer = (): string => allowedServer(import.meta.env.AARTI_CONTENT_URL ?? '');
