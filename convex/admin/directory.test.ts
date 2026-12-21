/**
 * Hospitals & blood banks (SCR-A11, F-906, US-A08, Q-089; specs §6 `admin.directory.list` / `save`; switch
 * `directoryUi`): real admins keep the hospital list up to date — one district at a time, a search on names and short
 * names, one form for adding and editing (VAL-30 – VAL-35), no delete, audited.
 */
import { describe, expect, it } from 'vitest';

import { api } from '../_generated/api';
import type { Id } from '../_generated/dataModel';
import { readAppError } from '../_lib/errors';
import { defaultSettings } from '../rules/settings';
import { insertPlaces, insertProfile, makeT, signIn, type T } from '../test.setup';

const errorOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
    return null;
  } catch (error) {
    return readAppError(error) ?? { code: `non-app error: ${String(error)}` };
  }
};
const codeOf = async (promise: Promise<unknown>) => (await errorOf(promise))?.code ?? null;

const setSetting = (t: T, key: string, value: unknown) =>
  t.run(async (ctx) => {
    const row = await ctx.db
      .query('settings')
      .withIndex('by_key', (q) => q.eq('key', key))
      .unique();
    if (row) await ctx.db.patch(row._id, { value });
    else await ctx.db.insert('settings', { key, value });
  });

let people = 0;
async function person(t: T, role: 'member' | 'volunteer' | 'admin', isDemo = false) {
  people += 1;
  const { as, userId } = await signIn(t, `directory${people}@example.com`);
  const profileId = await insertProfile(t, userId, { role, isDemo });
  return { as, profileId };
}

type Places = Awaited<ReturnType<typeof insertPlaces>>;

/** The switch on, Chattogram the pilot district, and an admin. */
async function setup(on = true) {
  const t = makeT();
  const where = await insertPlaces(t);
  await setSetting(t, 'features', { ...defaultSettings().features, directoryUi: on });
  await setSetting(t, 'pilotDistrictIds', [where.districtId]);
  const admin = await person(t, 'admin');
  return { t, where, admin };
}

const form = (where: Places, changes: Record<string, unknown> = {}) => ({
  nameEn: 'Chattogram Medical College Hospital',
  nameBn: 'চট্টগ্রাম মেডিকেল কলেজ হাসপাতাল',
  aliases: 'CMCH; চমেক',
  type: 'hospital' as const,
  districtId: where.districtId,
  upazilaId: where.upazilaId,
  address: '57 K.B. Fazlul Kader Road',
  bloodBankPhone: '031-619400',
  lat: '22.3592',
  lng: '91.8317',
  active: true,
  ...changes,
});

const hospital = (t: T, id: Id<'hospitals'>) => t.run((ctx) => ctx.db.get(id));
const audits = (t: T) =>
  t.run(async (ctx) => (await ctx.db.query('auditLog').collect()).filter((a) => a.action === 'hospital_saved'));

