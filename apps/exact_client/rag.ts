/** The prompt for a generated answer. An empty passage means that no document matched. */
export function answerPrompt(question: string, passage: string): string {
  return passage === "" ? plainPrompt(question) : contextPrompt(question, passage)
}

function contextPrompt(question: string, passage: string): string {
  return `
You are a helpful educational assistant for the Aarti learning app. Answer the user's question using only the passage below.

Passage:
${passage}

User Question: ${question}

Give a clear, short answer. If the passage does not answer the question, say so. Do not add laws, penalties, phone numbers or advice that the passage does not contain.
`
}

function plainPrompt(question: string): string {
  return `
You are a helpful educational assistant for the Aarti learning app, which helps users learn through quizzes and educational content. None of the app's documents matches this question.

User: ${question}

Give a short, general educational answer. Do not state phone numbers, web addresses, sections of law or penalties. Suggest the app's Resources tab for support information.
`
}
