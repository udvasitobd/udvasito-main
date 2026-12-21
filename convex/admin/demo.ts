/**
 * `admin.demo.*` — SCR-A09 practice area controls (specs §6.4, PRD F-912 and §2.3, ADRs D-R4; Q-059–Q-061, Q-068).
 *
 * The practice area is the live platform with its audience limited to practice accounts. A super-admin creates a
 * practice account (`createAccount`): the Better Auth user `p-07@practice.udvasito.invalid` whose password is a
 * 6-digit PIN from the crypto generator, hashed by Better Auth's own hasher and returned once, never stored or logged
 * in plain text. The profile is made at that phone's first onboarding with that phone's real number (no fake numbers).
 * `newPin` replaces the PIN and signs the account out everywhere; `removeAccount` deletes the sign-in and the practice
 * profile at once (it holds a real number). Switching the area off (`setEnabled`) signs every practice account out.
 * The practice hospital is made with the first account or when the area is switched on, and a super-admin can move it
 * to the venue (`placeHospital`). `reset` deletes the practice requests and everything hanging on them, the practice
 * moderation items and the practice events (so the practice funnel empties), in batches; accounts and hospital stay.
 * Every change is the real platform's: a practice account can never run them (`ERR_DEMO_ISOLATION`).
 */
import { v } from 'convex/values';

import { internal } from '../_generated/api';
import type { Doc, Id } from '../_generated/dataModel';
import { internalMutation, internalQuery, type MutationCtx, type QueryCtx } from '../_generated/server';
import { writeAudit, type AuditActor } from '../_lib/audit';
import { adminMutation, adminQuery, hasRole, superadminAction, superadminMutation, type Caller } from '../_lib/auth';
import { deleteSessions, deleteSignIn, purgeAccount, startDeletion } from '../_lib/deletion';
import { donorProfileOf } from '../_lib/donors';
import { countClaim } from '../_lib/volunteers';
import { appError, validationError } from '../_lib/errors';
import { getSetting, getSettings } from '../_lib/settings';
import { createAuth } from '../auth';
import { hospitalSearchText } from '../rules/hospitals';
import {
  comparePracticeIds,
  inBangladesh,
  nextPracticeId,
  pinFromRandom,
  PRACTICE_HOSPITAL,
  practiceEmail,
} from '../rules/practice';
import { checkName } from '../rules/validation';
import { bloodGroup } from '../schema';
import { scheduleRecompute } from '../stats';

const practiceRole = v.union(v.literal('member'), v.literal('volunteer'));

/** Rows deleted per reset run; the next run is scheduled straight away until nothing practice is left. */
const RESET_EVENTS = 500;
const RESET_REQUESTS = 25;
const RESET_ITEMS = 100;
/** Longer than a Convex action can run (10 minutes): a sign-in this old is not being made right now. */
const LEFTOVER_AGE_MS = 10 * 60_000;

function assertReal(caller: Caller): void {
  if (caller.isDemo) throw appError('ERR_DEMO_ISOLATION');
}

const actorOf = (caller: Caller): AuditActor => ({ profileId: caller.profile._id, role: caller.role });

async function practiceAccounts(ctx: QueryCtx): Promise<Doc<'practiceAccounts'>[]> {
  // At most `practiceAccountsMax` (≤ 99) rows.
  const rows = await ctx.db.query('practiceAccounts').withIndex('by_practiceId').collect();
  return rows.sort((a, b) => comparePracticeIds(a.practiceId, b.practiceId));
}

async function accountById(ctx: QueryCtx, practiceId: string): Promise<Doc<'practiceAccounts'>> {
  const row = await ctx.db
    .query('practiceAccounts')
    .withIndex('by_practiceId', (q) => q.eq('practiceId', practiceId))
    .unique();
  if (!row) throw appError('ERR_NOT_FOUND');
  return row;
}

async function profileOf(ctx: QueryCtx, authUserId: string): Promise<Doc<'profiles'> | null> {
  return ctx.db
    .query('profiles')
    .withIndex('by_authUserId', (q) => q.eq('authUserId', authUserId))
    .unique();
}

