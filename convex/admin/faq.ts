/**
 * SCR-A12 · FAQ (F-907, US-A09, Q-090; switch `faqUi`): `admin.faq.list`, `save`, `addPrepared`, `setApproved` and
 * `remove`. Admins write and edit the entries the assistant (SCR-M08) answers from; only a super-admin approves, after
 * the medical reviewer (DEP-03). Only approved entries are ever used.
 *
 * - Saving a change to an approved entry sends it back to Drafts (approval cleared); an edit that changes nothing
 *   writes nothing.
 * - `addPrepared` loads the prepared entries of `data/faq.csv` (bundled by `npm run content:build`) as drafts, each once
 *   (Q-101).
 * - A draft can be deleted; an approved entry first goes back to Drafts.
 * - FAQ entries are shared content with no practice copy: a practice account sees nothing and cannot write
 *   (`ERR_DEMO_ISOLATION`).
 * - Every change is audited `faq_changed` (`created` / `edited` / `approved` / `unapproved` / `deleted`).
 */
import { v } from 'convex/values';

import preparedFaq from '../../src/content/generated/faq.json';
import type { Id } from '../_generated/dataModel';
import type { MutationCtx, QueryCtx } from '../_generated/server';
import { writeAudit } from '../_lib/audit';
import { adminMutation, adminQuery, superadminMutation, type Caller } from '../_lib/auth';
import { appError, validationError } from '../_lib/errors';
import { getSettings } from '../_lib/settings';
import { checkFaqFields, faqChanged, notYetAdded, readyToApprove, type FaqFields } from '../rules/faq';

/** The FAQ is a few dozen entries (DEP-03: ≥ 30). */
const LIST_MAX = 500;

type Change = 'created' | 'edited' | 'approved' | 'unapproved' | 'deleted';

/** The switch on and a real account, or the error. */
async function checkOpen(ctx: MutationCtx, caller: Caller) {
  if (!(await getSettings(ctx)).features.faqUi) throw appError('ERR_NOT_FOUND');
  if (caller.isDemo) throw appError('ERR_DEMO_ISOLATION');
}

function audit(ctx: MutationCtx, caller: Caller, faqId: Id<'faqEntries'>, change: Change) {
  return writeAudit(ctx, {
    actor: { profileId: caller.profile._id, role: caller.role },
    isDemo: false,
    action: 'faq_changed',
    targetType: 'faqEntry',
    targetId: faqId,
    meta: { change },
  });
}

/** The prepared entries of `data/faq.csv` that are in neither tab. */
async function preparedLeft(ctx: QueryCtx): Promise<FaqFields[]> {
  const existing = [];
  for (const status of ['draft', 'approved'] as const) {
    existing.push(
      ...(await ctx.db
        .query('faqEntries')
        .withIndex('by_status', (q) => q.eq('status', status))
        .take(LIST_MAX)),
    );
  }
  return notYetAdded(preparedFaq as FaqFields[], existing);
}

/**
 * The drafts or the approved entries, newest first, with the approver's name; `canApprove` for a super-admin;
 * `prepared`: how many prepared entries can still be added. Null while the switch is off or for a practice account.
 */
export const list = adminQuery({
  args: { status: v.union(v.literal('draft'), v.literal('approved')) },
  handler: async (ctx, { status }) => {
    if (!(await getSettings(ctx)).features.faqUi || ctx.caller.isDemo) return null;
    const rows = await ctx.db
      .query('faqEntries')
      .withIndex('by_status', (q) => q.eq('status', status))
      .order('desc')
      .take(LIST_MAX);
    const names = new Map<string, string | null>();
    const entries = [];
    for (const row of rows) {
      let approvedByName: string | null = null;
      if (row.approvedBy) {
        if (!names.has(row.approvedBy)) names.set(row.approvedBy, (await ctx.db.get(row.approvedBy))?.name ?? null);
        approvedByName = names.get(row.approvedBy) ?? null;
      }
      entries.push({
        _id: row._id,
        questionEn: row.questionEn,
        questionBn: row.questionBn,
        answerEn: row.answerEn,
        answerBn: row.answerBn,
        tags: row.tags,
        status: row.status,
        approvedByName,
        approvedAt: row.approvedAt ?? null,
        ready: readyToApprove(row),
      });
    }
    return {
      entries,
      canApprove: ctx.caller.role === 'superadmin',
      prepared: (await preparedLeft(ctx)).length,
    };
  },
});

