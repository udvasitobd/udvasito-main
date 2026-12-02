/**
 * SCR-A11 · Hospitals & blood banks (F-906, US-A08, Q-089; switch `directoryUi`): `admin.directory.list` and
 * `admin.directory.save`. The list `import-hospitals` loads (DEP-01) is kept up to date from the admin panel: one
 * district at a time (active and inactive), a search on names and short names, and one form for adding and editing.
 *
 * - Real hospitals only. The practice hospital stays on SCR-A09; a practice account sees nothing here and cannot save
 *   (`ERR_DEMO_ISOLATION`, specs §1.9).
 * - No delete: **Active** off takes a hospital out of search and "Hospitals near you"; requests keep naming it.
 * - The blood-bank number is an institution's public number (families see it already); never a person's.
 * - Every save is audited `hospital_saved` (`created` / `edited`); an edit that changes nothing writes nothing.
 */
import { v } from 'convex/values';

import type { Doc, Id } from '../_generated/dataModel';
import type { QueryCtx } from '../_generated/server';
import { writeAudit } from '../_lib/audit';
import { adminMutation, adminQuery } from '../_lib/auth';
import { appError, validationError } from '../_lib/errors';
import { getSettings } from '../_lib/settings';
import { checkHospitalFields, hospitalSearchText, HOSPITAL_TYPES } from '../rules/hospitals';
import { toLatinDigits } from '../rules/validation';

/** Every hospital of one district, active or not (Chattogram has about 150). */
const DISTRICT_MAX = 500;
/** Search results per active state. */
const SEARCH_MAX = 25;
const QUERY_MAX_LENGTH = 100;

const hospitalType = v.union(...HOSPITAL_TYPES.map((type) => v.literal(type)));

/** The rows of one district (both active states) through `by_district`. */
async function districtRows(ctx: QueryCtx, districtId: Id<'places'>): Promise<Doc<'hospitals'>[]> {
  const rows: Doc<'hospitals'>[] = [];
  for (const active of [true, false]) {
    rows.push(
      ...(await ctx.db
        .query('hospitals')
        .withIndex('by_district', (q) => q.eq('isDemo', false).eq('active', active).eq('districtId', districtId))
        .take(DISTRICT_MAX)),
    );
  }
  return rows;
}

/**
 * One district's real hospitals, sorted by English name — or, with `text`, those whose names or short names match —
 * and the pilot districts to choose from. `districtId` defaults to the first pilot district. Null while the switch is
 * off or for a practice account.
 */
