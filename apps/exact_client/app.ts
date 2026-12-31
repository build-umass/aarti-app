import { answerPrompt } from "./rag"
import { findPassage, isUrgent, type Passage } from "./search"
import { opensPin, sealPin } from "./privacy"
import { allowedServer, review } from "./updates"

type QuizText = { topic: string; title: string; question: string; options: string[]; feedback: string }
type Quiz = {
  id: number
  topic: string
  title: string
  question: string
  options: string[]
  correctAnswer: string
  feedback: string
  document: string
  te: QuizText | null
}
type Section = { header: string; content: string }
type ResourceText = { topic: string; title: string; sections: Section[] }
type Resource = ResourceText & { id: string; document: string; te: ResourceText | null }
type LearningContent = { schema: number; version: number; quizzes: Quiz[]; resources: Resource[] }

export { answerPrompt }

// The build sets this: "production" for a release.
declare const process: { env: { NODE_ENV?: string } }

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

/**
 * The key for the development path, or "" when there is none. A release build has
 * no key, whatever is set: only a development build can reach Gemini.
 */
export function geminiKey(): string {
  if (process.env.NODE_ENV !== "development") return ""
  return import.meta.env.GOOGLE_GEMINI_API_KEY ?? ""
}

/** Random salts for the app lock. */
export const grants = "crypto.random"

/** What to save for a new PIN. The PIN itself is never saved. */
export function makePin(pin: string): Promise<string> {
  return sealPin(pin, crypto.randomUUID() + crypto.randomUUID())
}

export function checkPin(pin: string, saved: string): Promise<boolean> {
  return opensPin(pin, saved)
}

/** Where newer quizzes and resources come from, or "" when this build has no server. */
export function contentServer(): string {
  return allowedServer(import.meta.env.AARTI_CONTENT_URL ?? "")
}

export function reviewContent(download: LearningContent, have: number): LearningContent {
  return review(download, have)
}
