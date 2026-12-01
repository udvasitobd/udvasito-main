/**
 * The only door to phone numbers (PRD §3.3, specs §6.0, CLAUDE.md rule 2).
 *
 * - `ownPhone` returns the caller's own number (profiles.me) — not a reveal.
 * - `ownVerifiedPhone` returns the number Telegram/WhatsApp shared for the caller's own verification row.
 * - `verifierHint` returns the last 4 digits only — all an in-person verifier ever sees (D-R1).
 * - `phoneVerifiedElsewhere` and `isOwnVerifiedPhone` compare numbers on the server and return only yes/no.
 * - `revealPhone` returns another person's number and, in the same transaction, writes a `contactReveals` row (once
 *   per viewer + request + subject + reason) and an audit entry. Functions marked 📞 in specs §6 must use it.
 * - `grantReveal` writes the same row and audit entry without returning a number (`responses.accept` grants both
 *   sides of a confirmed slot; each side reads its number later).
 * - `requestContactFor` returns a request's contact number to a viewer holding a live `confirmed_slot` reveal of the
 *   requester (`responses.getForDonor`); nobody else ever gets it from here.
 * - `revealCaseContact` / `caseContactFor` give a volunteer or admin a request's contact number (SCR-V03, PRD §3.3), with a
 *   `volunteer_case` reveal and audit entry once per request, while the request is open.
 * - `hotlinePhoneFor` returns an on-duty volunteer's number to the family the hotline showed it to, while the request
 *   is open (V09); `endHotlineReveals` stops it when the request closes.
 * - `handOverReveals` moves the numbers shared on a volunteer's post to the family that takes it over (Q-080).
 * - Limits (PRD §5.8): `donorNumbersShownToday` feeds S-23; a volunteer's or admin's reveal past S-24 in a day puts a
 *   `reveal_volume` flag in the moderation queue (`grantReveal`).
 * The number never goes into the audit `meta`, events, logs or errors.
 */
import type { Doc, Id } from '../_generated/dataModel';
import type { MutationCtx, QueryCtx } from '../_generated/server';
import { requesterGetsNumber, revealVolumeFlagDue, STAFF_REVEAL_REASONS } from '../rules/limits';
import { dhakaDayStart } from '../rules/time';
import { checkReason, phoneLast4 } from '../rules/validation';
import { writeAudit, type AuditAction } from './audit';
import { blockedEitherWay } from './blocks';
import { appError } from './errors';
import { getSettings } from './settings';

export type RevealReason = Doc<'contactReveals'>['reason'];
export type RevealSubjectRole = Doc<'contactReveals'>['subjectRole'];

/** Audit action for each reveal reason (specs §6.9). */
export const REVEAL_AUDIT_ACTION: Record<RevealReason, AuditAction> = {
  confirmed_slot: 'contact_revealed',
  volunteer_hotline: 'contact_revealed',
  volunteer_case: 'volunteer_case_opened',
  volunteer_optin_call: 'volunteer_optin_revealed',
  admin_reveal: 'admin_phone_revealed',
};

/** Reasons that need a typed reason (VAL-18) from the viewer. */
export const REVEAL_NEEDS_REASON_TEXT: ReadonlySet<RevealReason> = new Set(['admin_reveal', 'volunteer_optin_call']);

const STAFF_REVEALS: ReadonlySet<RevealReason> = new Set<RevealReason>(STAFF_REVEAL_REASONS);

/** Reveals made to `viewerId` since the start of today in Dhaka (by_viewer; newest rows only). */
async function revealsToday(ctx: QueryCtx, viewerId: Id<'profiles'>, now: number) {
  return ctx.db
    .query('contactReveals')
    .withIndex('by_viewer', (q) => q.eq('viewerId', viewerId).gte('_creationTime', dhakaDayStart(now)))
    .collect();
}

/** S-23: how many donors' numbers were shown to this requester today (confirmed slots). */
export async function donorNumbersShownToday(ctx: QueryCtx, requesterId: Id<'profiles'>, now: number): Promise<number> {
  const rows = await revealsToday(ctx, requesterId, now);
  return rows.filter((r) => r.reason === 'confirmed_slot' && r.subjectRole === 'donor').length;
}

