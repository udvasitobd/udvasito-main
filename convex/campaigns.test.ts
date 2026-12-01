/**
 * Campus drives (F-708, Q-078; SCR-V07, SCR-V08): `campaigns.list`, `get`, `create`, `update`, `setActive` — access
 * (volunteers look, admins change), the `campaignStats` switch, practice-area isolation, VAL-28/29/22, the audit
 * rows, and the link the QR code holds.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { api } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { readAppError } from './_lib/errors';
import { defaultSettings } from './rules/settings';
import { insertProfile, makeT, signIn, type T } from './test.setup';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

async function failure(promise: Promise<unknown>) {
  try {
    await promise;
    return null;
  } catch (error) {
    const data = readAppError(error);
    return data
      ? { code: data.code, field: data.field, messageKey: data.messageKey }
      : { code: `non-app error: ${String(error)}` };
  }
}
const codeOf = async (promise: Promise<unknown>) => (await failure(promise))?.code ?? null;

const setFeatures = (t: T, campaignStats: boolean) =>
  t.run(async (ctx) => {
    const value = { ...defaultSettings().features, campaignStats };
    const row = await ctx.db
      .query('settings')
      .withIndex('by_key', (q) => q.eq('key', 'features'))
      .unique();
    if (row) await ctx.db.patch(row._id, { value });
    else await ctx.db.insert('settings', { key: 'features', value });
  });

let people = 0;
async function person(t: T, role: 'member' | 'volunteer' | 'admin' | 'superadmin', isDemo = false) {
  people += 1;
  const { as, userId } = await signIn(t, `drive${people}@example.com`);
  const profileId = await insertProfile(t, userId, { role, isDemo });
  return { as, profileId };
}

/** Switch on, one admin, one volunteer. */
async function setup() {
  const t = makeT();
  await setFeatures(t, true);
  const admin = await person(t, 'admin');
  const volunteer = await person(t, 'volunteer');
  return { t, admin, volunteer };
}

const auditsOf = (t: T) =>
  t.run((ctx) =>
    ctx.db
      .query('auditLog')
      .withIndex('by_action', (q) => q.eq('action', 'campaign_saved'))
      .collect(),
  );

describe('campaigns — access', () => {
  it('refuses a signed-out caller and a member; a volunteer may look but not change', async () => {
    const { t, admin, volunteer } = await setup();
    const member = await person(t, 'member');
    await admin.as.mutation(api.campaigns.create, { code: 'CU-SCI', name: 'Science faculty' });
    const [drive] = await admin.as.query(api.campaigns.list, {});
    const campaignId = drive!._id;

    expect(await codeOf(t.query(api.campaigns.list, {}))).toBe('ERR_UNAUTHENTICATED');
    expect(await codeOf(t.query(api.campaigns.get, { code: 'CU-SCI' }))).toBe('ERR_UNAUTHENTICATED');
    expect(await codeOf(t.mutation(api.campaigns.create, { code: 'X-1', name: 'Drive' }))).toBe('ERR_UNAUTHENTICATED');
    expect(await codeOf(member.as.query(api.campaigns.list, {}))).toBe('ERR_FORBIDDEN');
    expect(await codeOf(member.as.query(api.campaigns.get, { code: 'CU-SCI' }))).toBe('ERR_FORBIDDEN');

    expect(await volunteer.as.query(api.campaigns.get, { code: 'cu-sci' })).toMatchObject({ code: 'CU-SCI' });
    expect(await codeOf(volunteer.as.mutation(api.campaigns.create, { code: 'X-1', name: 'Drive' }))).toBe(
      'ERR_FORBIDDEN',
    );
    expect(await codeOf(volunteer.as.mutation(api.campaigns.update, { campaignId, name: 'Renamed' }))).toBe(
      'ERR_FORBIDDEN',
    );
    expect(await codeOf(volunteer.as.mutation(api.campaigns.setActive, { campaignId, active: false }))).toBe(
      'ERR_FORBIDDEN',
    );
    expect(await codeOf(t.mutation(api.campaigns.setActive, { campaignId, active: false }))).toBe(
      'ERR_UNAUTHENTICATED',
    );
  });

  it('answers "not found" while the campaignStats switch is off', async () => {
    const { t, admin, volunteer } = await setup();
    await admin.as.mutation(api.campaigns.create, { code: 'CU-SCI', name: 'Science faculty' });
    const [drive] = await admin.as.query(api.campaigns.list, {});
    await setFeatures(t, false);

    expect(await codeOf(volunteer.as.query(api.campaigns.list, {}))).toBe('ERR_NOT_FOUND');
    expect(await codeOf(volunteer.as.query(api.campaigns.get, { code: 'CU-SCI' }))).toBe('ERR_NOT_FOUND');
    expect(await codeOf(admin.as.mutation(api.campaigns.create, { code: 'X-1', name: 'Drive' }))).toBe('ERR_NOT_FOUND');
    expect(await codeOf(admin.as.mutation(api.campaigns.update, { campaignId: drive!._id, name: 'New' }))).toBe(
      'ERR_NOT_FOUND',
    );
    expect(await codeOf(admin.as.mutation(api.campaigns.setActive, { campaignId: drive!._id, active: false }))).toBe(
      'ERR_NOT_FOUND',
    );
  });

  it('answers "not found" to a practice account — drives are real (CLAUDE.md rule 6)', async () => {
    const { t, admin } = await setup();
    await admin.as.mutation(api.campaigns.create, { code: 'CU-SCI', name: 'Science faculty' });
    const practice = await person(t, 'volunteer', true);
    expect(await codeOf(practice.as.query(api.campaigns.list, {}))).toBe('ERR_NOT_FOUND');
    expect(await codeOf(practice.as.query(api.campaigns.get, { code: 'CU-SCI' }))).toBe('ERR_NOT_FOUND');
  });
});

