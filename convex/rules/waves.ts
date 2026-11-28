/**
 * Waves — PRD §5.4, specs §6.10. Pure TypeScript, no Convex imports. Sizes come from S-08, the number of waves from
 * S-10 and the time between waves from S-09 (by urgency). Compatible groups join only in the final wave (S-11).
 */
import type { Urgency } from './request';
import type { Settings } from './settings';

const MINUTE_MS = 60 * 1000;

/**
 * How many new donors wave `waveIndex` (1-based) alerts: its S-08 size minus the donors who opened an earlier alert
 * but have not answered yet (they are still deciding). 0 outside waves 1…S-10.
 */
export function nextWaveSize(
  waveIndex: number,
  openedUnanswered: number,
  settings: Pick<Settings, 'waveSizes' | 'waveCount'>,
): number {
  if (!Number.isInteger(waveIndex) || waveIndex < 1 || waveIndex > settings.waveCount) return 0;
  const size = settings.waveSizes[waveIndex - 1] ?? 0;
  return Math.max(0, size - Math.max(0, openedUnanswered));
}

/** The final wave is wave S-10; only it adds compatible groups (S-11). */
export function isFinalWave(waveIndex: number, settings: Pick<Settings, 'waveCount'>): boolean {
  return waveIndex >= settings.waveCount;
}

/** Time from one wave to the next — and from the final wave to escalation — for the request's urgency (S-09). */
export function waveIntervalMs(urgency: Urgency, settings: Pick<Settings, 'waveIntervalMin'>): number {
  return settings.waveIntervalMin[urgency] * MINUTE_MS;
}

/**
 * What follows wave `waveIndex`, sent at `sentAt`: the next wave at `at`, or — after the final wave — escalation
 * (`internal.matching.escalate`) at `at`. Both wait one S-09 interval.
 */
export function afterWave(
  waveIndex: number,
  sentAt: number,
  urgency: Urgency,
  settings: Pick<Settings, 'waveCount' | 'waveIntervalMin'>,
): { kind: 'wave'; wave: number; at: number } | { kind: 'escalate'; at: number } {
  const at = sentAt + waveIntervalMs(urgency, settings);
  return isFinalWave(waveIndex, settings) ? { kind: 'escalate', at } : { kind: 'wave', wave: waveIndex + 1, at };
}

/**
 * When escalation is due for a search that started at `publishedAt` (publish or reopen): S-10 intervals later — the
 * end of the final wave's interval when the waves keep their schedule. "Not sure" requests alert no donor (PRD §5.2),
 * so they have no waves and escalate then; a claim released after it escalates then too (Q-047).
 */
export function escalationDueAt(
  publishedAt: number,
  urgency: Urgency,
  settings: Pick<Settings, 'waveCount' | 'waveIntervalMin'>,
): number {
  return publishedAt + settings.waveCount * waveIntervalMs(urgency, settings);
}
