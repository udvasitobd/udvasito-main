/**
 * Hospital slips (F-209, F-706, US-R13, US-V05, VAL-12, S-26, Q-081): the family uploads a photo
 * (`requests.generateSlipUploadUrl`, `requests.attachSlip`), volunteers check it (`slips.queue`, `slips.review`), the
 * photo is seen only through `GET /slip/<requestId>` — the family, a volunteer whose board covers the request, an admin;
 * every view but the family's audited — and the daily job deletes it after close (S-26) along with uploads nothing kept.
 * Everything is not found while `features.slips` is off. Fake timers keep the push component from calling Expo.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { readAppError } from './_lib/errors';
import { defaultSettings } from './rules/settings';
import { SLIP_MAX_BYTES } from './rules/slips';
import { DAY_MS } from './rules/time';
import {
  approvedVolunteer,
  insertProfile,
  requestArgs,
  setupMatching,
  signIn,
  type MatchPlaces,
  type ProfileOverrides,
  type T,
} from './test.setup';

/** A signed-in person's client (`t.withIdentity`). */
type As = Awaited<ReturnType<typeof signIn>>['as'];

const NOW = Date.UTC(2026, 11, 1, 4, 0); // 10:00 in Dhaka

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

const codeOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
    return null;
  } catch (error) {
    return readAppError(error)?.code ?? `non-app error: ${String(error)}`;
  }
};

const setSlips = (t: T, slips: boolean) =>
  t.run(async (ctx) => {
    const value = { ...defaultSettings().features, slips };
    const row = await ctx.db
      .query('settings')
      .withIndex('by_key', (q) => q.eq('key', 'features'))
      .unique();
    if (row) await ctx.db.patch(row._id, { value });
    else await ctx.db.insert('settings', { key: 'features', value });
  });

let people = 0;
async function person(t: T, overrides: ProfileOverrides = {}) {
  people += 1;
  const { as, userId } = await signIn(t, `slip-person${people}@example.com`);
  const profileId = await insertProfile(t, userId, { phone: `+88017${String(people).padStart(8, '0')}`, ...overrides });
  return { as, profileId };
}

/** A photo in storage, as the app's upload leaves it. */
const stored = (t: T, size = 2000, type = 'image/jpeg') =>
  t.run((ctx) => ctx.storage.store(new Blob([new Uint8Array(size).fill(7)], { type })));

const requestOf = (t: T, requestId: Id<'requests'>) => t.run((ctx) => ctx.db.get(requestId));
const fileExists = (t: T, fileId: Id<'_storage'>) => t.run(async (ctx) => (await ctx.db.system.get(fileId)) !== null);
const auditOf = (t: T, action: string) =>
  t.run(async (ctx) => (await ctx.db.query('auditLog').collect()).filter((row) => row.action === action));
const eventsNamed = (t: T, name: string) =>
  t.run(async (ctx) => (await ctx.db.query('events').collect()).filter((e) => e.name === name));

/** The switch on, a family's request in Kotwali, and a volunteer whose board covers Kotwali. */
async function scene(where?: MatchPlaces) {
  const setup = await setupMatching();
  const { t } = setup;
  await setSlips(t, true);
  const family = await person(t, { firstName: 'Amina' });
  const { requestId } = await family.as.mutation(api.requests.create, requestArgs(where ?? setup.where));
  const volunteer = await approvedVolunteer(t, setup.where);
  return { ...setup, family, requestId, volunteer };
}

/** The family attaches a photo; returns its storage id. */
async function attached(t: T, family: { as: As }, requestId: Id<'requests'>) {
  const storageId = await stored(t);
  await family.as.mutation(api.requests.attachSlip, { requestId, storageId });
  return storageId;
}