/** Whether the requester was ever shown this donor's number on this request (expired or not). */
export async function slotRevealExists(
  ctx: QueryCtx,
  input: { viewerId: Id<'profiles'>; subjectId: Id<'profiles'>; requestId: Id<'requests'> },
): Promise<boolean> {
  const rows = await ctx.db
    .query('contactReveals')
    .withIndex('by_viewer_request', (q) => q.eq('viewerId', input.viewerId).eq('requestId', input.requestId))
    .collect();
  return rows.some((r) => r.subjectId === input.subjectId && r.reason === 'confirmed_slot');
}

export function ownPhone(profile: Doc<'profiles'>): string {
  return profile.phone;
}

/** The contact number the requester typed on their own request (their "Download my data" file); never anyone else's. */
export function ownRequestPhone(profile: Doc<'profiles'>, request: Doc<'requests'>): string | null {
  return request.requesterId === profile._id && request.contactPhone !== '' ? request.contactPhone : null;
}

/**
 * Whether a request's contact number is the caller's own verified number (`requests.contactPhoneVerified`). Compared
 * on the server; only yes/no leaves this file.
 */
export function isOwnVerifiedPhone(profile: Doc<'profiles'>, phone: string): boolean {
  return profile.phoneVerified && profile.phone === phone;
}

/** The number shared by Telegram/WhatsApp on the caller's own row (`phoneVerification.status`, SCR-O04 mismatch). */
export function ownVerifiedPhone(row: Doc<'phoneVerifications'>): string | undefined {
  return row.verifiedPhone;
}

/** Last 4 digits of a member's number — `phoneVerification.lookupInPerson` (D-R1). Never the full number. */
export function verifierHint(profile: Doc<'profiles'>): string {
  return phoneLast4(profile.phone);
}

/**
 * Whether `phone` is already verified on another account in the same area (real or practice). One verified account
 * per number (ERR_PHONE_IN_USE, Q-015).
 */
export async function phoneVerifiedElsewhere(
  ctx: QueryCtx,
  profile: Doc<'profiles'>,
  phone: string = profile.phone,
): Promise<boolean> {
  const owners = await ctx.db
    .query('profiles')
    .withIndex('by_phone', (q) => q.eq('phone', phone))
    .collect();
  return owners.some((other) => other._id !== profile._id && other.phoneVerified && other.isDemo === profile.isDemo);
}

export type RevealInput = {
  viewer: Doc<'profiles'>;
  subject: Doc<'profiles'>;
  subjectRole: RevealSubjectRole;
  /** Absent only for an admin reveal from a person's page (SCR-A05, Q-043). */
  requestId?: Id<'requests'>;
  reason: RevealReason;
  reasonText?: string;
  expiresAt: number;
};

export async function revealPhone(ctx: MutationCtx, input: RevealInput): Promise<string> {
  await grantReveal(ctx, input);
  return input.subject.phone;
}

