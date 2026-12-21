/**
 * The appeal card (F-1005, SCR-M05, Q-077 #3; ADRs §3 "Share-card images"): a **signed** Cloudinary URL that draws a
 * 1200 × 630 card from one base picture and text layers — no image server, nothing stored per card. Only signed URLs
 * are made, so with Cloudinary's "strict transformations" on nobody else can spend our free credits. The base picture
 * (`public/share-card-base.svg` on the website) and the Bangla font are uploaded once, by the first share, with
 * overwrite off. The lines come from `shareText.cardLines` — public facts only, so **no name and no phone number** is
 * ever drawn (CLAUDE.md rule 2). Not set up, or failing → `null`, and the screen shares the text only.
 *
 * Convex env: CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET (the secret never leaves the server).
 */
import type { cardLines } from './shareText';

export type CloudinaryConfig = { cloudName: string; apiKey: string; apiSecret: string };
export type CardLines = ReturnType<typeof cardLines>;

/** The three env values, or null while any is missing (the share screen then has no picture). */
export function cloudinaryConfig(env: Record<string, string | undefined> = process.env): CloudinaryConfig | null {
  const cloudName = env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = env.CLOUDINARY_API_SECRET?.trim();
  return cloudName && apiKey && apiSecret ? { cloudName, apiKey, apiSecret } : null;
}

export const CARD_BASE_ID = 'udvasito/share-card-base';
export const CARD_FONT_ID = 'udvasito/noto-sans-bengali-bold.ttf';
/** Noto Sans Bengali Bold (SIL Open Font License) — the same file the app bundles, `@expo-google-fonts` 0.4.4. */
export const CARD_FONT_SOURCE =
  'https://cdn.jsdelivr.net/npm/@expo-google-fonts/noto-sans-bengali@0.4.4/700Bold/NotoSansBengali_700Bold.ttf';
/** A technical limit for one call to Cloudinary, not a product rule: the screen waits this long at most per step. */
const CALL_TIMEOUT_MS = 8000;
/** A technical limit, not a product rule: the link preview's one check, well inside the Worker's own 2.5 s wait. */
export const PREVIEW_CHECK_MS = 1500;
/**
 * Technical, not a product rule: right after the first upload Cloudinary can still answer "not found" for a moment,
 * so the card is checked again after these waits (staging, 2026-12-10: the very first share had no picture).
 */
export const AFTER_UPLOAD_WAITS_MS = [0, 1500, 3000];

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const toHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

async function sha1(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text)));
}

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_');
}

/** Decoded as often as it changes (at most 10 times), as Cloudinary's own SDKs do before signing. */
function fullyDecoded(text: string): string {
  let current = text;
  for (let i = 0; i < 10; i++) {
    let next: string;
    try {
      next = decodeURIComponent(current);
    } catch {
      return current;
    }
    if (next === current) return current;
    current = next;
  }
  return current;
}

/** `s--<8 characters>--`: the delivery signature for "transformations/public-id.ext" (Cloudinary signed URLs). */
export async function deliverySignature(toSign: string, apiSecret: string): Promise<string> {
  return `s--${base64Url(await sha1(fullyDecoded(toSign) + apiSecret)).slice(0, 8)}--`;
}

/** Text for a text layer: URL-encoded, with commas and slashes escaped twice (they separate Cloudinary parameters). */
export function layerText(text: string): string {
  return encodeURIComponent(text).replace(/%(2C|2F)/g, '%25$1');
}