describe('admin.directory.save', () => {
  it('is for real admins, while `directoryUi` is on', async () => {
    const { t, where, admin } = await setup(false);
    expect(await codeOf(t.mutation(api.admin.directory.save, form(where)))).toBe('ERR_UNAUTHENTICATED');
    for (const role of ['member', 'volunteer'] as const)
      expect(await codeOf((await person(t, role)).as.mutation(api.admin.directory.save, form(where)))).toBe(
        'ERR_FORBIDDEN',
      );
    expect(await codeOf(admin.as.mutation(api.admin.directory.save, form(where)))).toBe('ERR_NOT_FOUND');
    expect(await admin.as.query(api.admin.directory.list, {})).toBeNull();

    await setSetting(t, 'features', { ...defaultSettings().features, directoryUi: true });
    const practice = await person(t, 'admin', true);
    expect(await codeOf(practice.as.mutation(api.admin.directory.save, form(where)))).toBe('ERR_DEMO_ISOLATION');
    expect(await practice.as.query(api.admin.directory.list, {})).toBeNull();
    expect(await t.run((ctx) => ctx.db.query('hospitals').collect())).toEqual([]);
  });

  it('adds a hospital that families then find by its short name; audited', async () => {
    const { t, where, admin } = await setup();
    const { hospitalId } = await admin.as.mutation(api.admin.directory.save, form(where));
    expect(await hospital(t, hospitalId)).toMatchObject({
      nameEn: 'Chattogram Medical College Hospital',
      aliases: ['CMCH', 'চমেক'],
      searchText: 'chattogram medical college hospital চট্টগ্রাম মেডিকেল কলেজ হাসপাতাল cmch চমেক',
      type: 'hospital',
      divisionId: where.divisionId,
      districtId: where.districtId,
      upazilaId: where.upazilaId,
      address: '57 K.B. Fazlul Kader Road',
      bloodBankPhone: '031619400',
      lat: 22.3592,
      lng: 91.8317,
      active: true,
      isDemo: false,
    });
    const found = await t.query(api.hospitals.search, { text: 'cmch' });
    expect(found.map((h) => h._id)).toEqual([hospitalId]);
    expect(await audits(t)).toMatchObject([
      {
        actorId: admin.profileId,
        actorRole: 'admin',
        isDemo: false,
        targetType: 'hospital',
        targetId: hospitalId,
        meta: { change: 'created', active: true },
      },
    ]);
  });

  it('edits: a field emptied on the form is removed; inactive leaves search; nothing changed writes nothing', async () => {
    const { t, where, admin } = await setup();
    const { hospitalId } = await admin.as.mutation(api.admin.directory.save, form(where));
    await admin.as.mutation(
      api.admin.directory.save,
      form(where, { hospitalId, address: '', bloodBankPhone: '', aliases: 'CMCH', active: false }),
    );
    const edited = await hospital(t, hospitalId);
    expect(edited).toMatchObject({ aliases: ['CMCH'], active: false });
    expect(edited && 'address' in edited).toBe(false);
    expect(edited && 'bloodBankPhone' in edited).toBe(false);
    expect(await t.query(api.hospitals.search, { text: 'cmch' })).toEqual([]);

    await admin.as.mutation(
      api.admin.directory.save,
      form(where, { hospitalId, address: '', bloodBankPhone: '', aliases: 'CMCH', active: false }),
    );
    expect((await audits(t)).map((a) => a.meta)).toEqual([
      { change: 'created', active: true },
      { change: 'edited', active: false },
    ]);
  });

  it('checks the form (VAL-30 – VAL-35), naming the field; the same name once per district', async () => {
    const { t, where, admin } = await setup();
    const save = (changes: Record<string, unknown>) =>
      errorOf(admin.as.mutation(api.admin.directory.save, form(where, changes)));
    expect(await save({ nameEn: 'A' })).toMatchObject({ field: 'nameEn', messageKey: 'validation.VAL-30.invalid' });
    expect(await save({ nameBn: 'Medical' })).toMatchObject({
      field: 'nameBn',
      messageKey: 'validation.VAL-30.bangla',
    });
    expect(await save({ aliases: 'x'.repeat(41) })).toMatchObject({ field: 'aliases' });
    expect(await save({ address: 'x'.repeat(201) })).toMatchObject({ field: 'address' });
    expect(await save({ bloodBankPhone: '12345' })).toMatchObject({ field: 'bloodBankPhone' });
    expect(await save({ lat: '91.83', lng: '22.35' })).toMatchObject({
      code: 'ERR_VALIDATION',
      field: 'location',
      messageKey: 'validation.VAL-33.invalid',
    });
    // A thana of another district, or a district given as the thana.
    expect(await save({ districtId: where.otherDistrict })).toMatchObject({
      field: 'upazilaId',
      messageKey: 'validation.VAL-35.invalid',
    });
    expect(await save({ upazilaId: where.districtId })).toMatchObject({ field: 'upazilaId' });

    await admin.as.mutation(api.admin.directory.save, form(where));
    expect(await save({ nameEn: 'chattogram medical college HOSPITAL', active: false })).toMatchObject({
      field: 'nameEn',
      messageKey: 'validation.VAL-30.taken',
    });
    expect(await t.run((ctx) => ctx.db.query('hospitals').collect())).toHaveLength(1);
  });

  it('never a practice hospital, and never a hospital that is not there', async () => {
    const { t, where, admin } = await setup();
    const practiceId = await t.run((ctx) =>
      ctx.db.insert('hospitals', {
        nameEn: 'UDVASITO Practice Hospital',
        nameBn: 'উদ্ভাসিত অনুশীলন হাসপাতাল',
        aliases: [],
        searchText: 'udvasito practice hospital',
        type: 'hospital',
        divisionId: where.divisionId,
        districtId: where.districtId,
        upazilaId: where.upazilaId,
        lat: 22.35,
        lng: 91.83,
        active: true,
        isDemo: true,
      }),
    );
    expect(await codeOf(admin.as.mutation(api.admin.directory.save, form(where, { hospitalId: practiceId })))).toBe(
      'ERR_NOT_FOUND',
    );
    expect((await admin.as.query(api.admin.directory.list, {}))?.hospitals).toEqual([]);
  });
});

