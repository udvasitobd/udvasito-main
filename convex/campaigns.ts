/**
 * Campus drives (F-708, US-V07, Q-078; SCR-V07, SCR-V08): admins start, rename, end and reopen a drive; approved
 * volunteers show its QR code (`<site>/?c=<CODE>`, drawn in the app) at their stall. `profiles.completeOnboarding`
 * keeps an open drive's code on a real adult's profile and `countSignup` adds one to the drive's `signups` just after.
 * Counting goes on while the switch is off (as the dashboard's 30-day list does); ending a drive stops it.
 *
 * - Only while `features.campaignStats` is on, and never in the Practice area: drives are real (posters, real
 *   sign-ups), so every function answers "not found" there (CLAUDE.md rule 6).
 * - A drive is never deleted and its code never changes (posters are printed with it); codes are kept in capitals.
 * - Every change writes audit `campaign_saved {code, change}`.
 */
import { v } from 'convex/values';

import type { Doc, Id } from './_generated/dataModel';
import { internalMutation, type QueryCtx } from './_generated/server';
import { writeAudit } from './_lib/audit';
import { adminMutation, volunteerQuery, type Caller } from './_lib/auth';
import { appError, validationError } from './_lib/errors';
import { getSetting } from './_lib/settings';
import { siteUrl } from './_lib/sharedLinks';
import { checkDriveCode, checkDriveName, checkShortText, normaliseDriveCode, type Checked } from './rules/validation';

export type Drive = {
  _id: Id<'campaigns'>;
  code: string;
  name: string;
  institution: string | null;
  active: boolean;
  signups: number;
  /** What the QR code holds: the site's home page with `?c=<CODE>` (captured by `src/lib/campaign.ts`). */
  link: string;
};

function driveOf(row: Doc<'campaigns'>): Drive {
  return {
    _id: row._id,
    code: row.code,
    name: row.name,
    institution: row.institution ?? null,
    active: row.active,
    signups: row.signups ?? 0,
    link: `${siteUrl().replace(/\/+$/, '')}/?c=${row.code}`,
  };
}

/** Drives exist only while `campaignStats` is on, and only for real accounts. */
async function assertDrives(ctx: QueryCtx, caller: Caller): Promise<void> {
  if (caller.isDemo || !(await getSetting(ctx, 'features')).campaignStats) throw appError('ERR_NOT_FOUND');
}

function valueOf<T>(checked: Checked<T>): T {
  if (!checked.ok) throw validationError(checked.error);
  return checked.value;
}

const byCode = (ctx: QueryCtx, code: string) =>
  ctx.db
    .query('campaigns')
    .withIndex('by_code', (q) => q.eq('code', code))
    .unique();

/** `campaigns.list` (SCR-V07): volunteers see the open drives; admins all of them, open first. Newest first. */
export const list = volunteerQuery({
  args: {},
  handler: async (ctx): Promise<Drive[]> => {
    await assertDrives(ctx, ctx.caller);
    const rows = (active: boolean) =>
      ctx.db
        .query('campaigns')
        .withIndex('by_active', (q) => q.eq('active', active))
        .order('desc')
        .collect();
    const open = await rows(true);
    const ended = ctx.caller.role === 'volunteer' ? [] : await rows(false);
    return [...open, ...ended].map(driveOf);
  },
});

/** `campaigns.get {code}` (SCR-V08): one drive by its code in any case — an ended one too (the screen says so). */
export const get = volunteerQuery({
  args: { code: v.string() },
  handler: async (ctx, { code }): Promise<Drive> => {
    await assertDrives(ctx, ctx.caller);
    const row = await byCode(ctx, normaliseDriveCode(code));
    if (!row) throw appError('ERR_NOT_FOUND');
    return driveOf(row);
  },
});

/** `campaigns.create` (SCR-V07 "New drive"): VAL-28 code (unique, in capitals), VAL-29 name, VAL-22 institution. */
export const create = adminMutation({
  args: { code: v.string(), name: v.string(), institution: v.optional(v.string()) },
  handler: async (ctx, args): Promise<{ code: string }> => {
    const { caller } = ctx;
    await assertDrives(ctx, caller);
    const code = valueOf(checkDriveCode(args.code));
    const name = valueOf(checkDriveName(args.name));
    const institution = valueOf(checkShortText(args.institution, 'institution'));
    if (await byCode(ctx, code)) throw validationError({ field: 'code', messageKey: 'validation.VAL-28.taken' });
    const campaignId = await ctx.db.insert('campaigns', {
      code,
      name,
      ...(institution !== undefined ? { institution } : {}),
      active: true,
      signups: 0,
    });
    await audit(ctx, caller, campaignId, code, 'created');
    return { code };
  },
});

/** `campaigns.update` (SCR-V08 "Edit drive"): the name and institution; the code never changes. */
export const update = adminMutation({
  args: { campaignId: v.id('campaigns'), name: v.string(), institution: v.optional(v.string()) },
  handler: async (ctx, args): Promise<null> => {
    const { caller } = ctx;
    await assertDrives(ctx, caller);
    const row = await ctx.db.get(args.campaignId);
    if (!row) throw appError('ERR_NOT_FOUND');
    const name = valueOf(checkDriveName(args.name));
    const institution = valueOf(checkShortText(args.institution, 'institution'));
    if (name === row.name && institution === row.institution) return null;
    await ctx.db.patch(row._id, { name, institution });
    await audit(ctx, caller, row._id, row.code, 'renamed');
    return null;
  },
});

/** `campaigns.setActive` (SCR-V08 "End drive" / "Reopen drive"): an ended drive's sign-ups are no longer counted. */
export const setActive = adminMutation({
  args: { campaignId: v.id('campaigns'), active: v.boolean() },
  handler: async (ctx, { campaignId, active }): Promise<null> => {
    const { caller } = ctx;
    await assertDrives(ctx, caller);
    const row = await ctx.db.get(campaignId);
    if (!row) throw appError('ERR_NOT_FOUND');
    if (row.active === active) return null;
    await ctx.db.patch(row._id, { active });
    await audit(ctx, caller, row._id, row.code, active ? 'reopened' : 'ended');
    return null;
  },
});

async function audit(
  ctx: Parameters<typeof writeAudit>[0],
  caller: Caller,
  campaignId: Id<'campaigns'>,
  code: string,
  change: 'created' | 'renamed' | 'ended' | 'reopened',
): Promise<void> {
  await writeAudit(ctx, {
    actor: { profileId: caller.profile._id, role: caller.role },
    isDemo: false, // drives are real (practice accounts never reach here)
    action: 'campaign_saved',
    targetType: 'campaign',
    targetId: campaignId,
    meta: { code, change },
  });
}

/**
 * One more sign-up for a drive (Q-078), scheduled by `profiles.completeOnboarding` once the profile is saved. Every
 * student at a stall adds to this one row: done apart from onboarding, a clash between two of them retries only this
 * small write, never someone's sign-up.
 */
export const countSignup = internalMutation({
  args: { campaignId: v.id('campaigns') },
  handler: async (ctx, { campaignId }) => {
    const drive = await ctx.db.get(campaignId);
    if (drive) await ctx.db.patch(campaignId, { signups: (drive.signups ?? 0) + 1 });
    return null;
  },
});
