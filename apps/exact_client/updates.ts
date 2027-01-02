export type QuizText = { topic: string; title: string; question: string; options: Array<string>; feedback: string }
export type Quiz = {
  id: number
  topic: string
  title: string
  question: string
  options: Array<string>
  correctAnswer: string
  feedback: string
  te?: QuizText | null
}
type Section = { header: string; content: string }
export type ResourceText = { topic?: string; title: string; sections: Array<Section> }
export type Resource = ResourceText & { id: string; te?: ResourceText | null }
// These types name the parts that review reads. app.ts adds the rest of updates.contract's record.
export type Content = { schema: number; version: number; quizzes: Array<Quiz>; resources: Array<Resource> }

const SCHEMA = 1
// A browser keeps 64 KiB for one saved value, and the app is not told when a value is too long.
const MAX_SAVED = 60_000

/** The server when the app may use it, or "" to turn updates off. */
export function allowedServer(url: string): string {
  const parts = /^(https?):\/\/(\[[0-9a-f:]+\]|[^\/:?#@\[\]]+)(?::\d+)?(?:\/[^?#]*)?$/i.exec(url)
  if (parts === null) return ""
  const host = parts[2].toLowerCase()
  // The build needs some address, so .env names one that can never exist (RFC 2606).
  if (host.endsWith(".invalid")) return ""
  const local = host === "localhost" || host === "127.0.0.1" || host === "[::1]"
  return parts[1].toLowerCase() === "https" || local ? url : ""
}

function refuse(code: string, why: string): never {
  throw Object.assign(new Error(why), { code })
}

const DIGIT = String.raw`[0-9\u0966-\u096f\u0c66-\u0c6f\uff10-\uff19]`
const PHONE = new RegExp(`${DIGIT}(?:[ \\t\\u00a0().\\-\\u2010-\\u2015]{0,3}${DIGIT}){6,}`)
const YEARS = /\b(?:19|20)\d\d ?[-\u2010-\u2015] ?(?:19|20)\d\d\b/g
const LINK = /https?:|www\.|tel:|sms:|mailto:/i
// Control characters, and the ones that make text read in another order than it is stored.
const HIDDEN = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/

/** Walks every string, so a field added later, such as a translation, is checked too. */
function checkTexts(value: unknown): void {
  if (typeof value === "string") {
    if (value.length > 6000) refuse("E_TEXT", "A text is too long")
    if (HIDDEN.test(value)) refuse("E_TEXT", "A text has hidden characters")
    // Numbers to call ship with the app. A tampered one could endanger someone.
    if (LINK.test(value) || PHONE.test(value.replaceAll(YEARS, ""))) refuse("E_CONTACT", "A text has a phone number or a link")
  } else if (Array.isArray(value)) {
    value.forEach(checkTexts)
  } else if (value !== null && typeof value === "object") {
    Object.values(value).forEach(checkTexts)
  }
}

function checkLabel(text: string, max: number): void {
  if (text.trim() === "" || text.length > max) refuse("E_TEXT", "A text is blank or too long")
}

function checkQuizText(text: QuizText): void {
  checkLabel(text.topic, 60)
  checkLabel(text.title, 200)
  checkLabel(text.question, 1000)
  checkLabel(text.feedback, 2000)
  if (text.options.length < 2 || text.options.length > 6) refuse("E_COUNT", "A quiz needs 2 to 6 options")
  text.options.forEach(option => checkLabel(option, 300))
  checkUnique(text.options, "options")
}

function checkResourceText({ title, sections }: ResourceText): void {
  checkLabel(title, 200)
  if (sections.length < 1 || sections.length > 16) refuse("E_COUNT", "A resource needs 1 to 16 sections")
  // One section can go without a header. The screen tells sections apart by it.
  checkUnique(sections.map(section => section.header), "section headers")
  for (const section of sections) {
    if (section.header.length > 200) refuse("E_TEXT", "A header is too long")
    checkLabel(section.content, 6000)
  }
}

function checkUnique(values: Array<string | number>, what: string): void {
  if (new Set(values).size !== values.length) refuse("E_DUPLICATE", `Two ${what} are the same`)
}

/** The download when every part of it is valid and newer than what the app has. Throws otherwise. */
export function review<T extends Content>(download: T, have: number): T {
  const { schema, version, quizzes, resources } = download
  if (schema !== SCHEMA) refuse("E_SCHEMA", "This app cannot read that content")
  if (!Number.isSafeInteger(version) || version < 1) refuse("E_VERSION", "The version is not a positive integer")
  if (version <= have) refuse("E_OLD", "The app has this version or a newer one")
  if (quizzes.length === 0 || resources.length === 0) refuse("E_EMPTY", "The download is incomplete")
  if (quizzes.length > 64 || resources.length > 64) refuse("E_COUNT", "The download has too many items")

  checkUnique(quizzes.map(quiz => quiz.id), "quiz ids")
  for (const quiz of quizzes) {
    if (!Number.isSafeInteger(quiz.id) || quiz.id < 1) refuse("E_ID", "A quiz id is not a positive integer")
    checkQuizText(quiz)
    // The quiz screen uses these two names for its own filters.
    if (quiz.topic === "All" || quiz.topic === "Bookmarked") refuse("E_TEXT", "A topic has a reserved name")
    if (!quiz.options.includes(quiz.correctAnswer)) refuse("E_ANSWER", "An answer is not among its options")
    // Without Telugu, or with another number of options, the app shows English.
    if (quiz.te) checkQuizText(quiz.te)
  }

  checkUnique(resources.map(resource => resource.id), "resource ids")
  for (const resource of resources) {
    // The id becomes part of a route.
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(resource.id)) refuse("E_ID", "A resource id has other characters")
    checkResourceText(resource)
    if (resource.te) checkResourceText(resource.te)
  }

  checkTexts(download)
  if (JSON.stringify(download).length > MAX_SAVED) refuse("E_SIZE", "The download is too large to keep")
  return download
}