/** The practice hospital (Q-061): the practice hospital row with our name. */
async function practiceHospital(ctx: QueryCtx): Promise<Doc<'hospitals'> | null> {
  const rows = await ctx.db
    .query('hospitals')
    .withIndex('by_district', (q) => q.eq('isDemo', true))
    .collect();
  return rows.find((h) => h.nameEn === PRACTICE_HOSPITAL.nameEn) ?? null;
}

/** The pilot district's first city thana by code (any thana if it has none), or null before places are loaded. */
async function defaultThana(ctx: QueryCtx): Promise<Doc<'places'> | null> {
  const [districtId] = await getSetting(ctx, 'pilotDistrictIds');
  if (!districtId) return null;
  const district = await ctx.db.get(districtId as Id<'places'>);
  if (!district || district.level !== 'district') return null;
  const thanas = await ctx.db
    .query('places')
    .withIndex('by_level_parent', (q) => q.eq('level', 'upazila').eq('parentId', district._id))
    .collect();
  const byCode = (a: Doc<'places'>, b: Doc<'places'>) => a.code.localeCompare(b.code, 'en');
  return thanas.filter((p) => p.isMetroThana).sort(byCode)[0] ?? thanas.sort(byCode)[0] ?? null;
}

async function hospitalPlace(ctx: QueryCtx, thana: Doc<'places'>) {
  const district = thana.parentId ? await ctx.db.get(thana.parentId) : null;
  if (!district?.parentId) throw appError('ERR_NOT_FOUND');
  return { divisionId: district.parentId, districtId: district._id, upazilaId: thana._id };
}

/** Makes the practice hospital if it does not exist yet (and places are loaded); gives an older one its short names. */
async function ensurePracticeHospital(ctx: MutationCtx): Promise<void> {
  const names = {
    ...PRACTICE_HOSPITAL,
    aliases: [...PRACTICE_HOSPITAL.aliases],
    searchText: hospitalSearchText(PRACTICE_HOSPITAL.nameEn, PRACTICE_HOSPITAL.nameBn, PRACTICE_HOSPITAL.aliases),
  };
  const existing = await practiceHospital(ctx);
  if (existing) {
    if (existing.searchText !== names.searchText) await ctx.db.patch(existing._id, names);
    return;
  }
  const thana = await defaultThana(ctx);
  if (!thana) return;
  await ctx.db.insert('hospitals', {
    ...names,
    type: 'hospital',
    ...(await hospitalPlace(ctx, thana)),
    lat: thana.lat,
    lng: thana.lng,
    active: true,
    isDemo: true,
  });
}

// ── Reading ─────────────────────────────────────────────────────────────────

export const status = adminQuery({
  args: {},
  handler: async (ctx) => {
    const { caller } = ctx;
    const settings = await getSettings(ctx);
    const accounts = await Promise.all(
      (await practiceAccounts(ctx)).map(async (row) => {
        const profile = await profileOf(ctx, row.authUserId);
        const donor = profile ? await donorProfileOf(ctx, profile._id) : null;
        return {
          practiceId: row.practiceId,
          name: row.name,
          role: row.role,
          donorGroup: donor?.bloodGroup ?? row.donorGroup ?? null,
          // The number itself is never shown here (visibility.ts); only whether it is checked.
          phone: !profile
            ? ('not_signed_in' as const)
            : profile.phoneVerified
              ? ('verified' as const)
              : ('unverified' as const),
          lastUsedAt: profile?.lastActiveAt ?? null,
        };
      }),
    );
    const hospital = await practiceHospital(ctx);
    const thana = hospital ? await ctx.db.get(hospital.upazilaId) : null;
    const [pilot] = settings.pilotDistrictIds;
    return {
      enabled: settings.demoAreaEnabled,
      canChange: !caller.isDemo,
      canManage: !caller.isDemo && hasRole(caller.role, 'superadmin'),
      max: settings.practiceAccountsMax,
      accounts,
      hospital: hospital
        ? {
            nameEn: hospital.nameEn,
            nameBn: hospital.nameBn,
            upazilaId: hospital.upazilaId,
            placeEn: thana?.nameEn ?? null,
            placeBn: thana?.nameBn ?? null,
            lat: hospital.lat,
            lng: hospital.lng,
          }
        : null,
      pilotDistrictId: pilot ? (pilot as Id<'places'>) : null,
    };
  },
});