describe('requests.generateSlipUploadUrl', () => {
  it('gives the family an upload address for their open request; anyone else or a switched-off app: not found', async () => {
    const { t, family, requestId, volunteer } = await scene();
    const { uploadUrl } = await family.as.mutation(api.requests.generateSlipUploadUrl, { requestId });
    expect(typeof uploadUrl).toBe('string');

    const stranger = await person(t);
    expect(await codeOf(stranger.as.mutation(api.requests.generateSlipUploadUrl, { requestId }))).toBe('ERR_NOT_FOUND');
    expect(await codeOf(volunteer.as.mutation(api.requests.generateSlipUploadUrl, { requestId }))).toBe(
      'ERR_NOT_FOUND',
    );
    expect(await codeOf(t.mutation(api.requests.generateSlipUploadUrl, { requestId }))).toBe('ERR_UNAUTHENTICATED');
    await setSlips(t, false);
    expect(await codeOf(family.as.mutation(api.requests.generateSlipUploadUrl, { requestId }))).toBe('ERR_NOT_FOUND');
  });

  it('not once the request is closed or verified', async () => {
    const { t, family, requestId } = await scene();
    await t.run((ctx) => ctx.db.patch(requestId, { verifiedBadge: true }));
    expect(await codeOf(family.as.mutation(api.requests.generateSlipUploadUrl, { requestId }))).toBe('ERR_NOT_FOUND');
    await family.as.mutation(api.requests.close, { requestId, reason: 'not_needed' });
    expect(await codeOf(family.as.mutation(api.requests.generateSlipUploadUrl, { requestId }))).toBe(
      'ERR_REQUEST_CLOSED',
    );
  });

  it('10 a day per person, then ERR_RATE_LIMITED', async () => {
    const { family, requestId } = await scene();
    for (let i = 0; i < 10; i += 1) await family.as.mutation(api.requests.generateSlipUploadUrl, { requestId });
    expect(await codeOf(family.as.mutation(api.requests.generateSlipUploadUrl, { requestId }))).toBe(
      'ERR_RATE_LIMITED',
    );
  });
});

