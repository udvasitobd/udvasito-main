/**
 * Weekly summary (F-908, US-A10, Q-092) — pure TypeScript, no Convex imports (CLAUDE.md rule 10). The numbers are the
 * dashboard's own, from the day summaries the stats job keeps (real data only); the AI only puts them into words.
 */
import { funnelOf, mergeRequests, speedOf, type DaySummary } from './stats';
import { addDays, dhakaDate } from './time';

/** Weeks kept (Q-092). */
export const WEEKLY_KEEP = 12;

/** One week's numbers (aggregates only — no person, request or place). */
export type WeekNumbers = {
  /** Requests posted. */
  requests: number;
  /** Of those, requests where a donor said "I can help". */
  accepted: number;
  /** Donations confirmed by donors. */
  donations: number;
  /** Requests closed as fulfilled. */
  fulfilled: number;
  /** Median minutes to the first "I can help" ("Now" requests in the pilot district), or null without any. */
  firstAcceptMin: number | null;
  /** New members (profiles completed). */
  registrations: number;
  /** Donor profiles that went live for the first time. */
  newDonors: number;
  /** Campus-drive sign-ups. */
  campaignSignups: number;
};

export const WEEK_NUMBER_KEYS = [
  'requests',
  'accepted',
  'donations',
  'fulfilled',
  'firstAcceptMin',
  'registrations',
  'newDonors',
  'campaignSignups',
] as const satisfies readonly (keyof WeekNumbers)[];

/** The Monday that starts the last finished Monday–Sunday week before `now` (Dhaka dates). */
export function lastWeekStart(now: number): string {
  const today = dhakaDate(now);
  const [year, month, day] = today.split('-').map(Number) as [number, number, number];
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay(); // 0 Sunday … 6 Saturday
  const sinceMonday = (weekday + 6) % 7;
  return addDays(today, -sinceMonday - 7);
}

/** The 7 dates of the week starting `monday`. */
export function weekDays(monday: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** The numbers of the days in `days` (missing days count as nothing happened). */
export function weekNumbers(days: readonly string[], summaries: readonly DaySummary[]): WeekNumbers {
  const wanted = new Set(days);
  const week = summaries.filter((s) => wanted.has(s.day));
  const requests = mergeRequests(week.map((s) => s.real));
  const funnel = funnelOf(requests);
  const sum = (pick: (s: DaySummary) => number) => week.reduce((total, s) => total + pick(s), 0);
  return {
    requests: funnel.steps.published,
    accepted: funnel.steps.accepted,
    donations: requests.donations,
    fulfilled: requests.fulfilled,
    firstAcceptMin: speedOf(requests).firstAcceptMin,
    registrations: sum((s) => s.registrations),
    newDonors: sum((s) => s.newDonors),
    campaignSignups: sum((s) => s.campaignSignups.reduce((n, [, signups]) => n + signups, 0)),
  };
}

/** Each language's text is cut to this many characters. */
export const SUMMARY_TEXT_MAX = 1500;

/** What is stored for a week and shown on the dashboard. */
export type WeeklySummary = {
  /** The Monday the week starts. */
  week: string;
  numbers: WeekNumbers;
  previous: WeekNumbers;
  /** The AI's paragraphs, or null when the AI was off, out of quota or failed (the numbers alone are shown). */
  text: { en: string; bn: string } | null;
  computedAt: number;
};

/** The AI's reply: `{"en": "…", "bn": "…"}`, each non-empty; anything else is no text. */
export function parseSummaryReply(reply: string): { en: string; bn: string } | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(reply);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const { en, bn } = parsed as Record<string, unknown>;
  if (typeof en !== 'string' || typeof bn !== 'string') return null;
  const tidy = (text: string) => text.trim().slice(0, SUMMARY_TEXT_MAX);
  return tidy(en) && tidy(bn) ? { en: tidy(en), bn: tidy(bn) } : null;
}

const SHOWN = (n: number | null) => (n === null ? 'none' : String(n));

/**
 * The AI's input (Q-092): the week's dates and each number with the week before in brackets — aggregates only, no
 * person, request, place or time stamp. The caller passes it through `redact()` all the same (CLAUDE.md rule 4).
 */
export function summaryInput(summary: Pick<WeeklySummary, 'week' | 'numbers' | 'previous'>): string {
  const { numbers: now, previous: before } = summary;
  const line = (label: string, key: keyof WeekNumbers) => `${label}: ${SHOWN(now[key])} (${SHOWN(before[key])})`;
  return [
    `Week: ${summary.week} to ${addDays(summary.week, 6)} (the week before in brackets)`,
    line('Requests posted', 'requests'),
    line('Requests where a donor said "I can help"', 'accepted'),
    line('Donations confirmed by donors', 'donations'),
    line('Requests closed as fulfilled', 'fulfilled'),
    line('Median minutes to the first "I can help" (urgent requests in the pilot district)', 'firstAcceptMin'),
    line('New members', 'registrations'),
    line('New donors', 'newDonors'),
    line('Campus drive sign-ups', 'campaignSignups'),
  ].join('\n');
}
