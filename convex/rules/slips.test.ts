import { describe, expect, it } from 'vitest';

import {
  canAttachSlip,
  checkSlipPick,
  checkSlipResult,
  checkStoredSlip,
  SLIP_JPEG_QUALITY,
  SLIP_MAX_BYTES,
  SLIP_MAX_SIDE_PX,
  SLIP_ORIGINAL_MAX_BYTES,
  slipDeleteCutoff,
  slipPickType,
  slipResize,
  slipReviewBlocker,
} from './slips';
import { DAY_MS } from './time';

const typeError = { ok: false, error: { field: 'slip', messageKey: 'validation.VAL-12.type' } };
const sizeError = { ok: false, error: { field: 'slip', messageKey: 'validation.VAL-12.size' } };

describe('VAL-12 numbers', () => {
  it('are the ones in specs §4', () => {
    expect(SLIP_ORIGINAL_MAX_BYTES).toBe(10 * 1024 * 1024);
    expect(SLIP_MAX_SIDE_PX).toBe(1600);
    expect(SLIP_JPEG_QUALITY).toBe(0.7);
    expect(SLIP_MAX_BYTES).toBe(500 * 1024);
  });
});

describe('the photo a person picks (VAL-12)', () => {
  it.each([
    [{ mimeType: 'image/jpeg' }, 'image/jpeg'],
    [{ mimeType: 'IMAGE/PNG ' }, 'image/png'],
    [{ mimeType: 'image/webp' }, 'image/webp'],
    [{ mimeType: 'image/heic' }, 'image/heic'],
    [{ mimeType: 'image/heif' }, 'image/heif'],
    [{ mimeType: null, fileName: 'slip.JPG' }, 'image/jpeg'],
    [{ fileName: 'IMG_0001.heic' }, 'image/heic'],
    [{ mimeType: '', fileName: 'scan.jpeg' }, 'image/jpeg'],
  ])('takes %j as %s', (input, type) => {
    expect(slipPickType(input)).toBe(type);
    expect(checkSlipPick(input)).toEqual({ ok: true, value: true });
  });

  it.each([
    [{ mimeType: 'application/pdf' }],
    [{ mimeType: 'image/gif' }],
    [{ mimeType: 'image/svg+xml', fileName: 'slip.jpg' }],
    [{ fileName: 'slip.pdf' }],
    [{ fileName: 'slip' }],
    [{}],
  ])('refuses %j: not a photo', (input) => {
    expect(slipPickType(input)).toBeNull();
    expect(checkSlipPick(input)).toEqual(typeError);
  });

  it('refuses a photo over 10 MB; an unknown size passes (the shrunk photo is checked)', () => {
    expect(checkSlipPick({ mimeType: 'image/jpeg', size: SLIP_ORIGINAL_MAX_BYTES })).toEqual({ ok: true, value: true });
    expect(checkSlipPick({ mimeType: 'image/jpeg', size: SLIP_ORIGINAL_MAX_BYTES + 1 })).toEqual(sizeError);
    expect(checkSlipPick({ mimeType: 'image/jpeg', size: null })).toEqual({ ok: true, value: true });
  });

  it('shrinks to 1600 px on the longest side, keeping the shape', () => {
    expect(slipResize(4000, 3000)).toEqual({ width: 1600, height: 1200 });
    expect(slipResize(3000, 4000)).toEqual({ width: 1200, height: 1600 });
    expect(slipResize(1601, 1)).toEqual({ width: 1600, height: 1 });
    expect(slipResize(9000, 10)).toEqual({ width: 1600, height: 2 });
    expect(slipResize(1600, 1200)).toBeNull();
    expect(slipResize(800, 600)).toBeNull();
    expect(slipResize(Number.NaN, 0)).toBeNull();
  });

  it('sends the shrunk photo only when it is at most 500 KB', () => {
    expect(checkSlipResult(SLIP_MAX_BYTES)).toEqual({ ok: true, value: true });
    expect(checkSlipResult(1)).toEqual({ ok: true, value: true });
    expect(checkSlipResult(SLIP_MAX_BYTES + 1)).toEqual(sizeError);
    expect(checkSlipResult(0)).toEqual(sizeError);
  });
});