// ── The switch ──────────────────────────────────────────────────────────────

export const setEnabled = adminMutation({
  args: { enabled: v.boolean() },
  handler: async (ctx, { enabled }) => {
    const { caller } = ctx;
    assertReal(caller);
    if (enabled) await ensurePracticeHospital(ctx);
    const before = await getSetting(ctx, 'demoAreaEnabled');
    if (before === enabled) return null;
    const row = await ctx.db
      .query('settings')
      .withIndex('by_key', (q) => q.eq('key', 'demoAreaEnabled'))
      .unique();
    if (row) await ctx.db.patch(row._id, { value: enabled, updatedBy: caller.profile._id });
    else await ctx.db.insert('settings', { key: 'demoAreaEnabled', value: enabled, updatedBy: caller.profile._id });
    await writeAudit(ctx, {
      actor: actorOf(caller),
      isDemo: false, // settings are the platform's own
      action: 'setting_changed',
      targetType: 'setting',
      targetId: 'demoAreaEnabled',
      meta: { key: 'demoAreaEnabled', enabled },
    });
    // Off: every practice account is signed out; the auth wrapper refuses a practice profile meanwhile (Q-059).
    if (!enabled) for (const account of await practiceAccounts(ctx)) await deleteSessions(ctx, account.authUserId);
    return null;
  },
});

// ── Practice accounts ───────────────────────────────────────────────────────

/** A uniformly random 6-digit PIN from the crypto generator. */
function generatePin(): string {
  const value = new Uint32Array(1);
  return pinFromRandom(() => {
    crypto.getRandomValues(value);
    return value[0] ?? 0;
  });
}

/** The ID the next account gets; refuses when every ID up to `practiceAccountsMax` is used. */
export const freeId = internalQuery({
  args: {},
  handler: async (ctx): Promise<string> => {
    const max = await getSetting(ctx, 'practiceAccountsMax');
    const id = nextPracticeId(
      (await practiceAccounts(ctx)).map((row) => row.practiceId),
      max,
    );
    if (!id) throw validationError({ field: 'name', messageKey: 'admin.demoFull', params: { max } });
    return id;
  },
});

export const saveAccount = internalMutation({
  args: {
    practiceId: v.string(),
    authUserId: v.string(),
    name: v.string(),
    role: practiceRole,
    donorGroup: v.optional(bloodGroup),
    actorId: v.id('profiles'),
    actorRole: v.string(),
  },
  handler: async (ctx, { actorId, actorRole, ...account }) => {
    const taken = await ctx.db
      .query('practiceAccounts')
      .withIndex('by_practiceId', (q) => q.eq('practiceId', account.practiceId))
      .unique();
    // Two super-admins at the same moment: the second one is asked to try again.
    if (taken) throw appError('ERR_INTERNAL');
    await ctx.db.insert('practiceAccounts', { ...account, createdBy: actorId });
    await ensurePracticeHospital(ctx);
    await writeAudit(ctx, {
      actor: { profileId: actorId, role: actorRole },
      isDemo: false,
      action: 'demo_account_created',
      targetType: 'practice_account',
      targetId: account.practiceId,
      meta: { role: account.role },
    });
    return null;
  },
});