export async function grantReveal(ctx: MutationCtx, input: RevealInput): Promise<void> {
  const { viewer, subject } = input;
  if (viewer.isDemo !== subject.isDemo) throw appError('ERR_DEMO_ISOLATION');
  // VAL-18: a trimmed reason of 5–200 characters where one is required; the trimmed text is what gets stored.
  let reasonText = input.reasonText?.trim() || undefined;
  if (REVEAL_NEEDS_REASON_TEXT.has(input.reason)) {
    const checked = checkReason(input.reasonText ?? '');
    if (!checked.ok) throw appError('ERR_VALIDATION', undefined, checked.error.field, checked.error.messageKey);
    reasonText = checked.value;
  }

  // A reveal tied to a request is written once and only lengthened; one without a request (an admin looking a
  // person up) is a new row and audit entry every time.
  const existing =
    input.requestId === undefined
      ? []
      : await ctx.db
          .query('contactReveals')
          .withIndex('by_viewer_request', (q) => q.eq('viewerId', viewer._id).eq('requestId', input.requestId))
          .collect();
  const already = existing.find((r) => r.subjectId === subject._id && r.reason === input.reason);

  if (already) {
    if (already.expiresAt < input.expiresAt) await ctx.db.patch(already._id, { expiresAt: input.expiresAt });
  } else {
    await ctx.db.insert('contactReveals', {
      ...(input.requestId !== undefined ? { requestId: input.requestId } : {}),
      viewerId: viewer._id,
      subjectId: subject._id,
      subjectRole: input.subjectRole,
      reason: input.reason,
      ...(reasonText !== undefined ? { reasonText } : {}),
      expiresAt: input.expiresAt,
      isDemo: viewer.isDemo,
    });
    await writeAudit(ctx, {
      actor: { profileId: viewer._id, role: viewer.role },
      isDemo: viewer.isDemo,
      action: REVEAL_AUDIT_ACTION[input.reason],
      targetType: 'profile',
      targetId: subject._id,
      ...(reasonText !== undefined ? { reason: reasonText } : {}),
      meta: { requestId: input.requestId ?? null, subjectRole: input.subjectRole, revealReason: input.reason },
    });
    if (STAFF_REVEALS.has(input.reason)) await flagRevealVolume(ctx, viewer);
  }
}

/** S-24: one `reveal_volume` flag on the first volunteer/admin reveal past the day's line; nothing is blocked. */
async function flagRevealVolume(ctx: MutationCtx, viewer: Doc<'profiles'>): Promise<void> {
  const now = Date.now();
  const staffToday = (await revealsToday(ctx, viewer._id, now)).filter((r) => STAFF_REVEALS.has(r.reason)).length;
  if (!revealVolumeFlagDue(staffToday, await getSettings(ctx))) return;
  await ctx.db.insert('moderationItems', {
    type: 'flag',
    kind: 'reveal_volume',
    subjectId: viewer._id,
    severity: 'medium',
    status: 'open',
    isDemo: viewer.isDemo,
  });
}

/** Reveals whose end moves with the request (confirmed slots; the hotline also ends at close — `endHotlineReveals`). */
const FOLLOW_REQUEST: ReadonlySet<RevealReason> = new Set<RevealReason>(['confirmed_slot', 'volunteer_hotline']);

/**
 * Moves when the contact details of a request's confirmed slots (and hotline volunteers) stop showing, only `earlier`
 * (a close) or only `later` (a reopen, a later needed-by — Q-032). A number that has already stopped showing never
 * comes back.
 */
export async function moveSlotRevealExpiry(
  ctx: MutationCtx,
  input: { requestId: Id<'requests'>; expiresAt: number; now: number; direction: 'earlier' | 'later' },
): Promise<void> {
  const { expiresAt, now, direction } = input;
  const reveals = await ctx.db
    .query('contactReveals')
    .withIndex('by_request', (q) => q.eq('requestId', input.requestId))
    .collect();
  for (const reveal of reveals) {
    if (!FOLLOW_REQUEST.has(reveal.reason) || reveal.expiresAt <= now) continue;
    const move = direction === 'earlier' ? reveal.expiresAt > expiresAt : reveal.expiresAt < expiresAt;
    if (move) await ctx.db.patch(reveal._id, { expiresAt });
  }
}

/**
 * A family takes over a volunteer's post (`requests.claimFamilyPost`, Q-080). The numbers shared on the request move to
 * the new owner, each as a new reveal with its audit entry, ending when the old one would have:
 * - a donor shown the family's number (a `confirmed_slot` reveal of the requester) keeps it, now of the family;
 * - a donor's number shown to the volunteer is shown to the family within S-23 — otherwise that donor calls them;
 * - an on-duty volunteer's number the hotline showed is shown to the family.
 * Every reveal the volunteer holds on the request ends. A case another volunteer opened stays as it was; they open it
 * again to see the number (a `volunteer_case` reveal of the family).
 */
