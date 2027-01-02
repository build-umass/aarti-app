import { answerPrompt, checkedAnswer } from "./rag"
import { findPassage, isUrgent } from './search';
import type { Passage } from './search';
import { checkPin, makePin } from "./privacy"
import { allowedServer, review } from './updates';
import type { Content, Quiz, QuizText, Resource, ResourceText } from './updates';

/** The exact record of updates.contract. */
type LearningContent = Content & {
  quizzes: Array<Quiz & { document: string; te: QuizText | null }>
  resources: Array<Resource & { topic: string; document: string; te: (ResourceText & { topic: string }) | null }>
}

export { answerPrompt, checkedAnswer, checkPin, makePin }

type Lookup = Passage & { urgent: boolean }

/** What the documents hold on a question, and whether the person may need help now. */
export function lookUp(question: string, language: string): Lookup {
  const urgent = isUrgent(question)
  try {
    return { urgent, ...findPassage(question, language === "te" || /[\u0C00-\u0C7F]/.test(question)) }
  } catch (error) {
    // The help card must show even when the search fails.
    if (urgent) return { urgent, found: false, title: "", text: "" }
    throw error
  }
}

/** For the salt and the hash of the PIN in privacy.ts. */
export const grants = "crypto.random"

/** Where newer quizzes and resources come from, or "" when this build has no server. */
export function contentServer(): string {
  return allowedServer(import.meta.env.AARTI_CONTENT_URL ?? "")
}

export function reviewContent(download: LearningContent, have: number): LearningContent {
  return review(download, have)
}