describe('requests.attachSlip', () => {
  it('keeps the photo as the slip, waiting for a check; after “can’t verify” a new one replaces it (deleted)', async () => {
    const { t, family, requestId, volunteer } = await scene();
    const first = await attached(t, family, requestId);
    expect(await requestOf(t, requestId)).toMatchObject({ slipFileId: first, slipStatus: 'pending' });
    // The same photo sent again (a lost answer) changes nothing.
    await family.as.mutation(api.requests.attachSlip, { requestId, storageId: first });
    expect(await fileExists(t, first)).toBe(true);

    await volunteer.as.mutation(api.slips.review, {
      requestId,
      decision: 'reject',
      reason: 'The name on the slip is not readable.',
    });
    const second = await attached(t, family, requestId);
    expect(await requestOf(t, requestId)).toMatchObject({ slipFileId: second, slipStatus: 'pending' });
    expect((await requestOf(t, requestId))?.slipReviewReason).toBeUndefined();
    expect(await fileExists(t, first)).toBe(false);
  });

  it('while a slip waits for a check its photo never changes: no upload address, an upload is deleted', async () => {
    const { t, family, requestId } = await scene();
    const first = await attached(t, family, requestId);
    expect(await codeOf(family.as.mutation(api.requests.generateSlipUploadUrl, { requestId }))).toBe('ERR_NOT_FOUND');
    const swap = await stored(t);
    expect(await family.as.mutation(api.requests.attachSlip, { requestId, storageId: swap })).toBeNull();
    expect(await fileExists(t, swap)).toBe(false);
    expect(await fileExists(t, first)).toBe(true);
    expect(await requestOf(t, requestId)).toMatchObject({ slipFileId: first, slipStatus: 'pending' });
  });

  it('checks the stored file again (VAL-12); a wrong one is left for the daily sweep', async () => {
    const { t, family, requestId } = await scene();
    const refused = [];
    for (const [size, type, key] of [
      [2000, 'image/svg+xml', 'validation.VAL-12.type'],
      [2000, 'text/html', 'validation.VAL-12.type'],
      [SLIP_MAX_BYTES + 1, 'image/jpeg', 'validation.VAL-12.size'],
    ] as const) {
      const storageId = await stored(t, size, type);
      const error = await family.as.mutation(api.requests.attachSlip, { requestId, storageId }).catch((e) => e);
      expect(readAppError(error)).toMatchObject({ code: 'ERR_VALIDATION', field: 'slip', messageKey: key });
      refused.push(storageId);
    }
    expect(await requestOf(t, requestId)).toMatchObject({ slipStatus: 'none' });
    const png = await stored(t, SLIP_MAX_BYTES, 'image/png');
    await family.as.mutation(api.requests.attachSlip, { requestId, storageId: png });
    expect(await requestOf(t, requestId)).toMatchObject({ slipFileId: png, slipStatus: 'pending' });
    vi.setSystemTime(NOW + DAY_MS + 60_000);
    await t.mutation(internal.retention.sweepUploads, {});
    for (const storageId of refused) expect(await fileExists(t, storageId)).toBe(false);
    expect(await fileExists(t, png)).toBe(true);
  });

  it('a verified request: the upload is deleted, nothing changes; a closed one: ERR_REQUEST_CLOSED', async () => {
    const { t, family, requestId, where } = await scene();
    await t.run((ctx) => ctx.db.patch(requestId, { verifiedBadge: true }));
    const late = await stored(t);
    expect(await family.as.mutation(api.requests.attachSlip, { requestId, storageId: late })).toBeNull();
    expect(await fileExists(t, late)).toBe(false);
    expect(await requestOf(t, requestId)).toMatchObject({ slipStatus: 'none' });

    const other = await person(t);
    const { requestId: otherRequest } = await other.as.mutation(api.requests.create, requestArgs(where));
    await other.as.mutation(api.requests.close, { requestId: otherRequest, reason: 'fulfilled' });
    const closed = await stored(t);
    expect(
      await codeOf(other.as.mutation(api.requests.attachSlip, { requestId: otherRequest, storageId: closed })),
    ).toBe('ERR_REQUEST_CLOSED');
    expect(await requestOf(t, otherRequest)).toMatchObject({ slipStatus: 'none' });
  });

  it('never takes a file another request or an export keeps, and never deletes it', async () => {
    const { t, family, requestId, where } = await scene();
    const theirs = await attached(t, family, requestId);
    const other = await person(t);
    const { requestId: otherRequest } = await other.as.mutation(api.requests.create, requestArgs(where));
    expect(
      await codeOf(other.as.mutation(api.requests.attachSlip, { requestId: otherRequest, storageId: theirs })),
    ).toBe('ERR_NOT_FOUND');
    const exportFile = await stored(t, 100, 'image/jpeg');
    await t.run((ctx) =>
      ctx.db.insert('exports', {
        kind: 'my_data',
        requestedBy: other.profileId,
        fileId: exportFile,
        expiresAt: NOW + DAY_MS,
      }),
    );
    expect(
      await codeOf(other.as.mutation(api.requests.attachSlip, { requestId: otherRequest, storageId: exportFile })),
    ).toBe('ERR_NOT_FOUND');
    expect(await fileExists(t, theirs)).toBe(true);
    expect(await fileExists(t, exportFile)).toBe(true);
  });

  it('only the family, only while the switch is on', async () => {
    const { t, family, requestId, volunteer } = await scene();
    const storageId = await stored(t);
    const stranger = await person(t);
    expect(await codeOf(stranger.as.mutation(api.requests.attachSlip, { requestId, storageId }))).toBe('ERR_NOT_FOUND');
    expect(await codeOf(volunteer.as.mutation(api.requests.attachSlip, { requestId, storageId }))).toBe(
      'ERR_NOT_FOUND',
    );
    expect(await codeOf(t.mutation(api.requests.attachSlip, { requestId, storageId }))).toBe('ERR_UNAUTHENTICATED');
    await setSlips(t, false);
    expect(await codeOf(family.as.mutation(api.requests.attachSlip, { requestId, storageId }))).toBe('ERR_NOT_FOUND');
    expect(await requestOf(t, requestId)).toMatchObject({ slipStatus: 'none' });
    expect(await fileExists(t, storageId)).toBe(true);
  });
});

