import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pdfText } from './pdf';

/** A small PDF with one page for each list of lines. */
function pdf(...pages: Array<Array<string>>): Buffer {
  const objects = [
    '<</Type/Catalog/Pages 2 0 R>>',
    '',
    '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>',
  ];
  const kids = pages.map((lines) => {
    const drawing = lines
      .map((line, i) => `BT /F1 12 Tf 72 ${700 - i * 20} Td (${line}) Tj ET`)
      .join('\n');
    objects.push(
      `<</Length ${drawing.length}>>stream\n${drawing}\nendstream`,
      `<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents ${objects.length + 1} 0 R/Resources<</Font<</F1 3 0 R>>>>>>`
    );
    return `${objects.length} 0 R`;
  });
  objects[1] = `<</Type/Pages/Count ${kids.length}/Kids[${kids.join(' ')}]>>`;

  let file = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = file.length;
    file += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  const start = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join('')}`;
  return Buffer.from(
    `${file}trailer<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${start}\n%%EOF`
  );
}

void test('an uploaded PDF gives its text, and a scan or a broken file does not pass for one', async () => {
  const file = pdf(['What is an FIR?', 'A first report.'], ['Page two.']);
  const size = file.length;
  assert.equal(await pdfText(file), 'What is an FIR?\nA first report.\n\nPage two.');
  assert.equal(file.length, size, 'the uploaded file is left whole');
  assert.equal(await pdfText(pdf([])), '');
  assert.equal(await pdfText(Buffer.from('not a pdf')), null);
});
