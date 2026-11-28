/**
 * Privacy & my data (SCR-M07, F-603, story D07, PRD §5.9, Q-049). Pure TypeScript, no Convex imports: who saw my
 * number (by the reveal's reason), when a requested deletion falls due (S-27), and how long a download link lives.
 */
import { DAY_MS } from './time';

/** "Download my data" — the link (and the file behind it) lives 24 hours (specs SCR-M07, `exports` row). */
export const EXPORT_LINK_MS = DAY_MS;

export type RevealReason =
  'confirmed_slot' | 'volunteer_hotline' | 'volunteer_optin_call' | 'admin_reveal' | 'volunteer_case';
export type RevealSubjectRole = 'donor' | 'requester' | 'volunteer' | 'member';

/** Who the person who saw my number was to me, from the reveal's reason and my role in it. */
export type ViewerRole = 'requester' | 'donor' | 'volunteer' | 'admin';

/**
 * A confirmed place shows numbers both ways (the family sees the donor's, the donor the family's); the hotline shows
 * a volunteer to the family; a case or an opt-in call shows a number to a volunteer; an admin reveal to an admin.
 */
export function viewerRoleOf(reason: RevealReason, subjectRole: RevealSubjectRole): ViewerRole {
  switch (reason) {
    case 'confirmed_slot':
      return subjectRole === 'donor' ? 'requester' : 'donor';
    case 'volunteer_hotline':
      return 'requester';
    case 'volunteer_case':
    case 'volunteer_optin_call':
      return 'volunteer';
    case 'admin_reveal':
      return 'admin';
  }
}

/** When the personal data of an account whose deletion was requested at `requestedAt` is removed (S-27 days). */
export function deletionDueAt(requestedAt: number, deletionDays: number): number {
  return requestedAt + deletionDays * DAY_MS;
}

/** Whether a requested deletion has fallen due. */
export function deletionDue(requestedAt: number, deletionDays: number, now: number): boolean {
  return now >= deletionDueAt(requestedAt, deletionDays);
}