describe('the slip on SCR-M03 (requests.getForOwner)', () => {
  it('none → waiting (no buttons) → can’t verify with the reason (a new one may be sent) → verified: no panel', async () => {
    const { t, family, requestId, volunteer } = await scene();
    const view = () => family.as.query(api.requests.getForOwner, { requestId });
    expect((await view()).slip).toEqual({ status: 'none', reason: null, canAttach: true });
    await attached(t, family, requestId);
    expect((await view()).slip).toEqual({ status: 'pending', reason: null, canAttach: false });
    await volunteer.as.mutation(api.slips.review, {
      requestId,
      decision: 'reject',
      reason: 'The name on the slip is not readable.',
    });
    expect((await view()).slip).toEqual({
      status: 'rejected',
      reason: 'The name on the slip is not readable.',
      canAttach: true,
    });
    await setSlips(t, false);
    expect((await view()).slip).toBeNull();
    await setSlips(t, true);
    await attached(t, family, requestId);
    await volunteer.as.mutation(api.slips.review, { requestId, decision: 'approve' });
    expect((await view()).slip).toBeNull(); // the badge says so
    expect((await view()).request.verified).toBe(true);
  });

  it('no panel for a frozen account (read-only) nor on a closed request', async () => {
    const { t, family, requestId } = await scene();
    await attached(t, family, requestId);
    const view = () => family.as.query(api.requests.getForOwner, { requestId });
    await t.run((ctx) => ctx.db.patch(family.profileId, { status: 'frozen' }));
    expect((await view()).slip).toBeNull();
    await t.run((ctx) => ctx.db.patch(family.profileId, { status: 'active' }));
    expect((await view()).slip).toMatchObject({ status: 'pending' });
    await family.as.mutation(api.requests.close, { requestId, reason: 'not_needed' });
    expect((await view()).slip).toBeNull();
  });
});