describe('the file in storage', () => {
  it('keeps a JPEG, PNG or WebP of at most 500 KB', () => {
    expect(checkStoredSlip({ contentType: 'image/jpeg', size: 1000 })).toEqual({ ok: true, value: true });
    expect(checkStoredSlip({ contentType: 'image/png; charset=binary', size: 1000 })).toEqual({
      ok: true,
      value: true,
    });
    expect(checkStoredSlip({ contentType: 'IMAGE/WEBP', size: SLIP_MAX_BYTES })).toEqual({ ok: true, value: true });
  });

  it('refuses anything else, or a bigger file', () => {
    expect(checkStoredSlip({ contentType: 'image/heic', size: 1000 })).toEqual(typeError);
    expect(checkStoredSlip({ contentType: 'text/html', size: 1000 })).toEqual(typeError);
    expect(checkStoredSlip({ contentType: 'image/svg+xml', size: 1000 })).toEqual(typeError);
    expect(checkStoredSlip({ contentType: undefined, size: 1000 })).toEqual(typeError);
    expect(checkStoredSlip({ contentType: null, size: 1000 })).toEqual(typeError);
    expect(checkStoredSlip({ contentType: 'image/jpeg', size: SLIP_MAX_BYTES + 1 })).toEqual(sizeError);
    expect(checkStoredSlip({ contentType: 'image/jpeg', size: 0 })).toEqual(sizeError);
  });
});

describe('who may do what', () => {
  const open = { status: 'live' as const, verifiedBadge: false, slipStatus: 'none' as const };

  it('the family adds a slip while none waits for a check, until the request is verified or closed', () => {
    expect(canAttachSlip(open)).toBe(true);
    expect(canAttachSlip({ ...open, status: 'covered' })).toBe(true);
    expect(canAttachSlip({ ...open, slipStatus: 'pending' })).toBe(false);
    expect(canAttachSlip({ ...open, slipStatus: 'rejected' })).toBe(true);
    expect(canAttachSlip({ ...open, slipStatus: 'approved' })).toBe(false);
    expect(canAttachSlip({ ...open, verifiedBadge: true })).toBe(false);
    expect(canAttachSlip({ ...open, status: 'closed' })).toBe(false);
  });

  it('a volunteer reviews a waiting slip of an open request, never on their own request', () => {
    const waiting = { ...open, slipStatus: 'pending' as const, hasPhoto: true, requesterId: 'family' };
    expect(slipReviewBlocker(waiting, 'volunteer')).toBeNull();
    expect(slipReviewBlocker({ ...waiting, status: 'covered' }, 'volunteer')).toBeNull();
    expect(slipReviewBlocker({ ...waiting, status: 'closed' }, 'volunteer')).toBe('ERR_REQUEST_CLOSED');
    expect(slipReviewBlocker({ ...waiting, slipStatus: 'approved' }, 'volunteer')).toBe('ERR_NOT_FOUND');
    expect(slipReviewBlocker({ ...waiting, slipStatus: 'rejected' }, 'volunteer')).toBe('ERR_NOT_FOUND');
    expect(slipReviewBlocker({ ...waiting, slipStatus: 'none' }, 'volunteer')).toBe('ERR_NOT_FOUND');
    expect(slipReviewBlocker({ ...waiting, hasPhoto: false }, 'volunteer')).toBe('ERR_NOT_FOUND');
    expect(slipReviewBlocker(waiting, 'family')).toBe('ERR_SELF_VERIFICATION');
    const posted = { ...waiting, requesterId: 'volunteer', createdByVolunteerId: 'volunteer' };
    expect(slipReviewBlocker(posted, 'volunteer')).toBe('ERR_SELF_VERIFICATION');
    const takenOver = { ...waiting, createdByVolunteerId: 'volunteer' };
    expect(slipReviewBlocker(takenOver, 'volunteer')).toBe('ERR_SELF_VERIFICATION');
    expect(slipReviewBlocker({ ...waiting, createdByVolunteerId: null }, 'volunteer')).toBeNull();
  });
});

describe('S-26: the photo goes at most so many days after close', () => {
  const now = Date.UTC(2026, 11, 1, 21, 0);
  const HOUR = 60 * 60 * 1000;

  it('deletes now every photo that would pass the limit before the next daily run', () => {
    const cutoff = slipDeleteCutoff(now, 7);
    // Closed 6 days ago: the next run is at 7 days — too late, so it goes now.
    expect(now - 6 * DAY_MS).toBeLessThanOrEqual(cutoff);
    // Closed 5 days ago: the next run (6 days, even an hour late) is still inside the limit.
    expect(now - 5 * DAY_MS).toBeGreaterThan(cutoff);
    // Whatever was left, the next run (up to an hour late) is never past 7 days.
    const nextRun = now + DAY_MS + HOUR;
    expect(nextRun - (cutoff + 1)).toBeLessThanOrEqual(7 * DAY_MS);
  });

  it('0 days: every closed request’s photo, at the next run', () => {
    expect(slipDeleteCutoff(now, 0)).toBeGreaterThan(now);
    expect(slipDeleteCutoff(now, 30)).toBe(now - 29 * DAY_MS + HOUR);
  });
});
