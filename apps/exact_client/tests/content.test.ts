import { expect, test } from 'bun:test';
import documents from '../data/documents.json';
import quizzes from '../data/quizzes.json';
import resources from '../data/resources.json';

const telugu = /[\u0C00-\u0C7F]/;
const shape = (text: string) =>
  text.split('\n\n').map((block) => block.split('\n').map((line) => line.startsWith('- ')));
const numbers = (text: string) =>
  (text.replaceAll(/,(?=\d)/g, '').match(/\d+/g) ?? []).filter((n) => n.length > 2).sort();
const duplicates = (values: Array<unknown>) => values.filter((v, i) => values.indexOf(v) !== i);

test('every article links to its document and exists in both languages', () => {
  expect(duplicates(resources.map((r) => r.id))).toEqual([]);
  expect(resources.map((r) => r.document).sort()).toEqual(documents.map((d) => d.title).sort());
  for (const r of resources) {
    expect(r.sections.length).toBeLessThanOrEqual(16);
    // The screen keys a section by its header.
    expect(duplicates(r.sections.map((s) => s.header))).toEqual([]);
    expect(duplicates(r.te.sections.map((s) => s.header))).toEqual([]);
    expect(r.te.sections).toHaveLength(r.sections.length);
    for (const text of [
      r.te.topic,
      r.te.title,
      ...r.te.sections.flatMap((s) => [s.header, s.content]),
    ])
      expect(text).toMatch(telugu);
  }
});

test('every document says the same in Telugu, block by block', () => {
  // Search picks a block of the English text and shows the block with the same number.
  for (const d of documents) {
    expect(d.te).toMatch(telugu);
    expect(shape(d.te)).toEqual(shape(d.content));
    expect(numbers(d.te)).toEqual(numbers(d.content));
  }
});

test('every question has a new id, an answer among its options, an article and both languages', () => {
  expect(quizzes.length).toBeLessThanOrEqual(64);
  expect(duplicates(quizzes.map((q) => q.id))).toEqual([]);
  for (const q of quizzes) {
    // Ids 1 to 4 belonged to the placeholder questions that phones may have answers for.
    expect(q.id).toBeGreaterThan(100);
    expect(q.options).toContain(q.correctAnswer);
    expect(duplicates(q.options)).toEqual([]);
    expect(resources.map((r) => r.document)).toContain(q.document);
    expect(q.te.options).toHaveLength(q.options.length);
    expect(duplicates(q.te.options)).toEqual([]);
    for (const text of [q.te.topic, q.te.title, q.te.question, q.te.feedback])
      expect(text).toMatch(telugu);
  }
  for (const r of resources)
    expect(quizzes.filter((q) => q.document === r.document).length).toBeGreaterThanOrEqual(2);
});
