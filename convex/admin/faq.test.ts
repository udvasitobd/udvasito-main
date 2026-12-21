/**
 * FAQ management (SCR-A12, F-907, US-A09, Q-090; specs §6 `admin.faq.*`; switch `faqUi`): admins write and edit, only
 * a super-admin approves (approver and date recorded), a change to an approved entry sends it back to Drafts, drafts
 * can be deleted, everything audited.
 */
import { describe, expect, it } from 'vitest';

import prepared from '../../src/content/generated/faq.json';
import { api } from '../_generated/api';
import type { Id } from '../_generated/dataModel';
import { readAppError } from '../_lib/errors';
import { defaultSettings } from '../rules/settings';
import { insertProfile, makeT, signIn, type T } from '../test.setup';

const errorOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
    return null;
  } catch (error) {
    return readAppError(error) ?? { code: `non-app error: ${String(error)}` };
  }
};
const codeOf = async (promise: Promise<unknown>) => (await errorOf(promise))?.code ?? null;

const setFeatures = (t: T, faqUi: boolean) =>
  t.run(async (ctx) => {
    const value = { ...defaultSettings().features, faqUi };
    const row = await ctx.db
      .query('settings')
      .withIndex('by_key', (q) => q.eq('key', 'features'))
      .unique();
    if (row) await ctx.db.patch(row._id, { value });
    else await ctx.db.insert('settings', { key: 'features', value });
  });

let people = 0;
async function person(t: T, role: 'member' | 'volunteer' | 'admin' | 'superadmin', isDemo = false, name = 'Staff') {
  people += 1;
  const { as, userId } = await signIn(t, `faq${people}@example.com`);
  const profileId = await insertProfile(t, userId, { role, isDemo, name });
  return { as, profileId };
}

async function setup(on = true) {
  const t = makeT();
  await setFeatures(t, on);
  return { t, admin: await person(t, 'admin'), boss: await person(t, 'superadmin', false, 'Approver Name') };
}

const full = {
  questionEn: 'How often can I donate whole blood?',
  questionBn: 'কতদিন পর পর পূর্ণ রক্ত দেওয়া যায়?',
  answerEn: 'Men every 3 months, women every 4 months.',
  answerBn: 'পুরুষেরা ৩ মাস, নারীরা ৪ মাস পর পর।',
  tags: 'interval, eligibility',
};
const entry = (t: T, id: Id<'faqEntries'>) => t.run((ctx) => ctx.db.get(id));
const changes = (t: T) =>
  t.run(async (ctx) =>
    (await ctx.db.query('auditLog').collect()).filter((a) => a.action === 'faq_changed').map((a) => a.meta?.change),
  );

describe('admin.faq access', () => {
  it('is for real admins, while `faqUi` is on; approving is for a super-admin', async () => {
    const { t, admin, boss } = await setup(false);
    expect(await codeOf(t.mutation(api.admin.faq.save, full))).toBe('ERR_UNAUTHENTICATED');
    for (const role of ['member', 'volunteer'] as const) {
      const someone = await person(t, role);
      expect(await codeOf(someone.as.mutation(api.admin.faq.save, full))).toBe('ERR_FORBIDDEN');
      expect(await codeOf(someone.as.query(api.admin.faq.list, { status: 'draft' }))).toBe('ERR_FORBIDDEN');
    }
    expect(await codeOf(admin.as.mutation(api.admin.faq.save, full))).toBe('ERR_NOT_FOUND');
    expect(await admin.as.query(api.admin.faq.list, { status: 'draft' })).toBeNull();

    await setFeatures(t, true);
    const practice = await person(t, 'admin', true);
    expect(await codeOf(practice.as.mutation(api.admin.faq.save, full))).toBe('ERR_DEMO_ISOLATION');
    expect(await practice.as.query(api.admin.faq.list, { status: 'draft' })).toBeNull();

    const { faqId } = await admin.as.mutation(api.admin.faq.save, full);
    expect(await codeOf(admin.as.mutation(api.admin.faq.setApproved, { faqId, approved: true }))).toBe('ERR_FORBIDDEN');
    expect((await admin.as.query(api.admin.faq.list, { status: 'draft' }))?.canApprove).toBe(false);
    expect((await boss.as.query(api.admin.faq.list, { status: 'draft' }))?.canApprove).toBe(true);
  });
});

