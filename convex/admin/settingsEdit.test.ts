/**
 * Editing rule settings (SCR-A10 if-time, F-904, US-A06, Q-088; specs §6 `admin.settings.update`; switch
 * `settingsEdit`): one setting at a time with a reason, checked like the CLI (range, format, cross-checks), audited;
 * 🩺 values only by a super-admin; the CLI's values, the Practice area switch and the screen's own switch never.
 */
import { describe, expect, it } from 'vitest';

import { api } from '../_generated/api';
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

type Features = ReturnType<typeof defaultSettings>['features'];
const setFeatures = (t: T, on: Partial<Features>) =>
  t.run(async (ctx) => {
    const value = { ...defaultSettings().features, ...on };
    const row = await ctx.db
      .query('settings')
      .withIndex('by_key', (q) => q.eq('key', 'features'))
      .unique();
    if (row) await ctx.db.patch(row._id, { value });
    else await ctx.db.insert('settings', { key: 'features', value });
  });

const stored = (t: T, key: string) =>
  t.run(
    async (ctx) =>
      (
        await ctx.db
          .query('settings')
          .withIndex('by_key', (q) => q.eq('key', key))
          .unique()
      )?.value ?? null,
  );

const audits = (t: T) => t.run((ctx) => ctx.db.query('auditLog').collect());

let people = 0;
async function person(t: T, role: 'member' | 'volunteer' | 'admin' | 'superadmin', isDemo = false) {
  people += 1;
  const { as, userId } = await signIn(t, `edit-settings${people}@example.com`);
  const profileId = await insertProfile(t, userId, { role, isDemo });
  return { as, profileId };
}

/** A deployment with the switch on and an admin. */
async function setup(on = true) {
  const t = makeT();
  await setFeatures(t, { settingsEdit: on });
  const admin = await person(t, 'admin');
  return { t, admin };
}

const REASON = 'Pilot: more donors per wave';

