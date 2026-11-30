/**
 * Free-tier usage (specs SCR-A08, PRD F-911, ADRs §3; Q-067) — pure helpers: where a measured value stands against
 * its free limit (warning and critical shares are the S-30 settings), the Asia/Dhaka month a manual count belongs
 * to, and the stored size of a document for the database-storage estimate.
 */
import { dhakaDate } from './time';

export type UsageStatus = 'ok' | 'warn' | 'critical';

/** The whole-number share of the limit used (a limit of 0 or less counts as used up). */
export function usagePct(used: number, limit: number): number {
  if (limit <= 0) return 100;
  return Math.floor((Math.max(0, used) * 100) / limit);
}

/** OK below `warnPct`; warning from `warnPct`; critical from `criticalPct` (S-30, 70 / 90). */
export function usageStatus(used: number, limit: number, warnPct: number, criticalPct: number): UsageStatus {
  if (limit <= 0) return 'critical';
  const share = Math.max(0, used) * 100;
  if (share >= limit * criticalPct) return 'critical';
  if (share >= limit * warnPct) return 'warn';
  return 'ok';
}

/** "YYYY-MM" of a moment in Asia/Dhaka — the month a monthly count (EAS Update users) belongs to. */
export function dhakaMonth(timestamp: number): string {
  return dhakaDate(timestamp).slice(0, 7);
}

/** About how many bytes a document takes: its JSON in UTF-8 (the database keeps a similar encoding). */
export function documentBytes(doc: unknown): number {
  const json = JSON.stringify(doc) ?? '';
  let bytes = 0;
  for (let i = 0; i < json.length; i += 1) {
    const code = json.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4; // a surrogate pair is one 4-byte character
      i += 1;
    } else bytes += 3;
  }
  return bytes;
}