describe('admin.directory.list', () => {
  it('one district (the pilot district first), active and inactive, by name; search by name or short name', async () => {
    const { t, where, admin } = await setup();
    const coxThana = await t.run((ctx) =>
      ctx.db.insert('places', {
        level: 'upazila',
        code: '202224',
        nameEn: "Cox's Bazar Sadar",
        nameBn: 'কক্সবাজার সদর',
        parentId: where.otherDistrict,
        lat: 21.45,
        lng: 91.97,
        isMetroThana: false,
        neighbourIds: [],
      }),
    );
    const save = (changes: Record<string, unknown>) =>
      admin.as.mutation(api.admin.directory.save, form(where, changes));
    await save({});
    await save({ nameEn: 'Ad-din Hospital', nameBn: 'আদ্-দ্বীন হাসপাতাল', aliases: '', active: false });
    await save({
      nameEn: "Cox's Bazar Sadar Hospital",
      nameBn: 'কক্সবাজার সদর হাসপাতাল',
      aliases: '',
      districtId: where.otherDistrict,
      upazilaId: coxThana,
      lat: '21.45',
      lng: '91.97',
    });

    const pilot = await admin.as.query(api.admin.directory.list, {});
    expect(pilot?.districtId).toBe(where.districtId);
    expect(pilot?.districts).toEqual([{ _id: where.districtId, nameEn: 'Chattogram', nameBn: 'চট্টগ্রাম' }]);
    expect(pilot?.hospitals.map((h) => [h.nameEn, h.active])).toEqual([
      ['Ad-din Hospital', false],
      ['Chattogram Medical College Hospital', true],
    ]);
    expect(pilot?.hospitals[1]).toMatchObject({
      upazila: { nameEn: 'Kotwali', nameBn: 'কোতোয়ালী' },
      bloodBankPhone: '031619400',
      address: '57 K.B. Fazlul Kader Road',
    });

    const cox = await admin.as.query(api.admin.directory.list, { districtId: where.otherDistrict });
    expect(cox?.hospitals.map((h) => h.nameEn)).toEqual(["Cox's Bazar Sadar Hospital"]);

    const search = (text: string) =>
      admin.as.query(api.admin.directory.list, { text }).then((r) => r?.hospitals.map((h) => h.nameEn).sort());
    expect(await search('চমেক')).toEqual(['Chattogram Medical College Hospital']);
    expect(await search('hospital')).toEqual(['Ad-din Hospital', 'Chattogram Medical College Hospital']);
    expect(await search('   ')).toEqual(['Ad-din Hospital', 'Chattogram Medical College Hospital']);
  });

  it('no pilot district yet: an empty list until one is chosen', async () => {
    const { t, admin } = await setup();
    await setSetting(t, 'pilotDistrictIds', []);
    expect(await admin.as.query(api.admin.directory.list, {})).toEqual({
      districtId: null,
      districts: [],
      hospitals: [],
    });
  });
});