describe('slips.queue (SCR-V04)', () => {
  it('waiting slips of open requests on the volunteer’s board, oldest first; basics only, no number', async () => {
    const { t, family, requestId, volunteer, where } = await scene();
    expect(await volunteer.as.query(api.slips.queue, {})).toEqual([]);
    await attached(t, family, requestId);
    vi.setSystemTime(NOW + 60_000);
    const later = await person(t);
    const { requestId: second } = await later.as.mutation(
      api.requests.create,
      requestArgs(where, { bloodGroup: 'O-' }),
    );
    await attached(t, later, second);
    const queue = await volunteer.as.query(api.slips.queue, {});
    expect(queue.map((item) => item.requestId)).toEqual([requestId, second]);
    expect(queue[0]).toMatchObject({
      status: 'live',
      bloodGroup: 'B+',
      component: 'whole_blood',
      unitsNeeded: 2,
      place: { en: 'Max Hospital, Mehedibag' },
    });
    expect(queue[0]!.sentAt).toBeGreaterThanOrEqual(NOW);
    expect(queue[0]!.sentAt).toBeLessThan(queue[1]!.sentAt);
    expect(JSON.stringify(queue)).not.toMatch(/\+?8801[3-9]\d{8}|01812345678|Amina|_storage|slipFileId/);

    // Reviewed, closed or hidden slips leave the queue.
    await volunteer.as.mutation(api.slips.review, { requestId, decision: 'approve' });
    await t.run((ctx) => ctx.db.patch(second, { hiddenByModerator: true }));
    expect(await volunteer.as.query(api.slips.queue, {})).toEqual([]);
  });

  it('never the volunteer’s own request, nor one outside their board; an admin sees every district', async () => {
    const { t, family, requestId, volunteer, where } = await scene();
    await attached(t, family, requestId);
    const { requestId: own } = await volunteer.as.mutation(api.requests.create, requestArgs(where));
    await attached(t, volunteer, own);
    expect((await volunteer.as.query(api.slips.queue, {})).map((item) => item.requestId)).toEqual([requestId]);

    const elsewhere = await approvedVolunteer(t, where, {
      volunteer: { upazilaIds: [], districtIds: [where.otherDistrict] },
    });
    expect(await elsewhere.as.query(api.slips.queue, {})).toEqual([]);
    const admin = await person(t, { role: 'admin' });
    expect((await admin.as.query(api.slips.queue, {})).map((item) => item.requestId).sort()).toEqual(
      [requestId, own].sort(),
    );
  });

  it('volunteers only; empty for a frozen account and while off; practice and real never meet', async () => {
    const { t, family, requestId, volunteer, where } = await scene();
    await attached(t, family, requestId);
    const member = await person(t);
    expect(await codeOf(member.as.query(api.slips.queue, {}))).toBe('ERR_FORBIDDEN');
    expect(await codeOf(t.query(api.slips.queue, {}))).toBe('ERR_UNAUTHENTICATED');
    const applied = await approvedVolunteer(t, where, { volunteer: { status: 'pending' } });
    expect(await codeOf(applied.as.query(api.slips.queue, {}))).toBe('ERR_FORBIDDEN');
    const practice = await approvedVolunteer(t, where, { profile: { isDemo: true } });
    expect(await practice.as.query(api.slips.queue, {})).toEqual([]);
    expect(await volunteer.as.query(api.slips.queue, {})).toHaveLength(1);
    await t.run((ctx) => ctx.db.patch(volunteer.profileId, { status: 'frozen' }));
    expect(await volunteer.as.query(api.slips.queue, {})).toEqual([]);
    await t.run((ctx) => ctx.db.patch(volunteer.profileId, { status: 'active' }));
    await setSlips(t, false);
    expect(await volunteer.as.query(api.slips.queue, {})).toEqual([]);
  });
});