const FONT_LAYER = CARD_FONT_ID.replace(/\//g, ':');

type Line = { text: string; size: number; color: string; y: number; height: number; right?: boolean };

/** One line of the card: wrapped to the card's width, shrunk (never grown) to its box, placed from the top. */
function textLayer({ text, size, color, y, height, right }: Line): string {
  const width = right ? 560 : 1040;
  return [
    `l_text:${FONT_LAYER}_${size}:${layerText(text)},co_rgb:${color},w_${width},c_fit`,
    `c_limit,w_${width},h_${height}`,
    `fl_layer_apply,g_${right ? 'north_east' : 'north_west'},x_80,y_${y}`,
  ].join('/');
}

/** The card's transformation: the link on the red band (the logo is in the base picture), then the lines below it. */
export function cardTransformation(lines: CardLines): string {
  const layers: Line[] = [
    { text: lines.link, size: 30, color: 'FFFFFF', y: 56, height: 44, right: true },
    { text: lines.headline, size: 76, color: 'C1121F', y: 180, height: 100 },
    { text: lines.bags, size: 52, color: '111827', y: 292, height: 68 },
    { text: lines.place, size: 44, color: '111827', y: 372, height: 116 },
    { text: lines.area, size: 36, color: '4B5563', y: 494, height: 52 },
    { text: lines.neededBy, size: 36, color: '111827', y: 552, height: 52 },
  ];
  return ['w_1200,h_630,c_fill', ...layers.filter((line) => line.text).map(textLayer)].join('/');
}

/** The signed card URL (PNG: crisp text, and every link preview reads it). */
export async function cardUrl(config: CloudinaryConfig, lines: CardLines): Promise<string> {
  const transformation = cardTransformation(lines);
  const source = `${CARD_BASE_ID}.png`;
  const signature = await deliverySignature(`${transformation}/${source}`, config.apiSecret);
  return `https://res.cloudinary.com/${config.cloudName}/image/upload/${signature}/${transformation}/v1/${source}`;
}

/** The Upload API signature: SHA-1 (hex) of the sorted parameters and the secret (file and api_key are not signed). */
export async function uploadSignature(params: Record<string, string>, apiSecret: string): Promise<string> {
  const signed = Object.keys(params)
    .filter((key) => !['file', 'cloud_name', 'resource_type', 'api_key'].includes(key) && params[key] !== '')
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&');
  return toHex(await sha1(signed + apiSecret));
}

type Fetch = typeof fetch;

async function timed(
  fetcher: Fetch,
  url: string,
  init: RequestInit,
  timeoutMs = CALL_TIMEOUT_MS,
): Promise<Response | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetcher(url, { ...init, signal: controller.signal });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** One signed upload from a URL, overwrite off: an asset that is already there stays as it is. */
async function upload(
  config: CloudinaryConfig,
  fetcher: Fetch,
  resourceType: 'image' | 'raw',
  params: Record<string, string>,
  now: number,
): Promise<boolean> {
  const all = { ...params, overwrite: 'false', timestamp: String(Math.floor(now / 1000)) };
  const body = new FormData();
  for (const [key, value] of Object.entries(all)) body.append(key, value);
  body.append('api_key', config.apiKey);
  body.append('signature', await uploadSignature(all, config.apiSecret));
  const response = await timed(fetcher, `https://api.cloudinary.com/v1_1/${config.cloudName}/${resourceType}/upload`, {
    method: 'POST',
    body,
  });
  if (response?.ok) return true;
  // Only the HTTP status: the answer's text is never logged.
  console.warn(`[share card] ${resourceType} upload failed: ${response ? `HTTP ${response.status}` : 'no answer'}`);
  return false;
}

/** Uploads the base picture (from the website) and the font, once — both with overwrite off. */
export async function uploadCardAssets(
  config: CloudinaryConfig,
  siteUrl: string,
  fetcher: Fetch,
  now: number,
): Promise<boolean> {
  const base = upload(
    config,
    fetcher,
    'image',
    { file: `${new URL(siteUrl).origin}/share-card-base.svg`, public_id: CARD_BASE_ID },
    now,
  );
  const font = upload(
    config,
    fetcher,
    'raw',
    { file: CARD_FONT_SOURCE, public_id: CARD_FONT_ID, type: 'authenticated' },
    now,
  );
  const [baseOk, fontOk] = await Promise.all([base, font]);
  return baseOk && fontOk;
}

/**
 * The card for these lines, checked to exist: Cloudinary draws it on the first request. If it can't (the base picture
 * or the font is not there yet), both are uploaded and the card is checked again after each of `AFTER_UPLOAD_WAITS_MS`.
 * Any failure → null.
 */
export async function ensureCard(
  config: CloudinaryConfig,
  lines: CardLines,
  siteUrl: string,
  fetcher: Fetch,
  now: number,
  wait: (ms: number) => Promise<void> = pause,
): Promise<string | null> {
  const url = await cardUrl(config, lines);
  const check = () => timed(fetcher, url, { method: 'HEAD' });
  if ((await check())?.ok) return url;
  if (!(await uploadCardAssets(config, siteUrl, fetcher, now))) return null;
  let last: Response | null = null;
  for (const ms of AFTER_UPLOAD_WAITS_MS) {
    if (ms > 0) await wait(ms);
    last = await check();
    if (last?.ok) return url;
  }
  console.warn(`[share card] not drawn after the upload: ${last ? `HTTP ${last.status}` : 'no answer'}`);
  return null;
}

/**
 * The card for these lines only if Cloudinary can show it now (one HEAD, `timeoutMs` at most; it draws a new card on
 * that request when the base picture and the font are there) — for the link preview, which must answer fast and never
 * uploads. Otherwise null: a preview without a picture beats a broken one that apps remember.
 */
export async function drawnCard(
  config: CloudinaryConfig,
  lines: CardLines,
  fetcher: Fetch,
  timeoutMs: number,
): Promise<string | null> {
  const url = await cardUrl(config, lines);
  return (await timed(fetcher, url, { method: 'HEAD' }, timeoutMs))?.ok ? url : null;
}