describe('campaigns.create', () => {
  it('starts an open drive with its code in capitals, audits it and links to ?c=<CODE>', async () => {
    vi.stubEnv('SITE_URL', 'https://staging.udvasito.com/');
    const { t, admin } = await setup();
    expect(
      await admin.as.mutation(api.campaigns.create, {
        code: ' cu-sci_dec ',
        name: '  CU   Science faculty ',
        institution: ' University of Chittagong ',
      }),
    ).toEqual({ code: 'CU-SCI_DEC' });

    expect(await admin.as.query(api.campaigns.get, { code: 'Cu-Sci_Dec' })).toEqual({
      _id: expect.any(String),
      code: 'CU-SCI_DEC',
      name: 'CU Science faculty',
      institution: 'University of Chittagong',
      active: true,
      signups: 0,
      link: 'https://staging.udvasito.com/?c=CU-SCI_DEC',
    });
    const [audit] = await auditsOf(t);
    expect(audit).toMatchObject({
      actorId: admin.profileId,
      isDemo: false,
      targetType: 'campaign',
      meta: { code: 'CU-SCI_DEC', change: 'created' },
    });
  });

  it('links to udvasito.com when SITE_URL is not set', async () => {
    vi.stubEnv('SITE_URL', '');
    const { admin } = await setup();
    await admin.as.mutation(api.campaigns.create, { code: 'AB1', name: 'Drive' });
    expect((await admin.as.query(api.campaigns.get, { code: 'AB1' })).link).toBe('https://udvasito.com/?c=AB1');
  });

  it('checks VAL-28 (format, taken in any case), VAL-29 and VAL-22', async () => {
    const { t, admin } = await setup();
    await admin.as.mutation(api.campaigns.create, { code: 'CU-SCI', name: 'Science faculty' });
    const cases: [Record<string, string>, string, string][] = [
      [{ code: 'AB', name: 'Drive' }, 'code', 'validation.VAL-28.invalid'],
      [{ code: 'CU SCI', name: 'Drive' }, 'code', 'validation.VAL-28.invalid'],
      [{ code: 'cu-sci', name: 'Drive' }, 'code', 'validation.VAL-28.taken'],
      [{ code: 'CU-ART', name: ' x ' }, 'name', 'validation.VAL-29.invalid'],
      [{ code: 'CU-ART', name: 'Arts', institution: 'x'.repeat(200) }, 'institution', 'validation.VAL-22.invalid'],
    ];
    for (const [args, field, messageKey] of cases) {
      const got = await failure(admin.as.mutation(api.campaigns.create, args as { code: string; name: string }));
      expect(got).toEqual({ code: 'ERR_VALIDATION', field, messageKey });
    }
    expect(await t.run((ctx) => ctx.db.query('campaigns').collect())).toHaveLength(1);
  });
});