describe('slips.review', () => {
  it('approve: the verified badge, audited and counted without any text', async () => {
    const { t, family, requestId, volunteer } = await scene();
    await attached(t, family, requestId);
    await volunteer.as.mutation(api.slips.review, { requestId, decision: 'approve' });
    expect(await requestOf(t, requestId)).toMatchObject({
      slipStatus: 'approved',
      verifiedBadge: true,
      slipReviewedBy: volunteer.profileId,
    });
    const [audit] = await auditOf(t, 'slip_reviewed');
    expect(audit).toMatchObject({ targetType: 'request', targetId: requestId, meta: { result: 'approved' } });
    const [event] = await eventsNamed(t, 'slip_reviewed');
    expect(event).toMatchObject({ requestId, props: { result: 'approved' }, actorRole: 'volunteer' });
    // Done once: a second check finds nothing waiting.
    expect(
      await codeOf(volunteer.as.mutation(api.slips.review, { requestId, decision: 'reject', reason: 'Blurred.' })),
    ).toBe('ERR_NOT_FOUND');
  });

  it('reject needs a reason (VAL-18), which the family sees — never the audit log', async () => {
    const { t, family, requestId, volunteer } = await scene();
    await attached(t, family, requestId);
    const error = await volunteer.as
      .mutation(api.slips.review, { requestId, decision: 'reject', reason: 'no' })
      .catch((e) => e);
    expect(readAppError(error)).toMatchObject({ code: 'ERR_VALIDATION', messageKey: 'validation.VAL-18.invalid' });
    expect(await codeOf(volunteer.as.mutation(api.slips.review, { requestId, decision: 'reject' }))).toBe(
      'ERR_VALIDATION',
    );
    await volunteer.as.mutation(api.slips.review, {
      requestId,
      decision: 'reject',
      reason: '  The slip is cut off.  ',
    });
    expect(await requestOf(t, requestId)).toMatchObject({
      slipStatus: 'rejected',
      verifiedBadge: false,
      slipReviewReason: 'The slip is cut off.',
    });
    const [audit] = await auditOf(t, 'slip_reviewed');
    expect(JSON.stringify(audit)).not.toContain('cut off');
  });

  it('never on the volunteer’s own request (ERR_SELF_VERIFICATION); a closed one: ERR_REQUEST_CLOSED', async () => {
    const { t, family, requestId, volunteer, where } = await scene();
    const { requestId: own } = await volunteer.as.mutation(api.requests.create, requestArgs(where));
    await attached(t, volunteer, own);
    expect(await codeOf(volunteer.as.mutation(api.slips.review, { requestId: own, decision: 'approve' }))).toBe(
      'ERR_SELF_VERIFICATION',
    );
    await attached(t, family, requestId);
    await family.as.mutation(api.requests.close, { requestId, reason: 'fulfilled' });
    expect(await codeOf(volunteer.as.mutation(api.slips.review, { requestId, decision: 'approve' }))).toBe(
      'ERR_REQUEST_CLOSED',
    );
  });

  it('volunteers whose board covers the request, admins anywhere; off: not found', async () => {
    const { t, family, requestId, volunteer, where } = await scene();
    await attached(t, family, requestId);
    const member = await person(t);
    expect(await codeOf(member.as.mutation(api.slips.review, { requestId, decision: 'approve' }))).toBe(
      'ERR_FORBIDDEN',
    );
    const elsewhere = await approvedVolunteer(t, where, {
      volunteer: { upazilaIds: [], districtIds: [where.otherDistrict] },
    });
    expect(await codeOf(elsewhere.as.mutation(api.slips.review, { requestId, decision: 'approve' }))).toBe(
      'ERR_NOT_FOUND',
    );
    await setSlips(t, false);
    expect(await codeOf(volunteer.as.mutation(api.slips.review, { requestId, decision: 'approve' }))).toBe(
      'ERR_NOT_FOUND',
    );
    await setSlips(t, true);
    const admin = await person(t, { role: 'admin' });
    await admin.as.mutation(api.slips.review, { requestId, decision: 'approve' });
    expect(await requestOf(t, requestId)).toMatchObject({ verifiedBadge: true });
  });
});

describe('the volunteer view (volunteers.getRequest)', () => {
  it('shows the slip’s state and whether this volunteer may check it (not while frozen)', async () => {
    const { t, family, requestId, volunteer } = await scene();
    expect((await volunteer.as.query(api.volunteers.getRequest, { requestId })).slip).toBeNull();
    await attached(t, family, requestId);
    expect((await volunteer.as.query(api.volunteers.getRequest, { requestId })).slip).toEqual({
      status: 'pending',
      reason: null,
      canReview: true,
    });
    await t.run((ctx) => ctx.db.patch(volunteer.profileId, { status: 'frozen' }));
    expect((await volunteer.as.query(api.volunteers.getRequest, { requestId })).slip).toMatchObject({
      canReview: false,
    });
    await t.run((ctx) => ctx.db.patch(volunteer.profileId, { status: 'active' }));
    await setSlips(t, false);
    expect((await volunteer.as.query(api.volunteers.getRequest, { requestId })).slip).toBeNull();
  });

  it('the board marks a request whose slip waits for a check, only while the switch is on', async () => {
    const { t, family, requestId, volunteer } = await scene();
    const board = async () =>
      (
        await volunteer.as.query(api.volunteers.board, {
          filters: { claim: 'all', group: null, component: null, text: '' },
          paginationOpts: { numItems: 20, cursor: null },
        })
      ).page.find((item) => item.requestId === requestId);
    expect(await board()).toMatchObject({ slipPending: false });
    await attached(t, family, requestId);
    expect(await board()).toMatchObject({ slipPending: true });
    await setSlips(t, false);
    expect(await board()).toMatchObject({ slipPending: false });
  });
});

