/**
 * The JSON shape that `scripts/build-content.ts` writes and CMP-Markdown renders (specs §1.3.5).
 * Supported: `##`/`###` headings, paragraphs, bullet and numbered lists, **bold**, *italic*, links. No raw HTML.
 */
export type Inline =
  | { t: 'text'; v: string }
  | { t: 'strong'; c: Inline[] }
  | { t: 'em'; c: Inline[] }
  | { t: 'link'; href: string; c: Inline[] };

export type Block =
  | { t: 'heading'; level: 2 | 3; c: Inline[] }
  | { t: 'paragraph'; c: Inline[] }
  | { t: 'list'; ordered: boolean; start: number; items: Inline[][] };

/** The `---` header at the top of a file (roadmap §5.4). */
export type ContentMeta = { version?: string; effective?: string; reviewedBy?: string };

export type ContentDoc = { title: string; meta?: ContentMeta; blocks: Block[] };

export type LegalPage = 'privacy' | 'terms';

/** The four legal files (SCR-P06/P07): they ship together or not at all. */
export const LEGAL_IDS = ['legal/privacy.en', 'legal/privacy.bn', 'legal/terms.en', 'legal/terms.bn'] as const;

/**
 * True once the privacy notice and terms are in the build (DEP-02). Until then the consent screen, the legal
 * pages and onboarding stay hidden (specs §1.9) — there is no consent without the notice (Q-009).
 */
export function legalReady(content: Readonly<Record<string, unknown>>): boolean {
  return LEGAL_IDS.every((id) => id in content);
}

export type LearnPage = 'learn' | 'dengue';

/** The learn and dengue pages (SCR-P03/P04), in both languages. */
export const LEARN_IDS = ['en/learn', 'bn/learn', 'en/dengue', 'bn/dengue'] as const;

/** The content id of a learn page in a language. */
export function learnId(page: LearnPage, lang: 'en' | 'bn'): string {
  return `${lang}/${page}`;
}

/**
 * Whether the learn pages may be shown (Q-099): `undefined` until the switch is known. Health information that nobody
 * medical has read never reaches real people, so in production all four pages must name their reviewer as well.
 */
export function learnAllowed(
  switchOn: boolean | undefined,
  reviewed: boolean,
  production: boolean,
): boolean | undefined {
  if (production && !reviewed) return false;
  return switchOn;
}

/** The content id of a legal page in a language. */
export function legalId(page: LegalPage, lang: 'en' | 'bn'): string {
  return `legal/${page}.${lang}`;
}
