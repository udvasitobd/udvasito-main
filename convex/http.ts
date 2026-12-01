/**
 * HTTP endpoints on the Convex site URL — specs §6.5. P0: Better Auth routes, `/health`, `/public/helpline`;
 * P1: `/telegram/webhook`; P5: `/public/stats`; P7: `/public/request/<slug>`, `/slip/<requestId>`. The WhatsApp webhook
 * arrives with its phase.
 */
import { httpRouter } from 'convex/server';

import { internal } from './_generated/api';
import { httpAction } from './_generated/server';
import { cloudinaryConfig, drawnCard, PREVIEW_CHECK_MS } from './_lib/cloudinary';
import { readAppError } from './_lib/errors';
import { networkKey } from './_lib/network';
import { rateLimiter, retryAfterMinutes } from './_lib/rateLimits';
import { siteUrl } from './_lib/sharedLinks';
import { cardLines, previewText, shareLink } from './_lib/shareText';
import { parseUpdate, sameSecret, sendReply } from './_lib/telegram';
import { authComponent, createAuth } from './auth';

const http = httpRouter();

authComponent.registerRoutes(http, createAuth, { cors: true });

/** The web app's origin (SITE_URL); browsers may read these public endpoints only from there. */
function allowedOrigin(): string {
  try {
    return new URL(process.env.SITE_URL ?? 'https://udvasito.com').origin;
  } catch {
    return 'https://udvasito.com';
  }
}

function json(body: unknown, status: number, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
  });
}

http.route({
  path: '/health',
  method: 'GET',
  handler: httpAction(async () => json({ ok: true, time: Date.now() }, 200, { 'Cache-Control': 'no-store' })),
});

http.route({
  path: '/public/helpline',
  method: 'GET',
  handler: httpAction(async (ctx, request) => {
    const headers = {
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': allowedOrigin(),
      Vary: 'Origin',
    };
    const limit = await rateLimiter.limit(ctx, 'publicHelpline', { key: await networkKey(request.headers, 'helpline') });
    if (!limit.ok) return json({ retryAfterMin: retryAfterMinutes(limit.retryAfter) }, 429, headers);
    const phone = await ctx.runQuery(internal.supportInternal.helplinePhone, {});
    return json({ phone }, 200, headers);
  }),
});

/**
 * Live public numbers for the landing page (specs §6.5): donors by group, live donors, requests helped, donations
 * confirmed — from the stats snapshot, practice area excluded. Before the first stats run: 503, nothing cached.
 */
http.route({
  path: '/public/stats',
  method: 'GET',
  handler: httpAction(async (ctx) => {
    const cors = { 'Access-Control-Allow-Origin': allowedOrigin(), Vary: 'Origin' };
    const stats = await ctx.runQuery(internal.stats.publicSnapshot, {});
    if (!stats) return json({ error: 'ERR_NOT_FOUND' }, 503, { ...cors, 'Cache-Control': 'no-store' });
    return json(stats, 200, { ...cors, 'Cache-Control': 'public, max-age=300' });
  }),
});

/**
 * The link preview of a shared request (`/r/<slug>`, Q-077 #6): Facebook and WhatsApp run no JavaScript, so the
 * Cloudflare Worker writes this into the page's `og:` and `twitter:` tags. Public facts only — never a name or a number.
 * `?lang=en|bn`, else the language the request was posted in. 404 while `features.sharedLinks` is off, or for a
 * practice, hidden or unknown request. The card only while the request asks for help, and only once Cloudinary shows
 * it (one quick check, no upload): apps keep the first preview they get, so never a broken picture.
 */
http.route({
  pathPrefix: '/public/request/',
  method: 'GET',
  handler: httpAction(async (ctx, request) => {
    const url = new URL(request.url);
    const slug = url.pathname.slice('/public/request/'.length);
    const notFound = () => json({ error: 'ERR_NOT_FOUND' }, 404, { 'Cache-Control': 'no-store' });
    if (!/^[a-z0-9]{1,32}$/.test(slug)) return notFound();
    const facts = await ctx.runQuery(internal.requests.linkPreview, { slug });
    if (!facts) return notFound();
    const asked = url.searchParams.get('lang');
    const lang = asked === 'en' || asked === 'bn' ? asked : facts.lang;
    const config = cloudinaryConfig();
    const imageUrl =
      config && facts.status === 'live'
        ? await drawnCard(config, cardLines(facts, shareLink(siteUrl(), facts.slug), lang), fetch, PREVIEW_CHECK_MS)
        : null;
    return json({ ...previewText(facts, lang), imageUrl, lang }, 200, { 'Cache-Control': 'public, max-age=300' });
  }),
});

/**
 * A hospital slip photo (specs §6.5, Q-081) — never a public link. The app sends the signed-in person's token
 * (`Authorization: Bearer`); `slips.openForView` decides who may see it (the family; a volunteer whose board covers the
 * request; an admin) and audits every view but the family's. 401 without a valid sign-in, 403 for a frozen, blocked
 * or suspended account, 404 for anything else — a request without a slip, someone else's, or while `features.slips` is off. Never cached.
 */
http.route({
  pathPrefix: '/slip/',
  method: 'OPTIONS',
  handler: httpAction(async () => {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': allowedOrigin(),
        'Access-Control-Allow-Methods': 'GET',
        'Access-Control-Allow-Headers': 'Authorization',
        'Access-Control-Max-Age': '600',
        Vary: 'Origin',
      },
    });
  }),
});

http.route({
  pathPrefix: '/slip/',
  method: 'GET',
  handler: httpAction(async (ctx, request) => {
    const headers = { 'Access-Control-Allow-Origin': allowedOrigin(), Vary: 'Origin', 'Cache-Control': 'no-store' };
    const requestId = new URL(request.url).pathname.slice('/slip/'.length);
    let fileId;
    try {
      ({ fileId } = await ctx.runMutation(internal.slips.openForView, { requestId }));
    } catch (error) {
      const code = readAppError(error)?.code;
      if (!code) throw error;
      const status =
        code === 'ERR_UNAUTHENTICATED' || code === 'ERR_CONSENT_REQUIRED'
          ? 401
          : code === 'ERR_FROZEN' || code === 'ERR_UNDERAGE' || code === 'ERR_FORBIDDEN'
            ? 403
            : 404;
      return json({ error: code }, status, headers);
    }
    const photo = await ctx.storage.get(fileId);
    if (!photo) return json({ error: 'ERR_NOT_FOUND' }, 404, headers);
    return new Response(photo, {
      status: 200,
      headers: {
        ...headers,
        'Content-Type': photo.type || 'image/jpeg',
        'Content-Disposition': 'inline',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }),
});

/**
 * Telegram bot updates (ADR-004). Only Telegram knows the secret (`setWebhook` secret_token); anything else gets 401.
 * Always 200 after processing, so Telegram never re-sends an update we already handled.
 */
http.route({
  path: '/telegram/webhook',
  method: 'POST',
  handler: httpAction(async (ctx, request) => {
    const given = request.headers.get('X-Telegram-Bot-Api-Secret-Token');
    if (!sameSecret(given, process.env.TELEGRAM_WEBHOOK_SECRET)) return json({}, 401);
    let update: unknown;
    try {
      update = await request.json();
    } catch {
      return json({}, 200);
    }
    const message = parseUpdate(update);
    if (message) {
      const reply = await ctx.runMutation(internal.telegram.handleMessage, message);
      if (reply) await sendReply(reply);
    }
    return json({}, 200);
  }),
});

export default http;
