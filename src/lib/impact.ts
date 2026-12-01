/**
 * F-1001 · live impact numbers on the landing page (SCR-P01 block 4, Q-079). `GET /public/stats` is the stats job's
 * public snapshot (practice area excluded, cached 5 minutes, 503 before the first run). Anything but a well-formed
 * answer means "no numbers" and the block is not shown — never a made-up number.
 */
import { BLOOD_GROUPS, type BloodGroup } from '@convex/rules/compatibility';

export type ImpactNumbers = {
  donorsByGroup: Record<BloodGroup, number>;
  donorsLive: number;
  requestsHelped: number;
  donationsConfirmed: number;
  updatedAt: number;
};

/** The snapshot is rebuilt every 5 minutes (crons.ts) and cached as long: asking more often gets the same numbers. */
export const IMPACT_REFRESH_MS = 5 * 60 * 1000;

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

/** The endpoint's answer, checked field by field; null when anything is missing or not a count. */
export function parseImpact(body: unknown): ImpactNumbers | null {
  if (typeof body !== 'object' || body === null) return null;
  const { donorsByGroup, donorsLive, requestsHelped, donationsConfirmed, updatedAt } = body as Record<string, unknown>;
  if (!isCount(donorsLive) || !isCount(requestsHelped) || !isCount(donationsConfirmed) || !isCount(updatedAt)) {
    return null;
  }
  if (typeof donorsByGroup !== 'object' || donorsByGroup === null) return null;
  const byGroup = {} as Record<BloodGroup, number>;
  for (const group of BLOOD_GROUPS) {
    const n = (donorsByGroup as Record<string, unknown>)[group];
    if (!isCount(n)) return null;
    byGroup[group] = n;
  }
  return { donorsByGroup: byGroup, donorsLive, requestsHelped, donationsConfirmed, updatedAt };
}

/** One request to `<siteUrl>/public/stats`; null on 503 (no run yet), any other failure, offline or a bad answer. */
export async function fetchImpact(siteUrl: string, fetcher: typeof fetch = fetch): Promise<ImpactNumbers | null> {
  try {
    const res = await fetcher(`${siteUrl}/public/stats`);
    return res.ok ? parseImpact(await res.json()) : null;
  } catch {
    return null;
  }
}