describe('admin.faq.save', () => {
  it('adds a draft with tidy texts and tags; audited', async () => {
    const { t, admin } = await setup();
    const { faqId, status } = await admin.as.mutation(api.admin.faq.save, { ...full, tags: 'Interval, interval, ' });
    expect(status).toBe('draft');
    expect(await entry(t, faqId)).toMatchObject({ questionEn: full.questionEn, tags: ['interval'], status: 'draft' });
    expect(await changes(t)).toEqual(['created']);
  });

  it('checks the texts and tags (VAL-36, VAL-37), naming the field', async () => {
    const { admin } = await setup();
    const save = (more: Partial<typeof full>) => errorOf(admin.as.mutation(api.admin.faq.save, { ...full, ...more }));
    expect(await save({ questionEn: '', questionBn: ' ' })).toMatchObject({
      code: 'ERR_VALIDATION',
      field: 'questionEn',
      messageKey: 'validation.VAL-36.empty',
    });
    expect(await save({ answerBn: 'a'.repeat(1001) })).toMatchObject({ field: 'answerBn' });
    expect(await save({ tags: 't'.repeat(31) })).toMatchObject({ field: 'tags' });
    expect(await codeOf(admin.as.mutation(api.admin.faq.save, { ...full, questionBn: '', answerBn: '' }))).toBeNull();
  });

  it('a change to an approved entry sends it back to Drafts; nothing changed writes nothing', async () => {
    const { t, admin, boss } = await setup();
    const { faqId } = await admin.as.mutation(api.admin.faq.save, full);
    await boss.as.mutation(api.admin.faq.setApproved, { faqId, approved: true });

    expect(await admin.as.mutation(api.admin.faq.save, { ...full, faqId })).toEqual({ faqId, status: 'approved' });
    expect((await entry(t, faqId))?.status).toBe('approved');

    expect(await admin.as.mutation(api.admin.faq.save, { ...full, faqId, answerEn: 'Every 4 months.' })).toEqual({
      faqId,
      status: 'draft',
    });
    const edited = await entry(t, faqId);
    expect(edited).toMatchObject({ status: 'draft', answerEn: 'Every 4 months.' });
    expect(edited && 'approvedBy' in edited).toBe(false);
    expect(edited && 'approvedAt' in edited).toBe(false);
    expect(await changes(t)).toEqual(['created', 'approved', 'edited']);
  });
});

describe('admin.faq.setApproved', () => {
  it('approves only with both languages (VAL-24); records who and when; back to Drafts clears it', async () => {
    const { t, admin, boss } = await setup();
    const { faqId } = await admin.as.mutation(api.admin.faq.save, { ...full, answerBn: '' });
    expect(await errorOf(boss.as.mutation(api.admin.faq.setApproved, { faqId, approved: true }))).toMatchObject({
      code: 'ERR_VALIDATION',
      messageKey: 'validation.VAL-24.invalid',
    });
    expect((await admin.as.query(api.admin.faq.list, { status: 'draft' }))?.entries[0]?.ready).toBe(false);

    await admin.as.mutation(api.admin.faq.save, { ...full, faqId });
    const before = Date.now();
    await boss.as.mutation(api.admin.faq.setApproved, { faqId, approved: true });
    const approved = await entry(t, faqId);
    expect(approved).toMatchObject({ status: 'approved', approvedBy: boss.profileId });
    expect(approved?.approvedAt).toBeGreaterThanOrEqual(before);

    const listed = await admin.as.query(api.admin.faq.list, { status: 'approved' });
    expect(listed?.entries).toMatchObject([{ _id: faqId, approvedByName: 'Approver Name', ready: true }]);
    expect((await admin.as.query(api.admin.faq.list, { status: 'draft' }))?.entries).toEqual([]);

    // Approving twice changes nothing.
    await boss.as.mutation(api.admin.faq.setApproved, { faqId, approved: true });
    await boss.as.mutation(api.admin.faq.setApproved, { faqId, approved: false });
    const back = await entry(t, faqId);
    expect(back?.status).toBe('draft');
    expect(back && 'approvedBy' in back).toBe(false);
    expect(await changes(t)).toEqual(['created', 'edited', 'approved', 'unapproved']);
  });
});