export const createAccount = superadminAction({
  args: { name: v.string(), role: practiceRole, donorGroup: v.optional(bloodGroup) },
  handler: async (ctx, args): Promise<{ practiceId: string; pin: string }> => {
    const { caller } = ctx;
    assertReal(caller);
    const name = checkName(args.name);
    if (!name.ok) throw validationError(name.error);
    const practiceId: string = await ctx.runQuery(internal.admin.demo.freeId, {});
    const email = practiceEmail(practiceId);
    const pin = generatePin();

    const auth = await createAuth(ctx).$context;
    // A sign-in left behind with this address (no account row points at it) goes first — but only one older than
    // an action can run: a younger one is another super-admin making this same ID right now, so this one retries.
    const leftover = await auth.internalAdapter.findUserByEmail(email);
    if (leftover) {
      if (Date.now() - new Date(leftover.user.createdAt).getTime() < LEFTOVER_AGE_MS) throw appError('ERR_INTERNAL');
      await deleteSignIn(ctx, leftover.user.id);
    }
    const user = await auth.internalAdapter.createUser(
      { email, name: practiceId, emailVerified: true },
      { method: 'admin' },
    );
    await auth.internalAdapter.linkAccount({
      userId: user.id,
      providerId: 'credential',
      accountId: user.id,
      password: await auth.password.hash(pin),
    });
    try {
      await ctx.runMutation(internal.admin.demo.saveAccount, {
        practiceId,
        authUserId: user.id,
        name: name.value,
        role: args.role,
        ...(args.donorGroup ? { donorGroup: args.donorGroup } : {}),
        actorId: caller.profile._id,
        actorRole: caller.role,
      });
    } catch (error) {
      await deleteSignIn(ctx, user.id);
      throw error;
    }
    return { practiceId, pin };
  },
});

export const accountFor = internalQuery({
  args: { practiceId: v.string() },
  handler: (ctx, { practiceId }) => accountById(ctx, practiceId),
});

export const pinChanged = internalMutation({
  args: { practiceId: v.string(), actorId: v.id('profiles'), actorRole: v.string() },
  handler: async (ctx, { practiceId, actorId, actorRole }) => {
    const account = await accountById(ctx, practiceId);
    await deleteSessions(ctx, account.authUserId);
    await ctx.db.patch(account._id, { pinFailures: [], pinLockedUntil: undefined }); // a new PIN lifts the lock
    await writeAudit(ctx, {
      actor: { profileId: actorId, role: actorRole },
      isDemo: false,
      action: 'demo_pin_reset',
      targetType: 'practice_account',
      targetId: practiceId,
    });
    return null;
  },
});

/** A new PIN, shown once; the old one stops working and the account is signed out everywhere. */
export const newPin = superadminAction({
  args: { practiceId: v.string() },
  handler: async (ctx, { practiceId }): Promise<{ practiceId: string; pin: string }> => {
    const { caller } = ctx;
    assertReal(caller);
    const account: Doc<'practiceAccounts'> = await ctx.runQuery(internal.admin.demo.accountFor, { practiceId });
    const pin = generatePin();
    const auth = await createAuth(ctx).$context;
    await auth.internalAdapter.updatePassword(account.authUserId, await auth.password.hash(pin));
    await ctx.runMutation(internal.admin.demo.pinChanged, {
      practiceId,
      actorId: caller.profile._id,
      actorRole: caller.role,
    });
    return { practiceId, pin };
  },
});

/** Finishes deleting a removed account's practice profile when it had more than one run's worth of data. */
export const purgeRemoved = internalMutation({
  args: { profileId: v.id('profiles') },
  handler: async (ctx, { profileId }) => {
    const profile = await ctx.db.get(profileId);
    if (!profile) return null;
    if ((await purgeAccount(ctx, profile, Date.now())) === 'more')
      await ctx.scheduler.runAfter(0, internal.admin.demo.purgeRemoved, { profileId });
    return null;
  },
});

export const removeAccount = superadminMutation({
  args: { practiceId: v.string() },
  handler: async (ctx, { practiceId }) => {
    const { caller } = ctx;
    assertReal(caller);
    const account = await accountById(ctx, practiceId);
    const profile = await profileOf(ctx, account.authUserId);
    // The practice profile holds a real number: deleted now, like an account deletion without the wait (Q-059).
    if (profile) {
      if (!profile.isDemo) throw appError('ERR_DEMO_ISOLATION');
      const now = Date.now();
      await startDeletion(ctx, profile, now);
      if ((await purgeAccount(ctx, profile, now)) === 'more')
        await ctx.scheduler.runAfter(0, internal.admin.demo.purgeRemoved, { profileId: profile._id });
    } else await deleteSignIn(ctx, account.authUserId);
    await ctx.db.delete(account._id);
    await writeAudit(ctx, {
      actor: actorOf(caller),
      isDemo: false,
      action: 'demo_account_removed',
      targetType: 'practice_account',
      targetId: practiceId,
    });
    return null;
  },
});