describe('GET /slip/<requestId>', () => {
  const get = (client: T | As, requestId: string) => client.fetch(`/slip/${requestId}`, { method: 'GET' });

  it('the family sees their photo (not audited); never cached', async () => {
    const { t, family, requestId } = await scene();
    await attached(t, family, requestId);
    const response = await get(family.as, requestId);
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('image/jpeg');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect((await response.arrayBuffer()).byteLength).toBe(2000);
    expect(await auditOf(t, 'slip_viewed')).toEqual([]);
  });

  it('a volunteer whose board covers it, and an admin (also while hidden): each view audited', async () => {
    const { t, family, requestId, volunteer } = await scene();
    await attached(t, family, requestId);
    expect((await get(volunteer.as, requestId)).status).toBe(200);
    await t.run((ctx) => ctx.db.patch(requestId, { hiddenByModerator: true }));
    expect((await get(volunteer.as, requestId)).status).toBe(404);
    const admin = await person(t, { role: 'admin' });
    expect((await get(admin.as, requestId)).status).toBe(200);
    const views = await auditOf(t, 'slip_viewed');
    expect(views.map((row) => row.actorId)).toEqual([volunteer.profileId, admin.profileId]);
    expect(views[0]).toMatchObject({ targetType: 'request', targetId: requestId });
  });

  it('401 signed out; 404 for anyone else, another board, no slip, a bad id or while off; 403 frozen — always', async () => {
    const { t, family, requestId, volunteer, where } = await scene();
    expect((await get(family.as, requestId)).status).toBe(404); // no slip yet
    await attached(t, family, requestId);
    expect((await get(t, requestId)).status).toBe(401);
    const stranger = await person(t);
    expect((await get(stranger.as, requestId)).status).toBe(404);
    const elsewhere = await approvedVolunteer(t, where, {
      volunteer: { upazilaIds: [], districtIds: [where.otherDistrict] },
    });
    expect((await get(elsewhere.as, requestId)).status).toBe(404);
    const applied = await approvedVolunteer(t, where, { volunteer: { status: 'pending' } });
    expect((await get(applied.as, requestId)).status).toBe(404);
    const practice = await approvedVolunteer(t, where, { profile: { isDemo: true } });
    expect((await get(practice.as, requestId)).status).toBe(404);
    expect((await get(volunteer.as, 'not-an-id')).status).toBe(404);
    await t.run((ctx) => ctx.db.patch(volunteer.profileId, { status: 'frozen' }));
    expect((await get(volunteer.as, requestId)).status).toBe(403);
    expect((await get(volunteer.as, 'not-an-id')).status).toBe(403); // the same answer, slip or not
    await setSlips(t, false);
    expect((await get(volunteer.as, requestId)).status).toBe(403);
    expect((await get(family.as, requestId)).status).toBe(404);
    expect(await auditOf(t, 'slip_viewed')).toEqual([]);
  });

  it('OPTIONS lets the web app send its sign-in', async () => {
    const { t, requestId } = await scene();
    const response = await t.fetch(`/slip/${requestId}`, { method: 'OPTIONS' });
    expect(response.status).toBe(204);
    expect(response.headers.get('Access-Control-Allow-Headers')).toBe('Authorization');
    expect(response.headers.get('Access-Control-Allow-Methods')).toBe('GET');
  });
});