export async function handOverReveals(
  ctx: MutationCtx,
  input: {
    request: Doc<'requests'>;
    from: Doc<'profiles'>;
    to: Doc<'profiles'>;
    now: number;
    /** Donors whose answers ended with the takeover (`releasePlacesOnTakeover`): their reveals end, none move. */
    released: ReadonlySet<Id<'profiles'>>;
  },
): Promise<void> {
  const { request, from, to, now, released } = input;
  const settings = await getSettings(ctx);
  const reveals = await ctx.db
    .query('contactReveals')
    .withIndex('by_request', (q) => q.eq('requestId', request._id))
    .collect();
  for (const reveal of reveals) {
    if (reveal.expiresAt <= now) continue;
    const ofFamily = reveal.subjectId === from._id && reveal.reason === 'confirmed_slot';
    if (!ofFamily && reveal.viewerId !== from._id) continue;
    await ctx.db.patch(reveal._id, { expiresAt: now });
    if (released.has(ofFamily ? reveal.viewerId : reveal.subjectId)) continue;
    const moved = { requestId: request._id, reason: reveal.reason, expiresAt: reveal.expiresAt };
    if (ofFamily) {
      const viewer = reveal.viewerId === to._id ? null : await ctx.db.get(reveal.viewerId);
      if (viewer) await grantReveal(ctx, { ...moved, viewer, subject: to, subjectRole: 'requester' });
      continue;
    }
    const shown =
      reveal.reason === 'volunteer_hotline' ||
      (reveal.reason === 'confirmed_slot' &&
        reveal.subjectRole === 'donor' &&
        requesterGetsNumber(await donorNumbersShownToday(ctx, to._id, now), settings));
    const subject = shown && reveal.subjectId !== to._id ? await ctx.db.get(reveal.subjectId) : null;
    if (subject) await grantReveal(ctx, { ...moved, viewer: to, subject, subjectRole: reveal.subjectRole });
  }
}

/** A volunteer's number is shown to the family only while the request is open (V09): it stops at close. */
export async function endHotlineReveals(ctx: MutationCtx, requestId: Id<'requests'>, now: number): Promise<void> {
  const reveals = await ctx.db
    .query('contactReveals')
    .withIndex('by_request', (q) => q.eq('requestId', requestId))
    .collect();
  for (const reveal of reveals)
    if (reveal.reason === 'volunteer_hotline' && reveal.expiresAt > now)
      await ctx.db.patch(reveal._id, { expiresAt: now });
}

/** Whether `viewer` holds an unexpired reveal of `subject` for this request and reason. */
export async function hasLiveReveal(
  ctx: QueryCtx,
  input: { viewerId: Id<'profiles'>; subjectId: Id<'profiles'>; requestId: Id<'requests'>; reason: RevealReason },
  now: number,
): Promise<boolean> {
  const rows = await ctx.db
    .query('contactReveals')
    .withIndex('by_viewer_request', (q) => q.eq('viewerId', input.viewerId).eq('requestId', input.requestId))
    .collect();
  return rows.some((r) => r.subjectId === input.subjectId && r.reason === input.reason && r.expiresAt > now);
}

/**
 * Numbers are never shown to an account that is not active (frozen pending review: read-only, Q-035) nor between two
 * people when either blocked the other (story D08).
 */
async function mayShowNumber(ctx: QueryCtx, viewer: Doc<'profiles'>, subjectId: Id<'profiles'>): Promise<boolean> {
  return viewer.status === 'active' && !(await blockedEitherWay(ctx, viewer._id, subjectId));
}

/**
 * The request's contact number for a confirmed donor (PRD §3.3): only with a live `confirmed_slot` reveal of the
 * requester, and never while contact details are paused after a report (`revealsFrozen`).
 */
export async function requestContactFor(
  ctx: QueryCtx,
  viewer: Doc<'profiles'>,
  request: Doc<'requests'>,
  now: number,
): Promise<string | undefined> {
  if (request.revealsFrozen || viewer.isDemo !== request.isDemo) return undefined;
  if (!(await mayShowNumber(ctx, viewer, request.requesterId))) return undefined;
  const live = await hasLiveReveal(
    ctx,
    { viewerId: viewer._id, subjectId: request.requesterId, requestId: request._id, reason: 'confirmed_slot' },
    now,
  );
  return live ? request.contactPhone : undefined;
}

