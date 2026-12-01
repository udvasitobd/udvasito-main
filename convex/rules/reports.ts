/**
 * Reports (specs SCR-C01, §6 `reports.create`; PRD §5.8, F-801; story D08; Q-035). Pure: what a report does on its
 * own before an admin looks at it. VAL-17 (the form) lives in `validation.ts`.
 *
 * A report is "linked" when the two people met through the request it names: the subject posted it and the reporter
 * was alerted to it or was the volunteer shown to the family (`requester`), the reporter posted it and the subject was
 * alerted to it (`donor`), or the reporter posted it and the subject was the volunteer shown (`volunteer`, V09,
 * Q-045). Only a linked report freezes anything, so nobody can freeze a stranger's account by typing an id.
 * Someone who answered the request from a shared link (`fromLink`, Q-077) met its poster too, but chose the request
 * themselves — anyone can — so their report goes to the moderators and freezes nothing on its own.
 */
import type { ReportReason } from './validation';

export type ReportLink = 'requester' | 'fromLink' | 'donor' | 'volunteer' | 'none';
export type ReportAutoAction = 'account_frozen' | 'reveals_frozen';
export type ReportSeverity = 'high' | 'medium' | 'low';

/** SCR-C01: "Block this person" starts on for "Asked for money" and "Harassment". */
export function blockByDefault(reason: ReportReason): boolean {
  return reason === 'money' || reason === 'harassment';
}

/**
 * PRD §5.8 freeze triggers: "Asked for money" → the reported account is frozen at once (G-10); "Fake request" from a
 * donor confirmed on that request → contact details on that request are paused (G-09).
 */
export function reportAutoAction(input: {
  reason: ReportReason;
  link: ReportLink;
  reporterConfirmed: boolean;
}): ReportAutoAction | undefined {
  if (input.link === 'none' || input.link === 'fromLink') return undefined;
  if (input.reason === 'money') return 'account_frozen';
  if (input.reason === 'fake' && input.link === 'requester' && input.reporterConfirmed) return 'reveals_frozen';
  return undefined;
}

/** The moderation queue's order (SCR-A02: open first, severity, then age): money and freezes first. */
export function reportSeverity(reason: ReportReason, autoAction: ReportAutoAction | undefined): ReportSeverity {
  if (autoAction !== undefined || reason === 'money') return 'high';
  if (reason === 'fake' || reason === 'harassment') return 'medium';
  return 'low';
}
