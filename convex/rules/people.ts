/**
 * Who may change whom on SCR-A05 (specs §3 SCR-A05 rules, Q-043). Pure, so the screen shows only the actions the
 * server will accept. The last-admin rule (`ERR_LAST_ADMIN`) needs the database and lives in `convex/_lib/admins.ts`.
 */
export type Role = 'member' | 'volunteer' | 'admin' | 'superadmin';

/** Roles an admin screen can give; a super-admin is made only from the CLI (`admin/bootstrap`). */
export const ASSIGNABLE_ROLES = ['member', 'volunteer', 'admin'] as const;
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

/** Suspension lengths offered on SCR-A05, in days; SCR-A03 allows 1 to 30. */
export const SUSPEND_DAYS = [3, 7, 14, 30] as const;
export const MAX_SUSPEND_DAYS = 30;

type Person = { id: string; role: Role };

/**
 * Nobody changes their own role or status here; a super-admin's role and status change only from the CLI; only a
 * super-admin changes an admin's.
 */
export function mayManage(caller: Person, target: Person): boolean {
  if (caller.id === target.id) return false;
  if (target.role === 'superadmin') return false;
  if (target.role === 'admin') return caller.role === 'superadmin';
  return caller.role === 'admin' || caller.role === 'superadmin';
}

/** The roles this caller may give this person (empty when they may not manage them). */
export function grantableRoles(caller: Person, target: Person): AssignableRole[] {
  if (!mayManage(caller, target)) return [];
  return ASSIGNABLE_ROLES.filter((role) => role !== 'admin' || caller.role === 'superadmin');
}

/** A suspension end chosen on SCR-A05 must lie after now and at most `MAX_SUSPEND_DAYS` ahead (one minute of slack). */
export function suspensionEndValid(until: number, now: number): boolean {
  return until > now && until <= now + MAX_SUSPEND_DAYS * 24 * 60 * 60 * 1000 + 60 * 1000;
}
