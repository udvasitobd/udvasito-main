/**
 * Word lists in text — shared by the money-word flags (`flags.ts`, Q-050) and redaction (`redaction.ts`, PRD §6.2).
 * Pure TypeScript, no Convex imports.
 *
 * An entry matches a whole word, or — ending in `*` — any word that starts with it (Bangla endings: টাকার,
 * ক্যান্সারের). Case does not matter. Digits and symbols next to it don't join it ("500tk", "৳৫০০"). Spaces inside an
 * entry match any run of spaces. An entry is text, never a pattern.
 */

/** A letter or a combining mark (Bangla vowel signs are marks): what continues a word. */
export const WORD_PART = '[\\p{L}\\p{M}]';

export function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * The pattern source for one entry (use with the `u` flag), or null for an entry with no word in it. A `*` entry
 * matches the whole word that starts with it, so a replacement removes all of it.
 */
export function wordPatternSource(entry: string): string | null {
  const trimmed = entry.normalize('NFC').toLowerCase().trim();
  const prefix = trimmed.endsWith('*');
  const core = (prefix ? trimmed.slice(0, -1) : trimmed).trim();
  if (core === '' || core.includes('*')) return null;
  const body = core.split(/\s+/).map(escapeRegExp).join('\\s+');
  return `(?<!${WORD_PART})${body}${prefix ? `${WORD_PART}*` : `(?!${WORD_PART})`}`;
}
