import { expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Contract tests cannot read a link's address, so this reads the built page.
// Written by hand from the official sources: never derive it from helplines.json.
const want = ['112', '181', '1098', '14416', '1930', '14490', '15100'];

test('each call button dials the number it names, emergency first', () => {
  const out = mkdtempSync(join(tmpdir(), 'aarti-help-'));
  try {
    const built = Bun.spawnSync(
      ['exact', '--static-web', 'build', '.', '--out', join(out, 'site')],
      { cwd: join(import.meta.dir, '..') }
    );
    expect(built.exitCode).toBe(0);
    const page = readFileSync(join(out, 'site/help/index.html'), 'utf8');
    const links = [...page.matchAll(/<a [^>]*>/g)].map((m) => m[0]);
    const calls = links.filter((tag) => tag.includes('call-') || tag.includes('tel:'));
    expect(
      calls.map((tag) => [
        tag.match(/href="([^"]*)"/)?.[1],
        tag.match(/aria-label="Call (\d+),/)?.[1],
      ])
    ).toEqual(want.map((n) => [`tel:${n}`, n]));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}, 60_000);