export const list = adminQuery({
  args: { districtId: v.optional(v.id('places')), text: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const settings = await getSettings(ctx);
    if (!settings.features.directoryUi || ctx.caller.isDemo) return null;
    const districts = [];
    for (const id of settings.pilotDistrictIds) {
      const placeId = ctx.db.normalizeId('places', id);
      const place = placeId ? await ctx.db.get(placeId) : null;
      if (place?.level === 'district') districts.push({ _id: place._id, nameEn: place.nameEn, nameBn: place.nameBn });
    }
    const districtId = args.districtId ?? districts[0]?._id ?? null;
    if (!districtId) return { districtId: null, districts, hospitals: [] };

    const query = toLatinDigits(args.text ?? '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, QUERY_MAX_LENGTH);
    let rows: Doc<'hospitals'>[];
    if (query === '') rows = await districtRows(ctx, districtId);
    else {
      rows = [];
      for (const active of [true, false]) {
        rows.push(
          ...(await ctx.db
            .query('hospitals')
            .withSearchIndex('search_all', (q) =>
              q.search('searchText', query).eq('isDemo', false).eq('active', active).eq('districtId', districtId),
            )
            .take(SEARCH_MAX)),
        );
      }
    }
    if (query === '') rows.sort((a, b) => a.nameEn.localeCompare(b.nameEn));

    const thanas = new Map<string, { nameEn: string; nameBn: string } | null>();
    const hospitals = [];
    for (const row of rows) {
      if (!thanas.has(row.upazilaId)) {
        const thana = await ctx.db.get(row.upazilaId);
        thanas.set(row.upazilaId, thana ? { nameEn: thana.nameEn, nameBn: thana.nameBn } : null);
      }
      hospitals.push({
        _id: row._id,
        nameEn: row.nameEn,
        nameBn: row.nameBn,
        aliases: row.aliases,
        type: row.type,
        districtId: row.districtId,
        upazilaId: row.upazilaId,
        upazila: thanas.get(row.upazilaId) ?? null,
        address: row.address ?? null,
        bloodBankPhone: row.bloodBankPhone ?? null,
        lat: row.lat,
        lng: row.lng,
        active: row.active,
      });
    }
    return { districtId, districts, hospitals };
  },
});

/**
 * Adds a hospital (no `hospitalId`) or changes one. VAL-30 – VAL-34 (`checkHospitalFields`, the first error with its
 * field); the thana must be in the district; the same English name twice in one district → `validation.VAL-30.taken`
 * (as the import refuses it). `searchText` and the division follow the form.
 */
export const save = adminMutation({
  args: {
    hospitalId: v.optional(v.id('hospitals')),
    nameEn: v.string(),
    nameBn: v.string(),
    aliases: v.string(),
    type: hospitalType,
    districtId: v.id('places'),
    upazilaId: v.id('places'),
    address: v.string(),
    bloodBankPhone: v.string(),
    lat: v.string(),
    lng: v.string(),
    active: v.boolean(),
  },
  handler: async (ctx, args) => {
    const { caller } = ctx;
    if (!(await getSettings(ctx)).features.directoryUi) throw appError('ERR_NOT_FOUND');
    if (caller.isDemo) throw appError('ERR_DEMO_ISOLATION');
    const before = args.hospitalId ? await ctx.db.get(args.hospitalId) : null;
    if (args.hospitalId && (!before || before.isDemo)) throw appError('ERR_NOT_FOUND');

    const checked = checkHospitalFields(args);
    if (!checked.ok) throw validationError(checked.errors[0]!);
    const fields = checked.value;

    const district = await ctx.db.get(args.districtId);
    const thana = await ctx.db.get(args.upazilaId);
    if (
      !district ||
      district.level !== 'district' ||
      !district.parentId ||
      !thana ||
      thana.level !== 'upazila' ||
      thana.parentId !== district._id
    ) {
      throw validationError({ field: 'upazilaId', messageKey: 'validation.VAL-35.invalid' });
    }

    const sameName = fields.nameEn.toLowerCase();
    const taken = (await districtRows(ctx, district._id)).some(
      (row) => row._id !== before?._id && row.nameEn.toLowerCase() === sameName,
    );
    if (taken) throw validationError({ field: 'nameEn', messageKey: 'validation.VAL-30.taken' });

    const row = {
      nameEn: fields.nameEn,
      nameBn: fields.nameBn,
      aliases: fields.aliases,
      searchText: hospitalSearchText(fields.nameEn, fields.nameBn, fields.aliases),
      type: args.type,
      divisionId: district.parentId,
      districtId: district._id,
      upazilaId: thana._id,
      lat: fields.lat,
      lng: fields.lng,
      active: args.active,
    };
    // Only when given: a field emptied on the form is removed (`replace` below), never kept.
    const optional = {
      ...(fields.address ? { address: fields.address } : {}),
      ...(fields.bloodBankPhone ? { bloodBankPhone: fields.bloodBankPhone } : {}),
    };

    let hospitalId: Id<'hospitals'>;
    if (before) {
      const { _id, _creationTime, address, bloodBankPhone, ...kept } = before;
      const after = { ...row, address: fields.address, bloodBankPhone: fields.bloodBankPhone };
      const previous = { ...kept, address, bloodBankPhone };
      const changed = (Object.keys(after) as (keyof typeof after)[]).some(
        (key) => JSON.stringify(after[key]) !== JSON.stringify(previous[key]),
      );
      if (!changed) return { hospitalId: _id };
      await ctx.db.replace(_id, { ...kept, ...row, ...optional });
      hospitalId = _id;
    } else {
      hospitalId = await ctx.db.insert('hospitals', { ...row, ...optional, isDemo: false });
    }
    await writeAudit(ctx, {
      actor: { profileId: caller.profile._id, role: caller.role },
      isDemo: false,
      action: 'hospital_saved',
      targetType: 'hospital',
      targetId: hospitalId,
      meta: { change: before ? 'edited' : 'created', active: args.active },
    });
    return { hospitalId };
  },
});
