/**
 * Request and reveal limits — PRD §5.8, specs §6.10. Pure TypeScript, no Convex imports; every number comes from
 * `Settings`. The server counts (open requests; requests since `dhakaMonthStart(now)`; numbers shown today) and passes
 * the counts in.
 */
import type { Settings } from './settings';

export type LimitRules = Pick<
  Settings,
  'openRequestsUnverified' | 'openRequestsVerified' | 'requestsPerMonth' | 'volunteerRequestsPerMonth'
>;

export type CanCreateRequest =
  | { ok: true }
  | { ok: false; code: 'ERR_OPEN_REQUEST_LIMIT'; params: { count: number } }
  | { ok: false; code: 'ERR_MONTHLY_REQUEST_LIMIT' };

/**
 * May this account open one more request?
 * - open requests: S-22 unverified (1) / verified (2) phone;
 * - this calendar month: S-22 per account (5), or the volunteer allowance (20) when a volunteer posts.
 * `ERR_MONTHLY_REQUEST_LIMIT` shows the helpline, which the app fetches on tap (D-R3) — never sent in params.
 */
export function canCreateRequest(
  profile: { phoneVerified: boolean; volunteer: boolean },
  counts: { open: number; thisMonth: number },
  rules: LimitRules,
): CanCreateRequest {
  const openLimit = profile.phoneVerified ? rules.openRequestsVerified : rules.openRequestsUnverified;
  if (counts.open >= openLimit) return { ok: false, code: 'ERR_OPEN_REQUEST_LIMIT', params: { count: counts.open } };
  const monthlyLimit = profile.volunteer ? rules.volunteerRequestsPerMonth : rules.requestsPerMonth;
  if (counts.thisMonth >= monthlyLimit) return { ok: false, code: 'ERR_MONTHLY_REQUEST_LIMIT' };
  return { ok: true };
}

/**
 * S-23: a requester is shown at most `revealsPerRequesterPerDay` donors' numbers a Dhaka day. Past it, a donor who
 * says yes is still confirmed and gets the family's number ("Please contact the family now"); the family sees
 * "{{name}} will call you" (Q-036). `shownToday` counts donors' numbers already shown to this requester today.
 */
export function requesterGetsNumber(shownToday: number, rules: Pick<Settings, 'revealsPerRequesterPerDay'>): boolean {
  return shownToday < rules.revealsPerRequesterPerDay;
}

/**
 * Reveals made by a volunteer or an admin (PRD §5.8 "admin/volunteer number reveals"): numbers they see. Not a
 * confirmed slot, and not the hotline, where the family sees the volunteer's number (Q-045).
 */
export const STAFF_REVEAL_REASONS = ['volunteer_optin_call', 'admin_reveal', 'volunteer_case'] as const;

/**
 * S-24: the volunteer's or admin's reveal that goes past `revealFlagPerDay` in a Dhaka day puts one `reveal_volume`
 * flag in the moderation queue — once a day, on the first reveal over the line. Nothing is blocked.
 */
export function revealVolumeFlagDue(staffRevealsToday: number, rules: Pick<Settings, 'revealFlagPerDay'>): boolean {
  return staffRevealsToday === rules.revealFlagPerDay + 1;
}