// ── Practice hospital ───────────────────────────────────────────────────────

/** Moves the practice hospital to the venue (makes it first if needed); the thana must be in the pilot district. */
export const placeHospital = superadminMutation({
  args: { upazilaId: v.id('places'), lat: v.number(), lng: v.number() },
  handler: async (ctx, { upazilaId, lat, lng }) => {
    const { caller } = ctx;
    assertReal(caller);
    if (!inBangladesh(lat, lng)) throw validationError({ field: 'lat', messageKey: 'admin.demoPointInvalid' });
    const thana = await ctx.db.get(upazilaId);
    const pilot = await getSetting(ctx, 'pilotDistrictIds');
    if (!thana || thana.level !== 'upazila' || !thana.parentId || !pilot.includes(thana.parentId))
      throw validationError({ field: 'upazilaId', messageKey: 'admin.demoThanaInvalid' });
    await ensurePracticeHospital(ctx);
    const hospital = await practiceHospital(ctx);
    if (!hospital) throw appError('ERR_NOT_FOUND');
    await ctx.db.patch(hospital._id, { ...(await hospitalPlace(ctx, thana)), lat, lng });
    await writeAudit(ctx, {
      actor: actorOf(caller),
      isDemo: false,
      action: 'demo_hospital_placed',
      targetType: 'hospital',
      targetId: hospital._id,
      meta: { upazila: thana.code },
    });
    return null;
  },
});

// ── Reset ───────────────────────────────────────────────────────────────────

export const reset = adminMutation({
  args: {},
  handler: async (ctx) => {
    const { caller } = ctx;
    assertReal(caller);
    await writeAudit(ctx, {
      actor: actorOf(caller),
      isDemo: false, // an operator's action, in the real world like the other demo_* actions (specs §6.0)
      action: 'demo_reset',
      targetType: 'practice_area',
      targetId: 'practice',
    });
    await ctx.scheduler.runAfter(0, internal.admin.demo.resetBatch, {});
    return null;
  },
});

/** One batch of "Reset practice data"; schedules the next until nothing is left, then recomputes the stats. */
export const resetBatch = internalMutation({
  args: {},
  handler: async (ctx): Promise<'more' | 'done'> => {
    const again = async () => {
      await ctx.scheduler.runAfter(0, internal.admin.demo.resetBatch, {});
      return 'more' as const;
    };

    const events = await ctx.db
      .query('events')
      .withIndex('by_demo', (q) => q.eq('isDemo', true))
      .take(RESET_EVENTS);
    for (const event of events) await ctx.db.delete(event._id);
    if (events.length === RESET_EVENTS) return again();

    const requests = await ctx.db
      .query('requests')
      .withIndex('by_status_district', (q) => q.eq('isDemo', true))
      .take(RESET_REQUESTS);
    for (const request of requests) {
      if (request.status !== 'closed') await countClaim(ctx, request.claimedByVolunteerId, -1);
      const rows = [
        ...(await ctx.db
          .query('responses')
          .withIndex('by_request_state', (q) => q.eq('requestId', request._id))
          .collect()),
        ...(await ctx.db
          .query('contactReveals')
          .withIndex('by_request', (q) => q.eq('requestId', request._id))
          .collect()),
        ...(await ctx.db
          .query('notifications')
          .withIndex('by_request', (q) => q.eq('requestId', request._id))
          .collect()),
      ];
      for (const row of rows) await ctx.db.delete(row._id);
      if (request.slipFileId) await ctx.storage.delete(request.slipFileId);
      await ctx.db.delete(request._id);
    }
    if (requests.length > 0) return again();

    const items = await ctx.db
      .query('moderationItems')
      .withIndex('by_status', (q) => q.eq('isDemo', true))
      .take(RESET_ITEMS);
    for (const item of items) {
      for (const report of await ctx.db
        .query('reports')
        .withIndex('by_item', (q) => q.eq('moderationItemId', item._id))
        .collect())
        await ctx.db.delete(report._id);
      await ctx.db.delete(item._id);
    }
    if (items.length > 0) return again();

    // The practice funnel empties at once instead of at the next 5-minute run.
    await scheduleRecompute(ctx);
    return 'done';
  },
});