describe('campaigns.update / setActive', () => {
  async function oneDrive() {
    const ready = await setup();
    await ready.admin.as.mutation(api.campaigns.create, { code: 'CU-SCI', name: 'Science faculty' });
    const [drive] = await ready.admin.as.query(api.campaigns.list, {});
    return { ...ready, campaignId: drive!._id as Id<'campaigns'> };
  }

  it('renames a drive (the code stays) and audits only a real change', async () => {
    const { t, admin, campaignId } = await oneDrive();
    await admin.as.mutation(api.campaigns.update, { campaignId, name: 'Science faculty' });
    await admin.as.mutation(api.campaigns.update, { campaignId, name: 'Science', institution: 'CU' });
    expect(await admin.as.query(api.campaigns.get, { code: 'CU-SCI' })).toMatchObject({
      code: 'CU-SCI',
      name: 'Science',
      institution: 'CU',
    });
    await admin.as.mutation(api.campaigns.update, { campaignId, name: 'Science' });
    expect((await admin.as.query(api.campaigns.get, { code: 'CU-SCI' })).institution).toBeNull();
    expect((await auditsOf(t)).map((row) => (row.meta as { change: string }).change)).toEqual([
      'created',
      'renamed',
      'renamed',
    ]);
    const bad = await failure(admin.as.mutation(api.campaigns.update, { campaignId, name: 'x' }));
    expect(bad).toEqual({ code: 'ERR_VALIDATION', field: 'name', messageKey: 'validation.VAL-29.invalid' });
  });

  it('ends and reopens a drive; volunteers see only open drives, admins all, open first', async () => {
    const { t, admin, volunteer, campaignId } = await oneDrive();
    await admin.as.mutation(api.campaigns.create, { code: 'CU-ART', name: 'Arts faculty' });
    await admin.as.mutation(api.campaigns.create, { code: 'CU-LAW', name: 'Law faculty' });

    await admin.as.mutation(api.campaigns.setActive, { campaignId, active: false });
    await admin.as.mutation(api.campaigns.setActive, { campaignId, active: false }); // no change, no audit
    expect((await volunteer.as.query(api.campaigns.list, {})).map((drive) => drive.code)).toEqual(['CU-LAW', 'CU-ART']);
    expect((await admin.as.query(api.campaigns.list, {})).map((drive) => [drive.code, drive.active])).toEqual([
      ['CU-LAW', true],
      ['CU-ART', true],
      ['CU-SCI', false],
    ]);
    // An ended drive still opens (its screen says it has ended).
    expect(await volunteer.as.query(api.campaigns.get, { code: 'CU-SCI' })).toMatchObject({ active: false });

    await admin.as.mutation(api.campaigns.setActive, { campaignId, active: true });
    const changes = (await auditsOf(t)).map((row) => (row.meta as { change: string }).change);
    expect(changes.filter((change) => change === 'ended' || change === 'reopened')).toEqual(['ended', 'reopened']);
    // The audit log (SCR-A06) says which drive and what changed.
    const { page } = await admin.as.query(api.admin.audit.list, {
      action: 'campaign_saved',
      paginationOpts: { numItems: 10, cursor: null },
    });
    expect(page.map((row) => row.target)).toEqual(
      expect.arrayContaining([
        { type: 'drive', code: 'CU-ART', change: 'created' },
        { type: 'drive', code: 'CU-SCI', change: 'ended' },
        { type: 'drive', code: 'CU-SCI', change: 'reopened' },
      ]),
    );
  });

  it('answers "not found" for an unknown code', async () => {
    const { volunteer } = await setup();
    expect(await codeOf(volunteer.as.query(api.campaigns.get, { code: 'NOPE' }))).toBe('ERR_NOT_FOUND');
  });
});

describe('campaigns — sign-ups', () => {
  it('counts a real adult who signs up with the drive’s link while it is open', async () => {
    vi.useFakeTimers();
    const { t, admin, volunteer } = await setup();
    await admin.as.mutation(api.campaigns.create, { code: 'CU-SCI', name: 'Science faculty' });
    const form = {
      name: 'Nusrat Jahan',
      dateOfBirth: '2001-05-20',
      phone: '01712345678',
      language: 'bn' as const,
      consentVersion: '2026-11-28-pilot',
      consentAcceptedAt: Date.now() - 60_000,
    };
    const first = await signIn(t, 'student1@example.com');
    await first.as.mutation(api.profiles.completeOnboarding, { ...form, campaignCode: 'cu-sci' });
    // Counted just after the sign-up, apart from it.
    expect((await volunteer.as.query(api.campaigns.get, { code: 'CU-SCI' })).signups).toBe(0);
    await t.finishAllScheduledFunctions(() => vi.runAllTimers());
    expect((await volunteer.as.query(api.campaigns.get, { code: 'CU-SCI' })).signups).toBe(1);

    const [drive] = await admin.as.query(api.campaigns.list, {});
    await admin.as.mutation(api.campaigns.setActive, { campaignId: drive!._id, active: false });
    const late = await signIn(t, 'student2@example.com');
    await late.as.mutation(api.profiles.completeOnboarding, { ...form, phone: '01812345678', campaignCode: 'CU-SCI' });
    await t.finishAllScheduledFunctions(() => vi.runAllTimers());
    expect((await admin.as.query(api.campaigns.get, { code: 'CU-SCI' })).signups).toBe(1);
  });
});
