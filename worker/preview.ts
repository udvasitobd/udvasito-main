/**
 * Link previews for shared requests (F-1002, Q-077 #6; specs §6.9 `GET /r/:slug`). WhatsApp, Facebook and other link
 * previews read a page's Open Graph tags without running the app, so for `/r/<slug>` the Worker asks this
 * environment's Convex site for the request's public preview (`GET /public/request/<slug>`: group, component, hospital
 * or thana, bags, area, needed-by and the signed appeal card — never a name or a number) and writes it into the app
 * page. The page stays the app route itself (no redirect). Any failure — `features.sharedLinks` off; an unknown,
 * practice or hidden request; Convex slow or down — serves the page unchanged.
 */
export type Preview = { title: string; description: string; imageUrl: string | null; lang: 'en' | 'bn' };

const SLUG_PATH = /^\/r\/([a-z0-9]{1,32})\/?$/;
/** A technical limit, not a product rule: a slow preview must not hold up the page. */
const PREVIEW_TIMEOUT_MS = 2500;
const CARD_PREFIX = 'https://res.cloudinary.com/';
const MAX_TEXT = 300;

/** The Convex preview URL for a `/r/<slug>` page, or null for any other page. Pure — unit-tested. */
export function previewTarget(requestUrl: string, convexSiteUrl: string | undefined): URL | null {
  if (!convexSiteUrl) return null;
  let base: URL;
  try {
    base = new URL(convexSiteUrl);
  } catch {
    return null;
  }
  if (base.protocol !== 'https:') return null;
  const url = new URL(requestUrl);
  const slug = SLUG_PATH.exec(url.pathname)?.[1];
  if (!slug) return null;
  const target = new URL(`/public/request/${slug}`, base.origin);
  const lang = url.searchParams.get('lang');
  if (lang === 'en' || lang === 'bn') target.searchParams.set('lang', lang);
  return target;
}

const text = (value: unknown) =>
  typeof value === 'string' && value.trim() !== '' && value.length <= MAX_TEXT ? value.trim() : null;

/** The preview from Convex's answer, or null if it is not one (only our own Cloudinary cards are used as images). */
export function readPreview(body: unknown): Preview | null {
  if (!body || typeof body !== 'object') return null;
  const { title, description, imageUrl, lang } = body as Record<string, unknown>;
  const safeTitle = text(title);
  const safeDescription = text(description);
  if (!safeTitle || !safeDescription || (lang !== 'en' && lang !== 'bn')) return null;
  const card = typeof imageUrl === 'string' && imageUrl.startsWith(CARD_PREFIX) ? imageUrl : null;
  return { title: safeTitle, description: safeDescription, imageUrl: card, lang };
}

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/** The page's own tags that the preview replaces. */
const REPLACED = [
  /<title>[\s\S]*?<\/title>\s*/i,
  /<meta\s+name="description"[^>]*>\s*/i,
  /<meta\s+property="og:(title|description|url)"[^>]*>\s*/gi,
];
const REPLACED_IMAGE = [/<meta\s+property="og:image(:[a-z]+)?"[^>]*>\s*/gi, /<meta\s+name="twitter:card"[^>]*>\s*/i];

/**
 * The app page with the request's title, description, address and — when there is one — its card written into the
 * head, every value HTML-escaped. Without a card the site's own picture stays. No `</head>` → unchanged.
 */
export function injectPreview(html: string, preview: Preview, pageUrl: string): string {
  if (!/<\/head>/i.test(html)) return html;
  const { origin, pathname } = new URL(pageUrl);
  const tags = [
    `<title>${escapeHtml(preview.title)}</title>`,
    `<meta name="description" content="${escapeHtml(preview.description)}" />`,
    `<meta property="og:title" content="${escapeHtml(preview.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(preview.description)}" />`,
    `<meta property="og:url" content="${escapeHtml(origin + pathname)}" />`,
  ];
  if (preview.imageUrl) {
    tags.push(
      `<meta property="og:image" content="${escapeHtml(preview.imageUrl)}" />`,
      '<meta property="og:image:width" content="1200" />',
      '<meta property="og:image:height" content="630" />',
      '<meta name="twitter:card" content="summary_large_image" />',
    );
  }
  let page = html;
  for (const pattern of preview.imageUrl ? [...REPLACED, ...REPLACED_IMAGE] : REPLACED)
    page = page.replace(pattern, '');
  page = page.replace(/<html([^>]*)\slang="[^"]*"/i, `<html$1 lang="${preview.lang}"`);
  return page.replace(/<\/head>/i, `${tags.join('\n    ')}\n  </head>`);
}

/**
 * The app page for `requestUrl`, with the shared request's preview written in when the page is `/r/<slug>` and
 * Convex answers in time. Anything else returns `shell` untouched (its body is read only once a preview is in hand).
 */
export async function withPreview(
  shell: Response,
  requestUrl: string,
  convexSiteUrl: string | undefined,
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  const target = previewTarget(requestUrl, convexSiteUrl);
  if (!target || !shell.ok || !shell.headers.get('content-type')?.includes('text/html')) return shell;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PREVIEW_TIMEOUT_MS);
  let preview: Preview | null = null;
  try {
    const answer = await fetcher(target, { headers: { accept: 'application/json' }, signal: controller.signal });
    if (answer.ok) preview = readPreview(await answer.json());
  } catch {
    preview = null;
  } finally {
    clearTimeout(timer);
  }
  if (!preview) return shell;
  const headers = new Headers(shell.headers);
  headers.delete('content-length');
  headers.delete('etag');
  return new Response(injectPreview(await shell.text(), preview, requestUrl), { status: shell.status, headers });
}
