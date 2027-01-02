import { extractText } from 'unpdf';

/** The text of a PDF, with a blank line between pages. Empty for a scan, and null when the file is not a readable PDF. */
export async function pdfText(file: Buffer): Promise<string | null> {
  try {
    // A copy, because the reader takes over the memory it is given.
    const { text } = await extractText(new Uint8Array(file));
    return text
      .map((page) => page.trim())
      .filter(Boolean)
      .join('\n\n');
  } catch {
    return null;
  }
}