/** Adds an entry (a draft) or changes one; a change to an approved entry sends it back to Drafts. VAL-36, VAL-37. */
export const save = adminMutation({
  args: {
    faqId: v.optional(v.id('faqEntries')),
    questionEn: v.string(),
    questionBn: v.string(),
    answerEn: v.string(),
    answerBn: v.string(),
    tags: v.string(),
  },
  handler: async (ctx, { faqId, ...input }) => {
    await checkOpen(ctx, ctx.caller);
    const before = faqId ? await ctx.db.get(faqId) : null;
    if (faqId && !before) throw appError('ERR_NOT_FOUND');
    const checked = checkFaqFields(input);
    if (!checked.ok) throw validationError(checked.errors[0]!);
    const fields = checked.value;

    if (!before) {
      const created = await ctx.db.insert('faqEntries', { ...fields, status: 'draft' });
      await audit(ctx, ctx.caller, created, 'created');
      return { faqId: created, status: 'draft' as const };
    }
    if (!faqChanged(before, fields)) return { faqId: before._id, status: before.status };
    // Back to Drafts: the assistant never uses text nobody approved.
    const { _id, _creationTime, approvedBy, approvedAt, ...kept } = before;
    await ctx.db.replace(_id, { ...kept, ...fields, status: 'draft' });
    await audit(ctx, ctx.caller, _id, 'edited');
    return { faqId: _id, status: 'draft' as const };
  },
});

/** Adds every prepared entry the list doesn't have yet, as a draft; says how many. Pressing twice adds nothing twice. */
export const addPrepared = adminMutation({
  args: {},
  handler: async (ctx) => {
    await checkOpen(ctx, ctx.caller);
    // Newest first in the list, so the last one added comes out on top: the file's order is kept.
    const left = (await preparedLeft(ctx)).reverse();
    for (const { questionEn, questionBn, answerEn, answerBn, tags } of left) {
      const fields = { questionEn, questionBn, answerEn, answerBn, tags };
      await audit(ctx, ctx.caller, await ctx.db.insert('faqEntries', { ...fields, status: 'draft' }), 'created');
    }
    return { added: left.length };
  },
});

/** A super-admin approves a draft (VAL-24: all four texts; approver and date recorded) or moves one back to Drafts. */
export const setApproved = superadminMutation({
  args: { faqId: v.id('faqEntries'), approved: v.boolean() },
  handler: async (ctx, { faqId, approved }) => {
    await checkOpen(ctx, ctx.caller);
    const entry = await ctx.db.get(faqId);
    if (!entry) throw appError('ERR_NOT_FOUND');
    if ((entry.status === 'approved') === approved) return null;
    if (approved) {
      if (!readyToApprove(entry)) throw validationError({ field: 'approve', messageKey: 'validation.VAL-24.invalid' });
      await ctx.db.patch(faqId, { status: 'approved', approvedBy: ctx.caller.profile._id, approvedAt: Date.now() });
    } else {
      await ctx.db.patch(faqId, { status: 'draft', approvedBy: undefined, approvedAt: undefined });
    }
    await audit(ctx, ctx.caller, faqId, approved ? 'approved' : 'unapproved');
    return null;
  },
});

/** Deletes a draft; an approved entry first goes back to Drafts (`ERR_FORBIDDEN`). */
export const remove = adminMutation({
  args: { faqId: v.id('faqEntries') },
  handler: async (ctx, { faqId }) => {
    await checkOpen(ctx, ctx.caller);
    const entry = await ctx.db.get(faqId);
    if (!entry) throw appError('ERR_NOT_FOUND');
    if (entry.status === 'approved') throw appError('ERR_FORBIDDEN');
    await ctx.db.delete(faqId);
    await audit(ctx, ctx.caller, faqId, 'deleted');
    return null;
  },
});