describe('admin.settings.update', () => {
  it('is for admins only, and only while `settingsEdit` is on', async () => {
    const { t, admin } = await setup(false);
    const change = { key: 'waveCount', value: 4, reason: REASON };
    expect(await codeOf(t.mutation(api.admin.settings.update, change))).toBe('ERR_UNAUTHENTICATED');
    for (const role of ['member', 'volunteer'] as const)
      expect(await codeOf((await person(t, role)).as.mutation(api.admin.settings.update, change))).toBe(
        'ERR_FORBIDDEN',
      );
    expect(await codeOf(admin.as.mutation(api.admin.settings.update, change))).toBe('ERR_NOT_FOUND');
    expect(await stored(t, 'waveCount')).toBeNull();
  });

  it('changes one setting with a reason, and logs who, which and why — not the value', async () => {
    const { t, admin } = await setup();
    // Four sizes first: four waves need them (S-08).
    await admin.as.mutation(api.admin.settings.update, { key: 'waveSizes', value: [5, 10, 20, 40], reason: REASON });
    expect(await admin.as.mutation(api.admin.settings.update, { key: 'waveCount', value: 4, reason: REASON })).toBe(
      null,
    );
    expect(await stored(t, 'waveCount')).toBe(4);
    expect(await stored(t, 'waveSizes')).toEqual([5, 10, 20, 40]);
    const entries = (await audits(t)).filter((a) => a.action === 'setting_changed');
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({
      actorId: admin.profileId,
      actorRole: 'admin',
      isDemo: false,
      targetType: 'setting',
      targetId: 'waveSizes',
      reason: REASON,
      meta: { key: 'waveSizes', via: 'app' },
    });
    expect(entries.map((entry) => Object.keys(entry.meta ?? {}).sort())).toEqual([
      ['key', 'via'],
      ['key', 'via'],
    ]);
    const row = await t.run((ctx) =>
      ctx.db
        .query('settings')
        .withIndex('by_key', (q) => q.eq('key', 'waveCount'))
        .unique(),
    );
    expect(row?.updatedBy).toBe(admin.profileId);

    // The list shows it as changed at once.
    const list = await admin.as.query(api.admin.settings.list, {});
    expect(list.rows.find((r) => r.key === 'waveCount')).toMatchObject({ value: 4, state: 'changed', lock: null });
    expect(list.canEdit).toBe(true);
  });

  it('needs a reason of 5–200 characters (VAL-18)', async () => {
    const { t, admin } = await setup();
    for (const reason of ['', 'ok', ' '.repeat(10), 'x'.repeat(201)])
      expect(
        await errorOf(admin.as.mutation(api.admin.settings.update, { key: 'waveCount', value: 4, reason })),
      ).toMatchObject({ code: 'ERR_VALIDATION', field: 'reason', messageKey: 'validation.VAL-18.invalid' });
    expect(await stored(t, 'waveCount')).toBeNull();
  });

  it('checks the §5.2 range or format (VAL-19) and the cross-checks', async () => {
    const { t, admin } = await setup();
    const update = (key: string, value: unknown) =>
      errorOf(admin.as.mutation(api.admin.settings.update, { key, value, reason: REASON }));
    expect(await update('waveCount', 9)).toMatchObject({
      code: 'ERR_VALIDATION',
      field: 'value',
      messageKey: 'validation.VAL-19.invalid',
      params: { min: 1, max: 5 },
    });
    expect(await update('waveCount', '3')).toMatchObject({
      code: 'ERR_VALIDATION',
      messageKey: 'validation.VAL-19.invalid',
    });
    expect(await update('noShowPenalty', { count: 0, days: 90 })).toMatchObject({
      code: 'ERR_VALIDATION',
      field: 'value',
      messageKey: 'admin.settingsBadValue',
    });
    expect(await update('quietHours', { start: '24:00', end: '07:00' })).toMatchObject({
      messageKey: 'admin.settingsBadValue',
    });
    // Four waves need four sizes (S-08); the warning comes before the critical level (S-30).
    expect(await update('waveCount', 4)).toMatchObject({
      code: 'ERR_VALIDATION',
      field: 'value',
      messageKey: 'admin.settingsConflict',
      params: { keys: 'waveSizes' },
    });
    expect(await update('usageWarnPct', 95)).toMatchObject({
      messageKey: 'admin.settingsConflict',
      params: { keys: 'usageCriticalPct' },
    });
    expect(await update('noSuchSetting', 1)).toMatchObject({ code: 'ERR_NOT_FOUND' });
    expect(await stored(t, 'waveCount')).toBeNull();
    expect((await audits(t)).filter((a) => a.action === 'setting_changed')).toEqual([]);
  });

  it('🩺 values: a super-admin only', async () => {
    const { t, admin } = await setup();
    const change = { key: 'intervalWholeMaleDays', value: 120, reason: 'Medical reviewer agreed on 3 Dec' };
    expect(await codeOf(admin.as.mutation(api.admin.settings.update, change))).toBe('ERR_FORBIDDEN');
    expect((await admin.as.query(api.admin.settings.list, {})).rows.find((r) => r.key === change.key)?.lock).toBe(
      'medical',
    );
    const superadmin = await person(t, 'superadmin');
    await superadmin.as.mutation(api.admin.settings.update, change);
    expect(await stored(t, 'intervalWholeMaleDays')).toBe(120);
    expect((await superadmin.as.query(api.admin.settings.list, {})).rows.find((r) => r.key === change.key)?.lock).toBe(
      null,
    );
  });

  it('never: the CLI’s values (not even for a super-admin) and the Practice area switch', async () => {
    const { t } = await setup();
    const superadmin = await person(t, 'superadmin');
    for (const [key, value] of [
      ['consentVersion', '2026-12-03-pilot'],
      ['fallbackContactPhone', '+8801812345678'],
      ['minimumAppVersion', '1.1.0'],
      ['pilotDistrictIds', []],
      ['moneyWords', ['bkash*']],
      ['demoAreaEnabled', false],
    ] as const)
      expect(await codeOf(superadmin.as.mutation(api.admin.settings.update, { key, value, reason: REASON })), key).toBe(
        'ERR_FORBIDDEN',
      );
    const rows = (await superadmin.as.query(api.admin.settings.list, {})).rows;
    expect(rows.find((r) => r.key === 'consentVersion')?.lock).toBe('cli');
    expect(rows.find((r) => r.key === 'demoAreaEnabled')?.lock).toBe('practice');
    expect(JSON.stringify(rows)).not.toMatch(/(?:\+?88)?01[3-9]\d{8}/);
  });

  it('feature switches: any switch but the screen’s own, with the changed ones in the log', async () => {
    const { t, admin } = await setup();
    const features = { ...defaultSettings().features, settingsEdit: true, alertLimits: true, slips: true };
    await admin.as.mutation(api.admin.settings.update, { key: 'features', value: features, reason: 'QA passed' });
    expect(await stored(t, 'features')).toMatchObject({ alertLimits: true, slips: true, settingsEdit: true });
    const entry = (await audits(t)).find((a) => a.action === 'setting_changed');
    expect(entry?.meta).toEqual({ key: 'features', via: 'app', alertLimits: true, slips: true });

    expect(
      await codeOf(
        admin.as.mutation(api.admin.settings.update, {
          key: 'features',
          value: { ...features, settingsEdit: false },
          reason: 'Turn the screen off',
        }),
      ),
    ).toBe('ERR_FORBIDDEN');
    expect(await stored(t, 'features')).toMatchObject({ settingsEdit: true });
  });

  it('reset to default is a change like any other', async () => {
    const { t, admin } = await setup();
    await admin.as.mutation(api.admin.settings.update, { key: 'donorAlertCapPerDay', value: 5, reason: REASON });
    const row = (await admin.as.query(api.admin.settings.list, {})).rows.find((r) => r.key === 'donorAlertCapPerDay');
    await admin.as.mutation(api.admin.settings.update, {
      key: 'donorAlertCapPerDay',
      value: row?.defaultValue,
      reason: 'Back to the default',
    });
    expect(await stored(t, 'donorAlertCapPerDay')).toBe(3);
    expect(
      (await admin.as.query(api.admin.settings.list, {})).rows.find((r) => r.key === 'donorAlertCapPerDay'),
    ).toMatchObject({ state: 'default' });
    expect((await audits(t)).filter((a) => a.action === 'setting_changed')).toHaveLength(2);
  });

  it('a practice admin only looks', async () => {
    const { t } = await setup();
    const practice = await person(t, 'admin', true);
    expect(
      await codeOf(practice.as.mutation(api.admin.settings.update, { key: 'waveCount', value: 2, reason: REASON })),
    ).toBe('ERR_DEMO_ISOLATION');
    expect((await practice.as.query(api.admin.settings.list, {})).canEdit).toBe(false);
  });
});