/**
 * A confirmed donor's number for the request owner (SCR-M03, PRD §3.3): only with a live `confirmed_slot` reveal
 * (none exists when the donor chose "I'll call them", D16), and never while contact details are paused.
 */
export async function confirmedDonorPhoneFor(
  ctx: QueryCtx,
  viewer: Doc<'profiles'>,
  donor: Doc<'profiles'>,
  request: Doc<'requests'>,
  now: number,
): Promise<string | undefined> {
  if (request.revealsFrozen || viewer.isDemo !== request.isDemo || donor.isDemo !== request.isDemo) return undefined;
  if (!(await mayShowNumber(ctx, viewer, donor._id))) return undefined;
  const live = await hasLiveReveal(
    ctx,
    { viewerId: viewer._id, subjectId: donor._id, requestId: request._id, reason: 'confirmed_slot' },
    now,
  );
  return live ? donor.phone : undefined;
}

/**
 * An on-duty volunteer's number for the family the hotline showed it to (SCR-M03 item 4, V09): only while the request
 * is open, with a live `volunteer_hotline` reveal, never while contact details are paused, never across a block.
 */
export async function hotlinePhoneFor(
  ctx: QueryCtx,
  viewer: Doc<'profiles'>,
  volunteer: Doc<'profiles'>,
  request: Doc<'requests'>,
  now: number,
): Promise<string | undefined> {
  if (request.status === 'closed' || request.revealsFrozen) return undefined;
  if (viewer.isDemo !== request.isDemo || volunteer.isDemo !== request.isDemo) return undefined;
  if (!(await mayShowNumber(ctx, viewer, volunteer._id))) return undefined;
  const live = await hasLiveReveal(
    ctx,
    { viewerId: viewer._id, subjectId: volunteer._id, requestId: request._id, reason: 'volunteer_hotline' },
    now,
  );
  return live ? volunteer.phone : undefined;
}

/**
 * `volunteers.openCase` 📞 (SCR-V03): a volunteer or admin asks for the family's number. Writes the `volunteer_case`
 * reveal and audit entry (once per request; S-24 check) and returns the request's contact number. Not on a closed
 * request, not while contact details are paused, not across a block. Their own request needs no reveal.
 */
export async function revealCaseContact(
  ctx: MutationCtx,
  input: { viewer: Doc<'profiles'>; request: Doc<'requests'>; expiresAt: number },
): Promise<string> {
  const { viewer, request } = input;
  if (request.status === 'closed') throw appError('ERR_REQUEST_CLOSED');
  if (viewer._id === request.requesterId) return request.contactPhone;
  if (request.revealsFrozen) throw appError('ERR_REVEALS_FROZEN');
  if (await blockedEitherWay(ctx, viewer._id, request.requesterId)) throw appError('ERR_BLOCKED');
  const requester = await ctx.db.get(request.requesterId);
  if (!requester) throw appError('ERR_NOT_FOUND');
  await grantReveal(ctx, {
    viewer,
    subject: requester,
    subjectRole: 'requester',
    requestId: request._id,
    reason: 'volunteer_case',
    expiresAt: input.expiresAt,
  });
  return request.contactPhone;
}

/** The family's number on SCR-V03 once the case was opened (a live `volunteer_case` reveal), while the request is open. */
export async function caseContactFor(
  ctx: QueryCtx,
  viewer: Doc<'profiles'>,
  request: Doc<'requests'>,
  now: number,
): Promise<string | undefined> {
  if (request.status === 'closed' || viewer.isDemo !== request.isDemo) return undefined;
  if (viewer._id === request.requesterId) return request.contactPhone;
  if (request.revealsFrozen || !(await mayShowNumber(ctx, viewer, request.requesterId))) return undefined;
  const live = await hasLiveReveal(
    ctx,
    { viewerId: viewer._id, subjectId: request.requesterId, requestId: request._id, reason: 'volunteer_case' },
    now,
  );
  return live ? request.contactPhone : undefined;
}
