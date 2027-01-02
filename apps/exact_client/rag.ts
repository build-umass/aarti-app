/** The prompt for a generated answer, which must come from the passage alone. */
export function answerPrompt(question: string, passage: string): string {
  const language = /[\u0C00-\u0C7F]/.test(passage)
    ? 'simple Telugu, in Telugu script'
    : 'simple English';
  return `
You are a helpful educational assistant for the Aarti learning app. Answer the user's question using only the passage below.

Passage:
${passage}

User Question: ${question}

Give a clear, short answer in ${language}. If the passage does not answer the question, say so. Do not add laws, penalties, phone numbers or advice that the passage does not contain.
`;
}

/** Numbers, in Telugu digits too, and web addresses such as "cybercrime.gov.in". The numbers of a list are none. */
const facts = (text: string): Array<string> =>
  text
    .toLowerCase()
    .replaceAll(/[\u0C66-\u0C6F]/g, (digit) => String(digit.charCodeAt(0) - 0x0c_66))
    .replaceAll(/(\d),(?=\d)/g, '$1')
    .replaceAll(/^\s*\d{1,2}[.)]\s/gm, '')
    .match(/\d+|[a-z0-9-]{2,}(?:\.[a-z0-9-]{2,})+/g) ?? [];

/**
 * The answer as it may be shown, or "" when it states a number or a web address that
 * neither the passage nor the question has. A made-up helpline or penalty can do harm.
 */
export function checkedAnswer(answer: string, question: string, passage: string): string {
  const known = new Set(facts(`${passage} ${question}`));
  return facts(answer).every((fact) => known.has(fact)) ? answer.replaceAll('**', '').trim() : '';
}