describe('admin.faq.remove', () => {
  it('deletes a draft; an approved entry first goes back to Drafts', async () => {
    const { t, admin, boss } = await setup();
    const { faqId } = await admin.as.mutation(api.admin.faq.save, full);
    await boss.as.mutation(api.admin.faq.setApproved, { faqId, approved: true });
    expect(await codeOf(admin.as.mutation(api.admin.faq.remove, { faqId }))).toBe('ERR_FORBIDDEN');
    await boss.as.mutation(api.admin.faq.setApproved, { faqId, approved: false });
    await admin.as.mutation(api.admin.faq.remove, { faqId });
    expect(await entry(t, faqId)).toBeNull();
    expect(await codeOf(admin.as.mutation(api.admin.faq.remove, { faqId }))).toBe('ERR_NOT_FOUND');
    expect(await changes(t)).toEqual(['created', 'approved', 'unapproved', 'deleted']);
  });

  it('lists newest first', async () => {
    const { admin } = await setup();
    await admin.as.mutation(api.admin.faq.save, full);
    await admin.as.mutation(api.admin.faq.save, { ...full, questionEn: 'Can I donate after dengue?' });
    const listed = await admin.as.query(api.admin.faq.list, { status: 'draft' });
    expect(listed?.entries.map((e) => e.questionEn)).toEqual(['Can I donate after dengue?', full.questionEn]);
  });
});

describe('admin.faq.addPrepared (Q-101)', () => {
  it('adds the questions of data/faq.csv as drafts in the order of the file, once; audited', async () => {
    const { t, admin } = await setup();
    const drafts = async () => (await admin.as.query(api.admin.faq.list, { status: 'draft' }))!;
    expect((await drafts()).prepared).toBe(prepared.length);
    expect(await admin.as.mutation(api.admin.faq.addPrepared, {})).toEqual({ added: prepared.length });
    const after = await drafts();
    expect(after.prepared).toBe(0);
    expect(after.entries.map((e) => e.questionEn)).toEqual(prepared.map((e) => e.questionEn));
    expect(after.entries.every((e) => e.status === 'draft' && e.ready && e.approvedAt === null)).toBe(true);
    expect((await changes(t)).filter((c) => c === 'created')).toHaveLength(prepared.length);

    expect(await admin.as.mutation(api.admin.faq.addPrepared, {})).toEqual({ added: 0 });
    // Deleted on purpose: it can be added again, nothing else is.
    await admin.as.mutation(api.admin.faq.remove, { faqId: after.entries[3]!._id });
    expect((await drafts()).prepared).toBe(1);
    expect(await admin.as.mutation(api.admin.faq.addPrepared, {})).toEqual({ added: 1 });
  });

  it('counts approved entries too, and is for real admins while `faqUi` is on', async () => {
    const { t, admin, boss } = await setup();
    await admin.as.mutation(api.admin.faq.addPrepared, {});
    const first = (await boss.as.query(api.admin.faq.list, { status: 'draft' }))!.entries[0]!;
    await boss.as.mutation(api.admin.faq.setApproved, { faqId: first._id, approved: true });
    expect(await admin.as.query(api.admin.faq.list, { status: 'approved' })).toMatchObject({ prepared: 0 });

    const member = await person(t, 'member');
    expect(await codeOf(member.as.mutation(api.admin.faq.addPrepared, {}))).toBe('ERR_FORBIDDEN');
    const practice = await person(t, 'admin', true);
    expect(await codeOf(practice.as.mutation(api.admin.faq.addPrepared, {}))).toBe('ERR_DEMO_ISOLATION');
    await setFeatures(t, false);
    expect(await codeOf(admin.as.mutation(api.admin.faq.addPrepared, {}))).toBe('ERR_NOT_FOUND');
  });
});
