/**
 * Rule settings (SCR-A10 core, specs §5.2; PRD F-904; Q-070): `admin.settings.list` for admins only (practice admins
 * too), every key with its current value and state (default / changed / invalid → default used), the 🩺 marker,
 * ranges, pilot-district names, and phone numbers never returned.
 */
import { describe, expect, it } from 'vitest';

import { api } from '../_generated/api';
import { readAppError } from '../_lib/errors';
import { SETTING_KEYS } from '../rules/settings';
import { insertPlaces, insertProfile, makeT, signIn, type T } from '../test.setup';
import { withoutPhones } from './settings';

const PHONE = /(?:\+?88)?01[3-9]\d{8}/;

async function codeOf(promise: Promise<unknown>): Promise<string | null> {
  try {
    await promise;
    return null;
  } catch (error) {
    return readAppError(error)?.code ?? `non-app error: ${String(error)}`;
  }
}

let people = 0;
async function person(t: T, role: 'member' | 'volunteer' | 'admin', isDemo = false) {
  people += 1;
  const { as, userId } = await signIn(t, `settings${people}@example.com`);
  await insertProfile(t, userId, { role, isDemo });
  return as;
}

const store = (t: T, key: string, value: unknown) => t.run((ctx) => ctx.db.insert('settings', { key, value }));

describe('admin.settings.list', () => {
  it('is for admins only', async () => {
    const t = makeT();
    expect(await codeOf(t.query(api.admin.settings.list, {}))).toBe('ERR_UNAUTHENTICATED');
    expect(await codeOf((await person(t, 'member')).query(api.admin.settings.list, {}))).toBe('ERR_FORBIDDEN');
    expect(await codeOf((await person(t, 'volunteer')).query(api.admin.settings.list, {}))).toBe('ERR_FORBIDDEN');
    const practiceAdmin = await person(t, 'admin', true);
    expect((await practiceAdmin.query(api.admin.settings.list, {})).rows).toHaveLength(SETTING_KEYS.length);
  });

  it('lists every key in order with its value, default, state, range, reference and 🩺 marker', async () => {
    const t = makeT();
    await store(t, 'intervalWholeMaleDays', 120);
    await store(t, 'waveCount', 3);
    await store(t, 'maxDonorAge', 99); // out of range: logic uses the default
    const admin = await person(t, 'admin');
    const { rows } = await admin.query(api.admin.settings.list, {});

    expect(rows.map((row) => row.key)).toEqual(SETTING_KEYS);
    const byKey = new Map(rows.map((row) => [row.key, row]));
    expect(byKey.get('intervalWholeMaleDays')).toMatchObject({
      value: 120,
      defaultValue: 90,
      state: 'changed',
      ref: 'S-04',
      medical: true,
      range: { min: 56, max: 180 },
    });
    expect(byKey.get('waveCount')).toMatchObject({ value: 3, state: 'default', medical: false });
    expect(byKey.get('maxDonorAge')).toMatchObject({ value: 65, state: 'invalid' });
    expect(byKey.get('minWeightKg')).toMatchObject({ value: 50, state: 'default' }); // no row
    expect(byKey.get('quietHours')).toMatchObject({ value: { start: '00:00', end: '07:00' }, range: null });
  });

  it('never returns a phone number: the helpline and WhatsApp numbers are only set / not set', async () => {
    const t = makeT();
    await store(t, 'fallbackContactPhone', '+8801712345678');
    await store(t, 'verification', {
      telegram: true,
      whatsapp: true,
      inPerson: true,
      telegramBot: 'udvasito_bot',
      whatsappNumber: '+8801812345678',
    });
    const admin = await person(t, 'admin');
    const result = await admin.query(api.admin.settings.list, {});
    expect(JSON.stringify(result)).not.toMatch(PHONE);
    const byKey = new Map(result.rows.map((row) => [row.key, row]));
    expect(byKey.get('fallbackContactPhone')).toMatchObject({
      value: null,
      state: 'changed',
      phone: { field: null, set: true },
    });
    expect(byKey.get('verification')).toMatchObject({
      value: { telegram: true, whatsapp: true, inPerson: true, telegramBot: 'udvasito_bot' },
      phone: { field: 'whatsappNumber', set: true },
    });
    expect(withoutPhones('fallbackContactPhone', '')).toEqual({ value: null, phone: { field: null, set: false } });
  });

  it('names the pilot districts', async () => {
    const t = makeT();
    const { districtId } = await insertPlaces(t);
    await store(t, 'pilotDistrictIds', [String(districtId), 'not-a-place']);
    const admin = await person(t, 'admin');
    const { places } = await admin.query(api.admin.settings.list, {});
    expect(places).toEqual({ [String(districtId)]: { nameEn: 'Chattogram', nameBn: expect.any(String) } });
  });
});
