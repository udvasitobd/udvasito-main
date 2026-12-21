/**
 * Checks on the web build output (pure; scripts/check-bundle.ts does the file reading):
 * - specs §7.1: the size of the initial web shell JS, gzip — the scripts index.html loads plus the language dictionary
 *   loaded at start (each language is its own chunk; the larger one is counted, as either may be the reader's). It is
 *   reported, not limited (Q-102); the first screen in ≤ 3 s is what counts;
 * - roadmap P0 DoD / D-R3: no phone number (the helpline included) in the HTML or the JS bundle. The only number
 *   allowed is the format example from the VAL-03 copy in specs (it is not anyone's number).
 */
import { findPhoneNumbers } from '../../src/lib/scrub';

/** The example number in `validation.VAL-03.invalid` (EN and BN digits). */
export const ALLOWED_EXAMPLE_NUMBERS: ReadonlySet<string> = new Set(['01712345678', '০১৭১২৩৪৫৬৭৮']);

export type BundleFile = { path: string; text: string; gzipBytes: number; initial: boolean };

export type BundleReport = { initialGzipBytes: number; phoneHits: { path: string; number: string }[] };

/** The dictionary chunks src/lib/i18n.ts loads at start: `en-<hash>.js`, `bn-<hash>.js`. The admin copy's chunks
 * (Q-071) get the same names; they are smaller, so counting the largest stays on the safe side. */
export function isLanguageChunk(path: string): boolean {
  return /(^|\/)(en|bn)-[0-9a-f]{8,}\.js$/.test(path);
}

export function checkBundle(files: BundleFile[]): BundleReport {
  const language = Math.max(0, ...files.filter((f) => !f.initial && isLanguageChunk(f.path)).map((f) => f.gzipBytes));
  const initialGzipBytes = files.filter((f) => f.initial).reduce((sum, f) => sum + f.gzipBytes, language);
  const phoneHits = files.flatMap((f) =>
    findPhoneNumbers(f.text)
      .filter((n) => !ALLOWED_EXAMPLE_NUMBERS.has(n))
      .map((number) => ({ path: f.path, number })),
  );
  return { initialGzipBytes, phoneHits };
}

/** The scripts index.html loads directly (`<script src=…>`) are the initial shell; lazy chunks are not. */
export function initialScripts(html: string): string[] {
  return [...html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((m) => (m[1] ?? '').replace(/^\//, ''));
}
