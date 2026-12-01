/**
 * Hospital slip photos (F-209, US-R13, US-V05, VAL-12, S-26, Q-081) — pure TypeScript, no Convex imports.
 *
 * - **VAL-12:** the app takes a JPEG, PNG, WebP or HEIC photo of at most 10 MB, shrinks it to 1600 px on its longest
 *   side as a JPEG of quality 0.7 and sends it only when that is at most 500 KB. The server checks the stored file
 *   again (`checkStoredSlip`): an image the browser can show, at most 500 KB.
 * - **Who may do what:** the family adds a slip while the request is open, not verified yet and no slip waits for a
 *   check (`canAttachSlip`); a volunteer reviews a pending slip of an open request, never one on their own request
 *   (`slipReviewBlocker`).
 * - **S-26:** the photo is deleted at most `slipDeleteMaxDaysAfterClose` days after the request closed. The daily
 *   job deletes every photo that would pass that limit before its next run (`slipDeleteCutoff`).
 */
import { DAY_MS } from './time';
import type { Checked } from './validation';

/** VAL-12: the photo a person picks. */
export const SLIP_ORIGINAL_MAX_BYTES = 10 * 1024 * 1024;
/** VAL-12: the app shrinks it to this many pixels on its longest side… */
export const SLIP_MAX_SIDE_PX = 1600;
/** …as a JPEG of this quality… */
export const SLIP_JPEG_QUALITY = 0.7;
/** …and sends it only when the result is at most this big (the server checks it again). */
export const SLIP_MAX_BYTES = 500 * 1024;

/** VAL-12: JPEG, PNG, WebP or HEIC (an iPhone or a newer Android camera may save HEIF). */
export const SLIP_PICK_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'] as const;
/** What the server keeps: images every browser shows. The app always sends a JPEG. */
export const SLIP_STORED_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

const EXTENSION_TYPES: Record<string, (typeof SLIP_PICK_TYPES)[number]> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
};

const ok = <T>(value: T): Checked<T> => ({ ok: true, value });
const fail = (messageKey: string): Checked<never> => ({ ok: false, error: { field: 'slip', messageKey } });

/** The picked photo's type: its MIME type, or else its file name's extension (some pickers leave the type out). */
export function slipPickType(input: { mimeType?: string | null; fileName?: string | null }) {
  const mime = input.mimeType?.trim().toLowerCase();
  if (mime) return (SLIP_PICK_TYPES as readonly string[]).includes(mime) ? mime : null;
  const extension = input.fileName?.split('.').pop()?.trim().toLowerCase();
  return extension ? (EXTENSION_TYPES[extension] ?? null) : null;
}

/** VAL-12 on the photo a person picked (before it is shrunk). An unknown size passes: the result is checked anyway. */
export function checkSlipPick(input: {
  mimeType?: string | null;
  fileName?: string | null;
  size?: number | null;
}): Checked<true> {
  if (slipPickType(input) === null) return fail('validation.VAL-12.type');
  if (input.size != null && input.size > SLIP_ORIGINAL_MAX_BYTES) return fail('validation.VAL-12.size');
  return ok(true);
}

/** VAL-12 on the shrunk JPEG, before it is sent. */
export function checkSlipResult(size: number): Checked<true> {
  return size > 0 && size <= SLIP_MAX_BYTES ? ok(true) : fail('validation.VAL-12.size');
}

/** VAL-12 on the file in storage (`requests.attachSlip`): a browser-shown image, at most 500 KB. */
export function checkStoredSlip(file: { contentType?: string | null; size: number }): Checked<true> {
  const type = file.contentType?.split(';')[0]?.trim().toLowerCase() ?? '';
  if (!(SLIP_STORED_TYPES as readonly string[]).includes(type)) return fail('validation.VAL-12.type');
  return checkSlipResult(file.size);
}

/**
 * The size to shrink a photo to (VAL-12): its longest side at most 1600 px, the shape kept. Null when it is small
 * enough already (it is still saved again as a JPEG of quality 0.7).
 */
export function slipResize(width: number, height: number): { width: number; height: number } | null {
  const longest = Math.max(width, height);
  if (!(longest > SLIP_MAX_SIDE_PX)) return null;
  const scale = SLIP_MAX_SIDE_PX / longest;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export type SlipStatus = 'none' | 'pending' | 'approved' | 'rejected';

type SlipRequest = { status: 'live' | 'covered' | 'closed'; verifiedBadge: boolean; slipStatus: SlipStatus };

/**
 * The family may add a slip — or a new one after "can't verify" — while the request is open and not verified. Not
 * while one waits for a check: the photo a volunteer looks at never changes under them.
 */
export function canAttachSlip(request: SlipRequest): boolean {
  return (
    request.status !== 'closed' &&
    !request.verifiedBadge &&
    (request.slipStatus === 'none' || request.slipStatus === 'rejected')
  );
}

/**
 * Why a volunteer may not review this slip, or null when they may: it must be waiting, with its photo, on an open
 * request, and not on a request they made or posted (`ERR_SELF_VERIFICATION`).
 */
export function slipReviewBlocker(
  request: SlipRequest & { hasPhoto: boolean; requesterId: string; createdByVolunteerId?: string | null },
  reviewerId: string,
): 'ERR_REQUEST_CLOSED' | 'ERR_NOT_FOUND' | 'ERR_SELF_VERIFICATION' | null {
  if (request.status === 'closed') return 'ERR_REQUEST_CLOSED';
  if (request.slipStatus !== 'pending' || !request.hasPhoto) return 'ERR_NOT_FOUND';
  if (request.requesterId === reviewerId || request.createdByVolunteerId === reviewerId) return 'ERR_SELF_VERIFICATION';
  return null;
}

/** The daily job may start a little late: an hour more than a day until its next run. */
const NEXT_RUN_MS = DAY_MS + 60 * 60 * 1000;

/**
 * S-26: the daily job deletes the photo of every request closed at or before this time. A photo deleted a little
 * early is fine; one kept past the limit is not — so it counts the time until the next run. 0 days: every closed one.
 */
export function slipDeleteCutoff(now: number, maxDaysAfterClose: number): number {
  return now - maxDaysAfterClose * DAY_MS + NEXT_RUN_MS;
}