describe('S-26 and uploads nothing kept (retention)', () => {
  it('deletes the photo of a request closed long enough ago; the verified badge stays', async () => {
    const { t, family, requestId, volunteer, where } = await scene();
    const photo = await attached(t, family, requestId);
    await volunteer.as.mutation(api.slips.review, { requestId, decision: 'approve' });
    await family.as.mutation(api.requests.close, { requestId, reason: 'fulfilled' });
    const recent = await person(t);
    const { requestId: second } = await recent.as.mutation(api.requests.create, requestArgs(where));
    const kept = await attached(t, recent, second);
    const open = await person(t);
    const { requestId: third } = await open.as.mutation(api.requests.create, requestArgs(where));
    const live = await attached(t, open, third);

    // S-26 = 7 days. Five days later: nothing is due yet.
    vi.setSystemTime(NOW + 5 * DAY_MS);
    await recent.as.mutation(api.requests.close, { requestId: second, reason: 'not_needed' });
    await setSlips(t, false); // the job runs while the switch is off too
    await t.mutation(internal.retention.deleteSlips, {});
    expect(await fileExists(t, photo)).toBe(true);
    // Six days after close: the next run would be past 7 days, so it goes now.
    vi.setSystemTime(NOW + 6 * DAY_MS);
    await t.mutation(internal.retention.deleteSlips, {});
    expect(await fileExists(t, photo)).toBe(false);
    expect(await requestOf(t, requestId)).toMatchObject({ slipStatus: 'none', verifiedBadge: true });
    expect((await requestOf(t, requestId))?.slipFileId).toBeUndefined();
    expect(await fileExists(t, kept)).toBe(true);
    expect(await fileExists(t, live)).toBe(true);
  });

  it('deletes uploads a day or more old that no request or export keeps', async () => {
    const { t, family, requestId } = await scene();
    const slip = await attached(t, family, requestId);
    const lost = await stored(t);
    const exportFile = await stored(t, 100, 'application/json');
    await t.run((ctx) =>
      ctx.db.insert('exports', {
        kind: 'my_data',
        requestedBy: family.profileId,
        fileId: exportFile,
        expiresAt: NOW + DAY_MS,
      }),
    );
    vi.setSystemTime(NOW + 12 * 60 * 60 * 1000);
    const fresh = await stored(t);
    await t.mutation(internal.retention.sweepUploads, {});
    expect(await fileExists(t, lost)).toBe(true); // half a day: maybe still being attached

    vi.setSystemTime(NOW + DAY_MS + 60_000);
    await t.mutation(internal.retention.sweepUploads, {});
    expect(await fileExists(t, lost)).toBe(false);
    expect(await fileExists(t, slip)).toBe(true);
    expect(await fileExists(t, exportFile)).toBe(true);
    expect(await fileExists(t, fresh)).toBe(true);
  });

  it('looks at every upload a day or more old however old, a batch at a time', async () => {
    const { t, family, requestId } = await scene();
    const slip = await attached(t, family, requestId);
    const lost = [];
    for (let i = 0; i < 101; i += 1) lost.push(await stored(t, 10));
    vi.setSystemTime(NOW + 30 * DAY_MS); // the daily job missed a month
    const sweeps = async () =>
      (await t.run((ctx) => ctx.db.system.query('_scheduled_functions').collect())).filter(
        (job) => job.name.includes('sweepUploads') && job.state.kind === 'pending',
      );
    await t.mutation(internal.retention.sweepUploads, {});
    const [next, ...more] = await sweeps();
    expect(more).toEqual([]);
    expect((await Promise.all(lost.map((id) => fileExists(t, id)))).filter(Boolean)).toHaveLength(2);
    await t.mutation(internal.retention.sweepUploads, next!.args[0] as { after: number });
    for (const id of lost) expect(await fileExists(t, id)).toBe(false);
    expect(await fileExists(t, slip)).toBe(true);
  });

  it('an account deleted with a slip waiting: the photo goes, the slip is none again', async () => {
    const { t, family, requestId } = await scene();
    const photo = await attached(t, family, requestId);
    const requestedAt = NOW - (defaultSettings().deletionDays + 1) * DAY_MS;
    await t.run((ctx) =>
      ctx.db.patch(family.profileId, { status: 'deletion_pending', deletionRequestedAt: requestedAt }),
    );
    await t.mutation(internal.retention.purge, { profileId: family.profileId, requestedAt });
    expect(await fileExists(t, photo)).toBe(false);
    expect(await requestOf(t, requestId)).toMatchObject({ status: 'closed', slipStatus: 'none' });
    expect((await requestOf(t, requestId))?.slipFileId).toBeUndefined();
  });
});
