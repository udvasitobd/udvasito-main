/**
 * Moderation decisions (specs SCR-A02, SCR-A03, §6.4 `admin.moderation.*`; PRD F-803; story A02; Q-064). Pure, so the
 * screen offers only what the server accepts and every effect is unit-tested.
 *
 * A decision closes the item. Automatic pauses (an "asked for money" report freezes the account; a confirmed donor's
 * "fake request" report pauses the request's contact details) are lifted only when the pause came from this item's
 * reports and the admin chooses to; "Restore" always lifts them.
 */
import { MAX_SUSPEND_DAYS } from './people';

export const DECISIONS = ['dismiss', 'warn', 'hide_request', 'suspend', 'ban', 'restore'] as const;
export type Decision = (typeof DECISIONS)[number];

export type Severity = 'high' | 'medium' | 'low';
export type ProfileStatus = 'active' | 'frozen' | 'suspended' | 'banned' | 'deletion_pending' | 'underage_blocked';

/** What the screen and the server know about an item before deciding it. */
export type ItemFacts = {
  /** The item is about a person (reports and flags always are). */
  subjectStatus: ProfileStatus | null;
  /** The deciding admin is the subject: someone else must decide (Q-064). */
  subjectIsCaller: boolean;
  /** The caller may change the subject's status (`rules/people.ts` `mayManage`). */
  mayManageSubject: boolean;
  /** The item names a request that the subject posted (or there is no subject). */
  requestOfSubject: boolean;
  requestHidden: boolean;
  /** This item's report froze the account, and the account is still frozen. */
  accountPausedHere: boolean;
  /** This item's report paused the request's contact details, and they are still paused. */
  revealsPausedHere: boolean;
};

/** A person whose deletion or age block runs its own course is never warned or changed here (as SCR-A05). */
const CHANGEABLE: readonly ProfileStatus[] = ['active', 'frozen', 'suspended', 'banned'];

/** The decisions this admin may take on an open item, in the panel's order. */
export function allowedDecisions(f: ItemFacts): Decision[] {
  if (f.subjectIsCaller) return [];
  const status = f.subjectStatus;
  const changeable = status !== null && CHANGEABLE.includes(status);
  const manage = changeable && f.mayManageSubject;
  const allowed: Decision[] = ['dismiss'];
  if (changeable) allowed.push('warn');
  if (f.requestOfSubject && !f.requestHidden) allowed.push('hide_request');
  if (manage && (status === 'active' || status === 'frozen')) allowed.push('suspend');
  if (manage && status !== 'banned') allowed.push('ban');
  if (manage && status !== 'active') allowed.push('restore');
  return allowed;
}

/** Whether the panel shows "Lift the automatic pause" for this decision (default on). */
export function offersLift(decision: Decision, f: ItemFacts): boolean {
  if (decision === 'dismiss' || decision === 'warn') return f.accountPausedHere || f.revealsPausedHere;
  // A hidden request is closed and out of sight; only the account pause matters.
  if (decision === 'hide_request') return f.accountPausedHere;
  return false;
}

/** The message the subject gets (NTF-14 "{{action}}: {{reason}}"), or none. */
export type Notice = 'restored' | 'reveals_restored' | 'warned' | 'request_removed' | 'suspended' | 'banned';

export type Effects = {
  /** The subject's new status, when it changes. */
  status?: 'active' | 'suspended' | 'banned';
  hideRequest: boolean;
  unhideRequest: boolean;
  /** Contact details on the item's request are shown again. */
  unpauseReveals: boolean;
  notice: Notice | null;
};

/**
 * What a decision does. `lift` is the admin's choice where `offersLift` is true (ignored elsewhere).
 * "Dismiss" tells the person only when it lifts a pause they could see — otherwise a message would tell them they
 * were reported, which can put the reporter at risk (Q-064).
 */
export function decisionEffects(decision: Decision, f: ItemFacts, lift: boolean): Effects {
  const liftAccount = lift && offersLift(decision, f) && f.accountPausedHere;
  const liftReveals = lift && offersLift(decision, f) && f.revealsPausedHere && decision !== 'hide_request';
  const base: Effects = {
    ...(liftAccount ? { status: 'active' as const } : {}),
    hideRequest: false,
    unhideRequest: false,
    unpauseReveals: liftReveals,
    notice: null,
  };
  switch (decision) {
    case 'dismiss':
      return { ...base, notice: liftAccount ? 'restored' : liftReveals ? 'reveals_restored' : null };
    case 'warn':
      return { ...base, notice: 'warned' };
    case 'hide_request':
      return { ...base, hideRequest: true, notice: 'request_removed' };
    case 'suspend':
      return {
        status: 'suspended',
        hideRequest: false,
        unhideRequest: false,
        unpauseReveals: false,
        notice: 'suspended',
      };
    case 'ban':
      return { status: 'banned', hideRequest: false, unhideRequest: false, unpauseReveals: false, notice: 'banned' };
    case 'restore':
      return {
        status: 'active',
        hideRequest: false,
        unhideRequest: f.requestOfSubject && f.requestHidden,
        unpauseReveals: f.revealsPausedHere,
        notice: 'restored',
      };
  }
}

/** SCR-A03 "Suspend (1–30 days)": a whole number of days. */
export function suspendDaysValid(days: number | undefined): days is number {
  return days !== undefined && Number.isInteger(days) && days >= 1 && days <= MAX_SUSPEND_DAYS;
}

const SEVERITY_RANK: Record<Severity, number> = { high: 0, medium: 1, low: 2 };

type Queued = { status: 'open' | 'decided'; severity: Severity; createdAt: number; decidedAt: number | null };

/** SCR-A02 order: open items first, by severity, then oldest first; decided items most recently decided first. */
export function queueOrder<T extends Queued>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => {
    if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
    if (a.status === 'decided') return (b.decidedAt ?? 0) - (a.decidedAt ?? 0);
    return SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || a.createdAt - b.createdAt;
  });
}
