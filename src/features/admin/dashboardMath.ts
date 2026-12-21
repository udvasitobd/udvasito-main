/**
 * Small pure helpers for SCR-A01 (Dashboard): what the phone works out from the stats snapshot with its own clock,
 * and the shapes of the charts. No React here, so it is unit-tested.
 */
import type { CoverageHour } from '@convex/rules/stats';

/** "Waiting over 15 min" (specs SCR-A01 copy `admin.waiting15`): matches the words on the card. */
export const WAITING_MINUTES = 15;
/** PRD G1 targets, shown as text on the Speed card. */
export const TARGET_FIRST_WAVE_SEC = 60;
export const TARGET_FIRST_ACCEPT_MIN = 15;

/** Open requests without a confirmed donor whose search began more than `minutes` ago. */
export function waitingCount(since: readonly number[], now: number, minutes = WAITING_MINUTES): number {
  return since.filter((t) => now - t > minutes * 60_000).length;
}

export type CoverageState = 'full' | 'some' | 'none' | 'noData';

/** One hour of the coverage strip: a volunteer on duty on every sampled day, some, none, or no samples yet. */
export function coverageState(hour: CoverageHour): CoverageState {
  if (hour.sampledDays === 0) return 'noData';
  if (hour.coveredDays === hour.sampledDays) return 'full';
  return hour.coveredDays === 0 ? 'none' : 'some';
}

/** Hours (0–23) that had no volunteer on at least one sampled day. */
export function gapHours(coverage: readonly CoverageHour[]): number[] {
  return coverage.filter((h) => h.sampledDays > 0 && h.coveredDays < h.sampledDays).map((h) => h.hour);
}

const two = (n: number) => String(n).padStart(2, '0');

/** [2, 3, 4, 5, 14] → "02–05, 14" (Western digits; the screen turns them into Bangla digits when needed). */
export function hourRanges(hours: readonly number[]): string {
  const sorted = [...new Set(hours)].sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < sorted.length; i += 1) {
    const start = sorted[i]!;
    let end = start;
    while (sorted[i + 1] === end + 1) {
      end += 1;
      i += 1;
    }
    parts.push(end === start ? two(start) : `${two(start)}–${two(end)}`);
  }
  return parts.join(', ');
}

/** The height of a bar, at least 2 dp when the value is above 0 so a small group stays visible. */
export function barHeight(value: number, max: number, full: number): number {
  if (value <= 0 || max <= 0) return 0;
  return Math.max(2, Math.round((value / max) * full));
}

/** SVG polyline points for `values` across `width` × `height` (0 at the bottom; 2 dp margin for the stroke). */
export function sparkPoints(values: readonly number[], width: number, height: number): string {
  if (values.length === 0 || width <= 0) return '';
  const max = Math.max(1, ...values);
  const step = values.length === 1 ? 0 : width / (values.length - 1);
  const usable = height - 4;
  return values.map((v, i) => `${round(i * step)},${round(2 + usable - (v / max) * usable)}`).join(' ');
}

const round = (n: number) => Math.round(n * 10) / 10;

/** A whole number of seconds, or minutes to one decimal place below 10 (medians come as halves). */
export function roundSeconds(sec: number): number {
  return Math.round(sec);
}
export function roundMinutes(min: number): number {
  return min < 10 ? Math.round(min * 10) / 10 : Math.round(min);
}
