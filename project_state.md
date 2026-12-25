# project_state.md — agent memory (for Claude Code only)

> Read this FIRST in every new context window, after CLAUDE.md. Keep it short and current.
> Update it at the end of every slice. The human guide is `for_me.md`.

Last updated: 2026-12-12 (PR #42 map + PR #43 icons/motion merged; EAS build 9a3b5d35; release 7 update 6a33eaef). Before that: 2026-12-12 (map drawn, Q-102). Before that: 2026-12-12 (P7 #6 assistant). Before that: 2026-12-11 (content drafts, judging material, keyboard use). Before that: 2026-12-10 (Chrome QA + PR #36). Before that: 2026-12-03 — P7 #1–#4, #7, #8, all of #9 and #10 settingsEdit + directoryUi + faqUi + weeklySummary + installPrompts merged into staging (PR #19–#34); dataImportExport ⏳ Q-091 and emailAlerts ⏳ Q-093 (developer); release 6 notes (PR #35) + EAS update a2f4db5d done; next: QA of the P7 switches (for_me 👉 21–35), #5/#6 when DEP-03 content arrives, Q-091/Q-093 answers; #11 pinMap only after asking.

## NOW (2026-12-25) — udvasito.com LIVE; for_me.md rewritten (steps 1–33)
- Developer: "do all the work that is remaining … then polish for_me.md … one step then another"; signed Chrome in to
  the team Cloudflare account (f42c…, tab title "Udvasitobd@gmail.com's Account").
- Cloudflare (Chrome, team account): created Worker **`udvasito-web`** via Create application → Continue with GitHub →
  udvasitobd/udvasito-main; build `npm run build:web`, deploy `npx wrangler@4.161.0 deploy --env=""`, preview builds
  OFF, API token = the existing "udvasito-web-staging build token" (did NOT create a new token), production branch =
  repo default `main`. Build vars: EXPO_PUBLIC_APP_ENV=production, EXPO_PUBLIC_CONVEX_URL/SITE_URL=striped-starling-176
  (.eu-west-1), NODE_VERSION=24, WRANGLER_SEND_METRICS=false. ⚠ The form's fields drop the FIRST keystroke of each new
  variable row: verify every field after typing. First build **fa7c4862** (manual, main d07b15f) green, ~2.5 min.
- Verified from the PC: https://udvasito.com 200 with HSTS/CSP/XFO/nosniff/referrer/permissions headers; /privacy,
  /terms, /map/maplibre-gl-worker-6.22.0.mjs 200; /api/auth/ok `{"ok":true}`; www → 301 udvasito.com; the index bundle
  names striped-starling-176 twice and outstanding-grasshopper-711 never. Chrome: landing renders, no console errors;
  /download shows only iPhone + computer (apkUrl empty → no Android button, correct).
- for_me.md rewritten: Toolbox T1–T7 (test vs real dashboard, run a function, feature switch, `!` command, sign-in,
  photo, phones) + Parts 1–5. New numbers: 1 = old 47, 2 = NEW publish Google sign-in (Branding links, no logo,
  Audience → Publish app), 3 = old 48, 4 = reminders prep (old 27 B0/B1, before 28 Dec), 5 = 39, 6 = 37, 7 = 4,
  8 = 3, 9 = 36, 10 = 38, 11 = doctor message, 12 = 40, 13 = 8, 14 = 10, 15 = 13 (exact offline + test-alert steps),
  16 = 17, 17 = 49 (real app on the iQOO, after the phone tests), 18 = 19, 19 = 20, 20 = 21, 21 = 23, 22 = 24,
  23 = 25, 24 = 28, 25 = 34, 26 = 41, 27 = 43, 28 = 27 full check (28–30 Dec), 29 = 26 (after 28), 30 = 16,
  31 = Jobs 5–8 (+ campaignStats on prod later), 32 = 18, 33 = 42; L1 = 11, L2 = check.log. Old 46 removed (done).
- Still waiting on the developer's explicit yes: download the release APK (175 MB) + publish GitHub Release v0.1.0
  (public). After it: give for_me 17 the two setSetting texts (apkUrl, apkSha256) for the REAL dashboard.
- After for_me 3 (real bot): Claude sets the webhook secret (piped), registers the webhook, `seed-settings -- --prod
  --telegram-bot <username>` with the prod prefix `CONVEX_DEPLOYMENT=dev:silent-elk-966`.
- Google Cloud console (Chrome, 25 Dec, read-only): /auth/branding redirects to /enable-mfa "Google Cloud access
  blocked" → "Turn on 2-step verification" (developer's step, for_me 2 A). Never click "Start free" (trial, card).
- Production features: only mapView (after for_me 1). campaignStats etc. stay off on prod until their staging check.

## EARLIER (2026-12-22) — GO-LIVE in progress (Q-104, developer approved 2026-12-21: "Yes, all of it")
- Developer: for_me 44 + 45 done (new test APK on phones, map + trip OK); the law teacher read the legal texts, **no
  changes** → DEP-02a ✅, version stays `2026-11-28-pilot`. Other feature checks (19–28, 34, 41, 43) still open.
- Production Convex `striped-starling-176` (udvasito-prod) **deployed** from staging 62f5325 from this PC:
  `CONVEX_DEPLOYMENT=dev:silent-elk-966 npx convex deploy -y` (that env var points the CLI at udvasito-prod; the same
  prefix + `--prod` reaches its production for `env set/list` and the three loaders). VAPID keys generated and piped
  into production (never printed). Loaded: settings 75 (+ pilotDistrictIds), places 582, hospitals 114. Production env
  names: BETTER_AUTH_SECRET, CLOUDINARY_*, GOOGLE_CLIENT_ID/SECRET, SITE_URL, VAPID_*; no TELEGRAM_*, no GEMINI_API_KEY
  (assistant/AI stay off), never PASSWORD_SIGNIN.
- Q-104 (b): no CONVEX_DEPLOY_KEY in Cloudflare; Convex is deployed from the PC before each merge to `main`; the
  production Worker only runs `npm run build:web`. `main` = release: PR #46 (staging → main, eaefe82) and #56 (d07b15f).
- Cloudflare: production Worker `udvasito-web` **not created yet** → for_me 46 (Import a repository, branch main,
  build vars APP_ENV=production, CONVEX_URL/SITE_URL = striped-starling-176, NODE_VERSION=24, WRANGLER_SEND_METRICS=false).
  This PC's `wrangler` login is a DIFFERENT Cloudflare account (81b3…), and Chrome's Cloudflare session didn't open the
  team account (f42c…): don't deploy with local wrangler. udvasito.com doesn't resolve yet; www.udvasito.com is proxied.
- EAS: release build **d20bc356-90b2-49e4-b071-442f69b93a7a** (production profile, channel production, versionCode 2,
  from main d07b15f; 2nd build of December, 13 left). PR #47 added SENTRY_DISABLE_AUTO_UPLOAD to the production profile.
  Same package `org.udvasito.app` as the test app → installing it replaces the test app. Next: GitHub Release v0.1.0
  (ASK the developer first — public), then apkUrl/apkSha256/latestAppVersion/minimumAppVersion via for_me (admin/ops).
- Waiting on the developer: for_me 46 (Worker), 47 (sign in + bootstrapSuperAdmin + helpline + mapView on), 48 (real
  Telegram bot → then Claude sets the webhook secret + webhook + `seed-settings -- --telegram-bot`).
- CI: "Dependency audit" red on every branch since GHSA-rwwr-mcmf-whxp (plist via Expo's iPhone tooling) → Q-105 (a)
  wait for Expo. Practice smoke on main red until the four E2E_PRACTICE_* secrets exist (for_me 17).
  Dependabot opened PRs #48–#55 once main got `.github/dependabot.yml`: leave them unmerged (native changes = new build).

## EARLIER (2026-12-12) — map merged (PR #42, 871b114); EAS build 9a3b5d35; polish PR #43 (Q-103)
- PR #42 merged into staging after review. The ONE approved EAS Android build started from 871b114 (preview profile,
  channel preview, build id 9a3b5d35-33c3-4fb1-b8f8-850cdd23adfe). New fingerprint (package.json scripts now skipped):
  older installed test apps get no more updates until the new APK is installed. No further build is approved.
- Polish PR #43 (`p7/polish`): own icons `src/components/ownIcons.tsx` (tab bar, Home, landing), TabBar pill + hop
  (Animated spring), tabs `animation: 'shift'`, Button `active:scale-[0.97]`, Screen `useRise` (web only), `useReduceMotion`
  shared store (web reads matchMedia at once). CURRENT_RELEASE_ID 7 + whats-new 7. Deliver to phones with EAS Update after
  the merge (JS only, same runtime as build 9a3b5d35).
- PR #43 merged (8a471b4). Release 7 published: EAS update group 6a33eaef-1363-43c8-8d6b-b0b895412b60, runtime
  17d62bdbe4efdfd8d947b15ac120466c4565495c. for_me 👉 44 (install the new APK on the 3 phones) and 👉 45 (map + trip
  check, switches mapView + liveTrip on then off). Step 35 removed (the new APK already holds release 6).

## EARLIER (2026-12-12) — the map drawn + Android background trip (branch p7/map-canvas, Q-102)
- The developer said yes to the three packages (`maplibre-gl` 6.22, `@maplibre/maplibre-react-native` 11.5,
  `expo-task-manager` 57) and to **one** EAS Android build once the map works; dropped the 600 KB web limit; wants the app
  and site interactive, smooth, with custom icons ("we will modify it later": don't ask about design details).
- Packages were put into node_modules by hand (33 packages, checksums checked). The committed lock is the clean one made
  from HEAD's lock (`git update-index --cacheinfo`); the working-tree lock still carries the developer's own old install.
- Map: `MapPanel` loads `MapCanvas` (`.web.tsx` maplibre-gl, `.tsx` Android) with its own `import()`; `Screen` prop
  `pinned`; own style `mapStyle.ts` (web: Bangla names, no glyphs; Android: English names + OpenFreeMap glyphs); worker
  copy `public/map/maplibre-gl-worker-<version>.mjs` (a test keeps it the library's own: update it with the package).
- Android trip: `tripWatch.native.ts` (foreground service) + `tripTask.native.ts` (task defined in `index.ts`, package.json
  `main`). New permissions FOREGROUND_SERVICE(+_LOCATION). Needs the native build before phones can use it.
- Then: polish PR #43, the EAS build, phone checks in for_me (all now under NOW).

## EARLIER (2026-12-12) — P7 #6 assistant merged (PR #40, a922e1a), staging Convex deployed
- Assistant (Q-101): rules in `convex/rules/assistant.ts` (shared with the phone), server `convex/assistant.ts` +
  `convex/ai/assistant.ts` (AI returns an entry number only), screen `src/features/assistant/`. `ai.features.assistant`
  defaults to **false** until the new privacy notice (docs/privacy-changes.md) is in force. FAQ loader = the button on SCR-A12
  (`admin.faq.addPrepared`, reads `src/content/generated/faq.json`, built by `npm run content:build`).
- Staging's stored `ai.features` still has `assistant: true` (older row): for_me 👉 43 A switches it off before any question.
- Web first load is now **599 KB of 600 KB**.

## EARLIER (2026-12-11) — P7 #5 + drafts merged (PR #39, b9e741e), staging Convex deployed
- Copy parts: `*.info.json` holds `learn.` and `assistant.` (except `assistant.title`, in the main file).
- Private pages: poster + practice cards `93681a28-3a47-4a28-b6f0-4e713e5e7bc8`, slides `87938d57-8fba-433c-9945-1782acd0ba1d`
  (both made from a type: files under `project/`, publish with publish_files, base_version = the live one).
- When the doctor answers: corrections → `data/faq.csv` + `src/content/*`, then `reviewedBy` / `effective` in all four files,
  `npm run content:build`.
- The 40 real messages of DEP-09 come from the developer, never invent them.

## EARLIER (2026-12-11) — hospitals + About merged (PR #37, 5a47f2d); map first part merged (PR #38, 57f0ee1)
- The developer does every job (recruitment, content, operations, presentation). Claude drafts them. Wording in every
  file stays neutral; nothing about why. Private page "Jobs with people" = Claude Doc PJT9GL12qaHMyQ63Tw2L6v, To-do tab
  body 8e30bb71-e1ec (rev 16), Bangla tab 054015cc-eff6 (rev 4); for_me.md has the order table and the app steps.
- `data/hospitals.csv` 114 rows (44 Chattogram); waiting rows with a reason in `data/hospitals-to-check.csv`. The test
  server gets them when the developer runs for_me 👉 39 (Claude may not run `--prod` mutations).
- Map (Q-096 b): two new switches `mapView` (areas, counts, names after yes) and `liveTrip` (trip sharing, Android
  foreground service, deleted after). `pinMap` is a different, older idea (drop a pin in the place picker).
  Merged: server, both screens (`src/features/map/`, opened only through `screens.ts` so the map code never
  enters the start-up bundle), web trip. Missing: `MapCanvas` (native + web), the Android trip task (`tripWatch.android`
  + a task defined at app start), then the consent version with `docs/privacy-changes.md`.
- Web first load is 598 KB of 600 KB (2026-12-11): new start-up code must replace something or load on demand.
- Q-097 law name/leak duties → law teacher. Q-098 other cities later.

## EARLIER (2026-12-10) — Chrome QA pass done; PR #36 merged (0f463f0); staging Convex + website deployed
- All `settings.features.*` are **false** on staging (reason "QA finished"). The QA Test Hospital is hidden. Test
  request mh7fp3b9… is closed; drive TEST-DEC is ended. The team account is **signed out** in Chrome. Signing in goes
  through accounts.google.com, so the developer does it.
- PR #36 fixed: public/index.html comment (Expo replaces only the FIRST %WEB_TITLE%/%LANG_ISO_CODE% — never write them
  in the comment, and no tags in it either, because worker/preview.ts strips the first `<title>…</title>`).
  Gate: `gateScreens(group, navigators)`; GatedStack skips `(tabs)`, and the Tabs use `screenLayout={gateScreens('(app)')}`.
  The tabs layout reads me/inbox via useQueries and has no tab bar until `me.profile`. Cause: unmounting a nested
  navigator clears its state; expo-router then picks the first screen alphabetically (`admin`). The signed-in check
  is the developer's (for_me 👉 36).
- Gemini on staging answers **HTTP 403** (log `[ai] Gemini call failed: HTTP 403`, seen 2026-12-10 via ai/weekly:run).
  The developer makes a new key (for_me 👉 37); after "new Gemini key in", re-run ai/weekly:run with weeklySummary
  switched on briefly, then off.
- Q-095 (new requests.emptyActive copy) waits for the developer. The team account is not an approved volunteer yet
  (for_me 👉 38).
- Local e2e: build with .env.local (dev); if a build ran without it, use `npx expo export --platform web --clear`
  (the Metro cache keeps the missing EXPO_PUBLIC_*). 12 passed / 1 skipped on 2026-12-10.

## NOW (2026-12-01) — P7 building (one branch per feature from staging; Chrome still paused)
- Developer: build every phase, code-review, merge (pre-approved). STILL ASK: prod deploy, EAS native build, new
  dependency, prod schema change, rule/copy/visibility changes, consentVersion bump, Q-075 option 1.
- Order (build-prompts §8): 1 duplicateWarning ✅ → 2 sharedLinks → 3 campaignStats → 4 impactNumbers →
  5 learnPages (DEP-03) → 6 assistant (data/faq.csv) → 7 volunteerPost → 8 slips → 9 repeatRequest/donorHistory/
  reminders/editProfile/alertLimits → 10 settingsEdit/directoryUi/faqUi/dataImportExport/weeklySummary/emailAlerts
  (ADR-015 only)/installPrompts → 11 pinMap only if all done (native build → ASK).
- Every feature ships OFF (`settings.features.*`). QA switch: `internal.admin.ops.setFeature({feature, enabled,
  reason})` merges one switch, audited `setting_changed` meta {feature, enabled}; dashboard Functions → Run.
- #1 done: 4cc821f (server: checkDuplicate, publicView, requests.merge, _lib/duplicates.ts, rules/duplicates.ts),
  c6db07e (screens: DuplicateDialog in request/new, /r/[slug] SharedRequestScreen, merged banner, volunteer
  Duplicates + merge dialog, alerts redirect to merged-into). for_me 👉 19 = manual check.
- **PR #19 MERGED 2026-12-01** (2bd6968) after code review (8 findings fixed in 903888d: blocked/frozen/own-request
  donors stay on `from` + NTF-09, NTF-19 thana-only for `from` without a hospital, "no" outranks unanswered,
  `responses.mergedFromId` keeps donors in view of the merged family, push-open after merge, `by_dup_area`).
  Staging Convex deployed (+1 index by_dup_area, none deleted). No EAS update (feature off). #2 sharedLinks on
  branch `p7/shared-links` from staging.
- publicView answers while duplicateWarning OR sharedLinks is on; sharedLinks adds "I can help", report link,
  Worker OG preview and the Cloudinary appeal card (strict transformations, folders staging/ and prod/).
- #2 PR #20 (`p7/shared-links`): d51d324 server, 0fa5a79 app, ca60c81 review fixes (8): `fromLink` reports never
  auto-freeze; `_lib/sharedLinks.ownLinked(link, profileId)` = own request of either merge family → linkCheck
  'own', acceptFromLink FORBIDDEN, createForLink NOT_FOUND, publicView `ownRequestId` (screen shows Your request);
  merged link report subject = poster; not_sure → notEligible group + no "I can help"; `requests.shareInfo` query
  (text + link at once, `{state:'live',text,link}|{state:'covered'|'closed'}`), `shareCard` → `{imageUrl}` only;
  covered: no Share, shareCard/markShared ERR_REQUEST_CLOSED, preview "All bags arranged" no image; preview image
  via `cloudinary.drawnCard` HEAD ≤ PREVIEW_CHECK_MS 1500; viaLink only when no alert or wave 0 w/o volunteer.
  for_me 👉 20 = manual check. **PR #20 MERGED 2026-12-01** (b10b03b); staging Convex deployed (no index deleted);
  curl: `/public/request/<unknown>` 404, `/r/<x>` 200 with the default og tags. No EAS update yet (feature off;
  step 20 H waits for the next app update — batch it with later P7 features, whats-new entry first).
- #3 campaignStats on branch `p7/campaigns` (from staging): cc9ed36 server (convex/campaigns.ts list/get/create/
  update/setActive — volunteerQuery/adminMutation, NOT_FOUND while switch off or practice; VAL-28 drive code
  3–32 A–Z0–9_-, VAL-29 name ≤60; `campaigns.signups` + `by_active`; completeOnboarding counts `?c=` once, open
  drive only; src/lib/qr.ts own QR encoder byte/ECC-M v1–9), 451f20f app (SCR-V07 DrivesScreen + DriveSheet,
  SCR-V08 DriveScreen: QR ≥240 dp whole dp/module, black on white; Share/Copy/web Download SVG only while open;
  admin Edit/End(dialog)/Reopen; entry rows in Volunteer tools + Admin tools when switch on and not practice).
  Q-078 + addendum. for_me 👉 21 = manual check. PR #21; review (4 nits) fixed: the count is a scheduled
  `internal.campaigns.countSignup` (no clash inside onboarding), counting goes on while the switch is off (end a
  drive to stop it), audit target `{type:'drive', code, change}` → "Drive CODE · ended". **PR #21 MERGED 2026-12-01**
  (8c1ba2e); staging Convex deployed (1 new index, none deleted).
- #4 impactNumbers on branch `p7/impact-numbers` (from staging d3ae3df): src/lib/impact.ts (parseImpact/fetchImpact,
  pure + tests), src/features/public/ImpactNumbers.tsx (fetch on mount + every 5 min, failed refresh keeps numbers;
  "last update" time taken when the answer arrived — react-hooks/purity), Landing.tsx lazy-loads it (React.lazy, a
  failed chunk → null) ONLY while `features.impactNumbers` is on. Q-079 + specs SCR-P01 copy table (7 `landing.impact*`).
  for_me 👉 22. /public/stats CORS = SITE_URL origin (staging.udvasito.com OK; localhost/preview URLs get no block).
  PR #22 review (7 findings; 6 fixed, #6 IMPACT_REFRESH_MS kept = fixed job period specs §6.6, not a settings rule):
  fetch `cache:'no-cache'`; idle stats run stamps public `updatedAt`=now (convex/stats.ts markPublicChecked → needs
  Convex deploy); newerImpact (slow old answer never wins); hidden tab skips + catches up on visibilitychange; clock
  via useNow(60 s); `landing.impactCount_one/_other` with `{{count}}`; failed chunk retried on next draw.
  **PR #22 MERGED 2026-12-01** (76e3b93); staging Convex deployed (no index change).
  **WEB SHELL BUDGET: 610667 B of 614400 (3733 B left)** after `CURRENT_RELEASE_ID` became a number (P7 #7, -3502 B;
  measure with node zlib — Python's gzip gives ~3 KB more and is NOT what the check uses). Every start-up byte counts. Metro puts modules shared by ≥2 lazy chunks into `__common` (loaded at start), so moving
  a helper out of a lazy-only module saves nothing (tried with AreaPicker/namesOf: +162 B, reverted). Measure with
  scratchpad sz.mjs (html+scripts) + largest en/bn chunk; attr.mjs/attr2.mjs attribute entry bytes from a
  `--source-maps` export (hold zz-preview). Biggest project files in entry: MyRequestView, request/new, PlacePicker,
  donor/setup, Landing, alerts/[requestId] (all emergency/onboarding path — not lazy); UpdateBanner 2.6 KB.
- #5 learnPages and #6 assistant wait for content (DEP-03 dengue page + data/faq.csv, medically reviewed) — skipped
  for now, built after #7–#10 if the content arrives.
- #7 volunteerPost MERGED into staging (PR #23, a6d2e56; staging Convex deployed with index `by_contactPhone`), Q-080
  (decision as recommended):
  server — `requests.create` source `volunteer_paste` (volunteer+ and switch on, else ERR_FORBIDDEN; volunteer limits
  via canCreateRequest; `createdByVolunteerId`; contactPhoneVerified false), `requests.familyPosts` (index
  `by_contactPhone` [isDemo, contactPhone, status], live+covered, ≤10) and `requests.claimFamilyPost` (caller's
  verified phone == contactPhone → requesterId = caller, contactPhoneVerified true, `_lib/visibility.handOverReveals`
  moves active reveals, audit `family_post_claimed`, event). `_lib/requestFacts` volunteerPosted / heldByVolunteer:
  while held, the contact card name is `volunteerPost.family` (firstName null) and no trackRecord. App — SCR-V05
  `/volunteer/post` (VolunteerPostScreen, staffScreen lazy) = `RequestFormScreen` (moved out of request/new.tsx) with
  `family` prop (admin copy passed in as strings — Q-071 guard: no admin-key text outside features/admin|volunteer,
  comments included); QuickIntake `familyLabel` (paste box only, filled as 'paste'); Post only after a fill;
  VolunteerPostNote on alert, SCR-M03, board, SCR-V03, /r/<slug>; Home FamilyPostCard (item 6a) when switch on +
  phone verified. Tests convex/volunteerPost.test.ts (16). Review fixes (Q-080 addendum a–e): `_lib/slots.
  releasePlacesOnTakeover` (family's own answer + blocked donors' places → withdrew, `handOverReveals` skips
  `released`); matching never alerts the family's verified number while held; deletion keeps held posts open (the
  purge closes them); merge suggestions null familyFirstName while held; a volunteer's retry after the takeover →
  `handedOver: true` → SCR-V03. Lockfile: cross-spawn bumped (npm audit critical, 357eb27) — re-run the fingerprint
  compare before the next `eas update`. Web shell 612400 B (2000 B left). for_me 👉 23.
- #8 slips MERGED into staging (PR #24, 6eedfdb; staging Convex deployed, no index change), Q-081 + review addendum
  (1–7): server 4711684 — `convex/rules/slips.ts` (pure: slipResize 1600 px, SLIP_JPEG_QUALITY 0.7, checkSlipPick
  VAL-12, checkStoredSlip ≤500 KB JPEG/PNG/WebP, canAttachSlip = open && !verified && slipStatus none|rejected),
  `_lib/slips.ts` (ownerSlip null when read-only/closed/verified; volunteerSlip canReview = active && !hidden &&
  no self-verification; deleteStoredFile), `requests.generateSlipUploadUrl` (rate `slipUploadsPerDay`) /
  `attachSlip` (not allowed → delete upload, return null), `convex/slips.ts` queue (board districts, admins all;
  frozen → []) / review / internal openForView (family → file; else 403 frozen / 404 non-volunteer BEFORE lookup;
  caseRequest failure → 404; audit slip_viewed), http `GET /slip/<id>` Bearer, no-store. Retention: S-26 photo
  delete after close; `sweepUploads` every upload ≥1 day old by `_creationTime` cursor, 100/batch, reschedules
  itself; purge resets slipStatus. Client b7fff1d — SlipPanel (lazy via `lazyPart`, only when `view.slip`),
  photo.ts, SlipChecksScreen (SCR-V04), SlipReview (keyed by request), V03 section, board chip. for_me 👉 24.
  - **CSP:** connect-src has NO `blob:` → web code must never `fetch(blob:)`. expo-image-manipulator on web:
    `saveAsync({base64:true})` returns base64 without the data: prefix (+ a blob: uri to revoke) → atob → Blob.
    renderAsync on web loads via `new Image()` (EXIF applied by the browser); native: render once first to get the
    oriented width/height, then resize. ImageRef extends SharedRef → `release()` in finally.
  - **Metro `__common`:** modules shared by ≥2 async chunks land in `__common`, loaded at start-up. `lazyPart`
    (src/features/lazyScreens) keeps a part's chunk separate. Web shell now **611846 B of 614400 (2554 B left)**
    = html+scripts 592646 (entry 580080, __common 6676) + bn chunk 19200 (node zlib level 9).
- #9 repeatRequest MERGED into staging (PR #25, c7f086f; staging Convex deployed, no schema change), Q-082 + review
  addendum (1–4): server c53e990 — `requests.repeatDraft` (memberQuery; null unless the caller's own closed request,
  active account, switch on, not hidden/removed, not a volunteer-held post; copies group/component/dengue/units/
  hospital-if-active else district+thana, placeText, patient, ward, note — never contact or neededBy), `canRepeat` on
  listMine/getForOwner. Client 1fced4c + fixes 1cde2f3 — `?repeat=` on `/request/new` (never lazy), `REPEAT_KEPT`
  (group, component, units, place → `touched` so the intake never overwrites them), `repeatFormShown` (per address
  `repeat|dengue`; offline the empty form at once, a late copy replaces it only while unedited). for_me 👉 25.
  Web shell 612525 B of 614400 (1875 B left).
- #9 donorHistory MERGED into staging (PR #26, 53888a1; staging Convex deployed — schema adds optional
  `responses.donatedOn`), Q-083 + review addendum: server e8ec749 — `donors.history` (memberQuery; null while off / no
  donor profile; by_donor_state over DONATION_STATES confirmed/not_responding/withdrew, outcomeDonor 'donated', isDemo
  both ways; place via requestPlaceNames + `historyPlace` (hidden → hospital or thana); group `donatedGroup`; badges
  DONATION_MILESTONES 1/5/10/25 constant in rules/donationHistory.ts), `recordOutcome` sets/clears `donatedOn`, myData
  export has it. Client 6e750c1 — SCR-D06 `/donor/history` (lazy DonorHistoryScreen), Donate-tab row while on.
  Review fixes f1c513d — purge clears donatedOn; merge `keepDonorOutcomes`; hidden request place. for_me 👉 26.
  Web shell 612782 B of 614400 (1618 B left).
- #9 reminders MERGED into staging (PR #27, c9a2eae; staging Convex deployed — +2 indexes donorProfiles.by_eligible,
  by_nudge; optional `availabilityNudgedAt`), Q-084 + review fixes: 1fa9f25 server (`reminders.daily` cron 03:00 Dhaka →
  `eligibleAgain` / `stillAvailable` first|again, 100/txn, `send` re-checks; `rules/reminders.ts` incl. `reminderSendAt`
  outside S-21 and own quiet hours; `donors.confirmStillAvailable`; `endPauses` sets availabilityConfirmedAt), 9dd2996
  Donate-tab banner (`getMine.askStillAvailable`), 5e94a27 + 8459d6b review fixes (isLiveNow before plan and send, whole-
  number privacy asserts). 766fabe **Q-085: package.json `overrides.convex.ws = 8.23.1`** (npm audit high; fingerprint
  unaffected) — remove when convex pins a patched ws. Lockfile changed via git hash-object (working tree still dirty).
  Web shell 613028 B of 614400 (1372 B left). for_me 👉 27 (S-28 min 30 days → full check only ~30 days after the
  helper's last availability answer).
- #9 editProfile MERGED into staging (PR #28, abceec3; staging Convex deployed, no schema change), Q-086: 0aa966e
  server (`profiles.updateProfile` memberMutation behind `features.editProfile`; new number → phoneVerified false +
  verification fields cleared, `refreshDonorLive`, volunteer off duty, pending verifications stopped; one-number check
  only at verification; convex/editProfile.test.ts 14 tests), 45b2fb6 UI (src/features/account/ProfileSection.tsx as a
  `lazyPart` on SCR-M06; DonorSetupScreen + VerifyInPersonScreen moved to src/features/** behind `lazyScreen` wrappers),
  2967833 e2e update-bar test uses `emulateMedia({reducedMotion:'reduce'})`, 54dac4b review fix (busy guard on submit).
  **Web shell 610675 B of 614400 (3725 B left).** Measure EXACTLY as scripts/lib/bundle.ts: initial scripts + index.html
  with node zlib gzipSync at the DEFAULT level, plus the default-level gzip of the largest `(en|bn)-<hash>.js` chunk.
  for_me 👉 28.
- #9 alertLimits MERGED into staging (PR #29, df6d4a7; staging Convex deployed, no schema change), Q-087: c75e4ab
  server (`donors.updateSettings` donorMutation: core fields always; cap/quiet/urgent → ERR_NOT_FOUND unless
  `features.alertLimits`; verifiedRequestsOnly also needs `slips`; `rules/ranking.verifiedOnlyApplies(choice, slipsOn)`
  used by matching + volunteers.searchDonorOf; getMine returns the choices + `alertCapRange` (= `ALERT_CAP_RANGE` in
  rules/settings, S-20's range); convex/donorSettings.test.ts), d86496f UI (src/features/donor/DonorSettingsScreen.tsx
  lazyScreen, route app/(app)/donor/settings.tsx, Donate-tab row SlidersHorizontal + info banner while hidden;
  `isClockTime`/`CLOCK_TIME` now in rules/time), 50e38d3 review fixes. **Web shell 610978 B of 614400 (3422 B left).**
  Local typed routes (.expo/types/router.d.ts, git-ignored) were patched by hand for /donor/settings. for_me 👉 29.
- #10 settingsEdit MERGED into staging (PR #30, 94eb909; Convex deployed, no schema change), Q-088: 239bfae server
  (`admin.settings.update` adminMutation: ERR_NOT_FOUND while off, ERR_DEMO_ISOLATION, ERR_FORBIDDEN via
  `rules/settings.settingLock(key, superadmin)` → 'cli' | 'practice' | 'medical' | null, and for the settingsEdit
  switch itself; checkReason; checkSetting → VAL-19 / admin.settingsBadValue; crossCheck → admin.settingsConflict;
  audit actor admin, meta key/via:'app' + changed switches; `updatedBy`; list adds row `lock` + `canEdit`;
  convex/admin/settingsEdit.test.ts), 598fba6 UI (src/features/admin/SettingEditor.tsx on ReasonSheet, pure
  settingEdit.ts editShape/draftOf/valueOf + test), 260951b review fix (editor keyed per row). Web shell 610975 B.
  for_me 👉 30.
- #10 directoryUi MERGED into staging (PR #31, 9ace9ea; Convex deployed, no schema change), Q-089: 6c3d3cc server
  (convex/admin/directory.ts: `list` adminQuery {districtId?, text?} → {districtId, districts (pilot), hospitals}
  or null while off / practice — by_district for both active states, search_all with text; `save` adminMutation:
  ERR_NOT_FOUND off / practice hospital, ERR_DEMO_ISOLATION, `rules/hospitals.checkHospitalFields` VAL-30..34 (first
  error), VAL-35 thana-in-district, VAL-30.taken same nameEn per district, replace() drops emptied address/number,
  no-change edit writes nothing, audit `hospital_saved` {change, active}; convex/admin/directory.test.ts), 62aa097
  UI (src/features/admin/DirectoryScreen.tsx + HospitalSheet.tsx, `/admin/directory`, Tools row behind
  features.directoryUi && !practice), a8daf23 review fix (the last list stays while the next loads). Web shell 611320 B (3080 left). Local typed routes patched for
  /admin/directory. for_me 👉 31.
- #10 faqUi MERGED into staging (PR #32, f29f3b7; Convex deployed, no schema change), Q-090: b9b8269 server
  (convex/rules/faq.ts checkFaqFields VAL-36/37, splitTags, readyToApprove VAL-24, faqChanged; convex/admin/faq.ts
  list {status} → {entries (approvedByName, approvedAt, ready), canApprove} or null off/practice; save → draft,
  approved+changed → draft with approval cleared via replace(); setApproved = superadminMutation; remove drafts
  only (ERR_FORBIDDEN approved); audit faq_changed {change}; tests), 6e66809 UI (FaqScreen + FaqSheet with an
  in-sheet delete confirm; `/admin/faq`; Tools row MessageCircle behind faqUi && !practice). Web shell 611515 B
  (2885 left). Local typed routes patched for /admin/faq. for_me 👉 32.
- #10 weeklySummary MERGED into staging (PR #33, 76e2628; Convex deployed, no schema change, new cron 'weekly summary'
  Mon 03:00 UTC), Q-092: 6ba8f2a server (convex/rules/weekly.ts lastWeekStart/weekDays/weekNumbers/summaryInput/
  parseSummaryReply; convex/weekly.ts prepare (reserves AI: ai.features.summary, aiQuotaState 'under', aiPerMinute)
  / store (dailyRollups weekly_summary, keep 12, aiCalls + ai_call) / latest adminQuery; convex/ai/weekly.ts 'use
  node' run (redact(summaryInput) → summaryPayload → generateJson, AI_TIMEOUT_MS); prompts.ts SUMMARY_* = specs
  §6.10; admin/ai.ts BUILT_AI_FEATURES + 'summary' listed only while weeklySummary on; tests with mocked gemini),
  a4680b7 UI (src/features/admin/WeeklyCard.tsx in DashboardScreen above DashboardView). Web shell 611538 B.
  F-905 dataImportExport NOT built: Q-091 ⏳ (invitation delivery w/o SMS, personal-data export = new 📞 path,
  Android download needs expo-sharing). F-307 emailAlerts NOT built: Q-093 ⏳ (nodemailer needs npm install on the
  dev PC + a Gmail App Password). for_me 👉 33.
- #10 installPrompts MERGED into staging (PR #34, dcc9db8; web only, no Convex change), Q-094: c4dcd00 —
  src/lib/installCard.ts (installKind pure + tested; webDevice; "Not now" = localStorage 'udvasito.installCard'),
  src/features/public/InstallCard.tsx (download.title + alertGuide.ios / install.apkWhy + download.apk → /download /
  install.webWhy + download.install via useInstallOffer), Home item 7a = React.lazy chunk only while web + switch on,
  failed chunk → renders nothing. Web shell 611976 B (2424 left). Checked in real Chrome via a temporary
  app/zz-install.tsx + e2e/zz-install.spec.ts (both deleted): iPhone EN/BN, Not now + reload, standalone, desktop.
  for_me 👉 34.
- RELEASE 6 (2026-12-03): PR #35 (b0bed47) whats-new.json id 6 + CURRENT_RELEASE_ID 6, live on staging before the
  update; fingerprint:compare same (d48c5a7b); EAS Update group a2f4db5d-1981-4d00-96b9-0c08a275f1e6 (preview,
  android; bundle has outstanding-grasshopper-711, no prod/dev URL, the one localhost:8081 = Expo font path). dist/
  now holds the Android export: run build:web before test:e2e. for_me 👉 35. Next release id 7.

## NOW (2026-11-30) — P6 building (developer: "finish all the phases and code-review, merge"; Chrome paused)
- New session (different Claude account): **Claude in Chrome is unavailable until the developer says so** → verify
  with curl, Playwright (installed Chrome, `npm run test:e2e`), `npx lighthouse`, GitHub CI. Give the developer
  detailed manual check steps (for_me.md) for anything only a person can see.
- Developer pre-approved: build every remaining phase, code-review, then merge each PR (no extra "merge" word needed).
  STILL ASK before: production deploy, EAS native build (#5 = release APK), new dependency, prod schema change.
- After #16/#17 merge (2026-11-30): staging Convex deployed (+10 indexes, none deleted), `migrations:auditWorld`
  on staging = 2 rows. Fingerprint = d48c5a7b (match) → EAS update 61eedb41-c3d5-4db4-addc-dd0a5bdb0fd8 (P4+P5).
- package-lock.json is dirty from the developer's `npm install --no-save --force` (wasm try) — NEVER stage it.
- P6 slices: 1 copy tables (landing header/footer, About, download meta — Q-072/073) · 2 landing `/` (web only,
  signed-in → /home; live numbers + dengue strip hidden until P7 switches) · 3 About + Download (lazy; Android part
  hidden while `apkUrl` empty; PWA manifest + install button) + More links · 4 axe on public pages + fixes ·
  5 budget (admin icons out of icons.ts) + Lighthouse on staging · 6 access matrix test (wrapper scan × role
  matrix) + secrets audit + headers + scrubber · 7 practice e2e (post → match → accept) + CI job gated on secrets ·
  8 docs/usability-test.md · review → PR → merge → staging deploy.
- Left for P6 from P5 review (nits): usage storage counters not lowered by a practice reset; moderation kind filter
  after take(200).
- **P6 status (2026-11-30):** all slices built, branch pushed through af3236d, **PR #18 into staging** opened; code
  review done (9 findings, all fixed in "P6: review fixes"): fonts wait capped at 3 s (`loadsSettledWithin`), lazy
  screen left-and-back keeps waiting, closed legal sheet loads nothing, Android /download → / until the APK link is
  set, web "/" shows the skeleton (not the landing) while a stored session is checked (`hasStoredSession`), Practice
  smoke fails (not skips) without the 4 secrets except fork PRs, secrets audit reads quoted/spaced paths + merge
  commits (`--cc`, `core.quotePath=false`) and ignores digits inside hashes, access-test regex widened.
  **MERGED 2026-11-30** (78ddeef) → staging Convex deployed (no index deleted) → whats-new 5 live on staging (curl) →
  fingerprint d48c5a7b matches → EAS update 809b6fd9-23e6-4678-9027-bb98e8d51a4c. P6 stays 🟦 for the human items
  (legal after DEP-02b, release APK #5 — ASK, phone/usability runs, Q-075 option 1 — ASK).
  - Practice-smoke quiet-hours skip still shows green at night (left as is; for_me 👉17 says so).
  - First-screen work: splash inline in the HTML (b4cd5d8), fonts after the first paint, and fonts wait for lazy
    screens/legal texts via `src/lib/pendingLoads.ts` (c402e59; React commits lazy content AFTER the promise settles,
    so "shown" = the loaded screen's mount effect, `shownBy` in lazyScreens.tsx). e2e test "fonts wait until About is
    showing" in e2e/smoke.spec.ts.
  - Lighthouse on the preview (scratchpad lhq-*.json): landing FCP 0.8–0.9 s, LCP 4.1–4.7, Perf 68–69, A11y 100,
    BP 96; About LCP 4.2–4.9 (was 11.9). The 3 s LCP target is missed structurally (556 KB gzip entry) → **Q-075**:
    option 2 (keep the SPA for T0) applied; option 1 (static pre-render = new ADR, team approval, app.config change,
    native build) waits — ASK.
  - for_me 👉 16 (manual P6 checks), 👉 17 (practice smoke secrets: E2E_PRACTICE_REQUESTER_ID/PIN,
    E2E_PRACTICE_DONOR_ID/PIN), ⏳ 18 (TalkBack, 200 % text, usability test).
- **Next after P6:** P7 (Should features, each behind a settings.features switch, OFF until QA): duplicateWarning →
  sharedLinks → campaignStats → impactNumbers → learnPages → assistant → volunteerPost → slips → repeatRequest /
  donorHistory / reminders / editProfile / alertLimits → settingsEdit / directoryUi / faqUi / dataImportExport.
  Read build-prompts P7 + roadmap P7 first and write the plan.

## P5 plan (sent 2026-11-29; WAIT for the developer's OK before building)
Branch `p5/admin-practice` from staging AFTER #16 merges. Read: build-prompts §6, roadmap P5, specs §1.9, SCR-O02,
§3.6 A01–A10, §6.4 admin.*, §6.5 /public/stats + /api/auth rule, §6.6 5-min cron, VAL-27; PRD §2.2, §2.3, F-901–912.
Slices (tests first; `npm run check`; commit `P5: …`):
1. `convex/rules/stats.ts` (pure) + `internal.stats.computeSnapshots` (cron 5 min → statsSnapshots admin + public) +
   `admin.dashboard` / `admin.recomputeStats` + SCR-A01 `/admin` (plain-View charts + table toggle, practice funnel
   apart) + `GET /public/stats`. Bandwidth: each run reads today's events + live tables; closed days stored once in
   `dailyRollups`. Coverage: sample on-duty count each run (Q-062).
2. `admin.moderation.list/get/decide` + SCR-A02/A03 (reason VAL-18, NTF-14, audit `moderation_decided`).
3. `admin.audit.list` + SCR-A06 (50/page; actor/action/date via by_actor/by_action/_creationTime).
4. `admin.ai.status/setFeature/log` + SCR-A07.  5. `admin.usage.get` + SCR-A08 (+ EAS MAU manual entry).
6. `admin.demo.*` + SCR-A09: new table `practiceAccounts` (Q-059), PIN shown once (hashed by Better Auth), reset in
   batches (new index `events.by_demo`), practice hospital (Q-061), walkthrough list, practice funnel.
7. Practice sign-in: SCR-O02 link + sheet (VAL-27, Bangla digits); Better Auth email+password on in production with
   `hooks.before` /sign-in/email (only p-NN@practice.udvasito.invalid with a practiceAccounts row, area on, 5 wrong
   PINs/15 min lock via rate limiter); sign-up disabled in prod; switch-off deletes practice sessions AND the auth
   wrapper refuses practice profiles while the area is off.
8. `admin.settings.list` + SCR-A10 read-only; admin navigation. Then review + fixes → PR → wait for "merge".
Settled by recommendation (log as Q-059–Q-062 in docs/questions.md on the P5 branch): Q-059 practiceAccounts row +
profile created at first onboarding (server sets isDemo + practiceId); Q-060 roles member|volunteer, practice
volunteer applies normally and is auto-approved (system audit), donorGroup pre-selects the donor form; Q-061 practice
hospital created on first switch-on in Chattogram city, super-admin moves it to the venue (lat/lng); Q-062 coverage
sampled every 5 min from deploy day (no event records duty hour by hour) — the prompt's STOP-AND-ASK case, asked.
No new dependency; no native build expected (check fingerprint before eas update). Web bundle 594/600 KB → admin
screens lazy-loaded. Human: 👉 8 A1 super-admin on staging is needed before practice accounts can be created.

## P4 progress (branch `p4/ai-intake`, PR into staging; never merge before review + "merge")
- PLAN approved 2026-11-29 ("ok, approved.") + Q-052 decisions. Slices: 0 split languages ✅ 0bd0f22 · 1 redaction ✅
  43b32c1 · 2 intakeParser ✅ eb69fa6 (+8e699ca format) · 3 intake.parse ✅ 55137a3 · 4 SCR-M02 Part A ✅ b5fbdea ·
  5 voice ✅ c51dcc3 · 6 web push ✅ efbed6e · 7 alert guide ✅ 5038bf4 · 8 outbox ✅ c36392f · 9 Bangla polish ✅
  b75259a + team doc · 10 intake:eval ✅ 06a4cfd · PR #14 · review (high) 7 findings, all fixed e0b5192 (Q-058: repeated
  decline → null; web-push/abuse limits stay constants). Then "merge", staging deploy + EAS update (hold recipe).
- Write-tool gotcha: a `\uXXXX` in Write content becomes the real character; in edit scripts write `\\u2010`.
- After merge (2026-11-29): staging Convex deployed (`npx convex deploy -y`, no index deleted). EAS update
  9128f6f9-fcb2-4728-b16f-15118fea8942 landed on runtime **a91f93c3** (no phone has it): the `intake:eval` line in
  package.json "scripts" is part of the fingerprint (`eas fingerprint:compare --update-id A --update-id B --json`
  showed only `packageJson:scripts`). #16 removes it (run `npx tsx scripts/intake-eval.ts [--ai]`); fingerprint is
  d48c5a7b3c8b5386a2afa6db782678a85dfbf76b again (checked with `.env.local` held: `EXPO_PUBLIC_APP_ENV=staging npx
  eas-cli@latest fingerprint:compare d48c5a7b3c8b5386a2afa6db782678a85dfbf76b --environment preview --json`).
  **RULE: never add or change package.json scripts, app.config, plugins or native deps without planning a native
  build; run that fingerprint compare before every `eas update`.** At the next native build consider
  `fingerprint.config.js` skipping package.json scripts (changes the runtime once, so only together with a build).
- GEMINI_API_KEY set on dev + staging by the developer (2026-11-29). Spike S4 ✅: `-latest` aliases 404,
  gemini-2.5-flash-lite 404 (new users), 3.1-flash-lite 503; **gemini-3.5-flash-lite / gemini-3.5-flash answer**.
  Code default changed in #16; the saved `ai.models` rows on dev + staging still hold the old aliases →
  `npx convex run admin/ops:setSetting` was DENIED by the auto-mode classifier (do not retry) → for_me 👉 14 (dashboard
  Functions → ops:setSetting → Run Function). Live AI check on dev (writes nothing, prints no text):
  `npx convex run ai/evalIntake:run '{"items":[{"id":"t1","text":"O negative 2 bag rokto lagbe kal sokale"}],"now":1796263200000}'`
  → want aiCalled true and no aiError. ✅ 2026-11-29 after the developer set the rows (👉 14) AND the fix for
  `httpOptions.timeout` (Gemini 400: deadline < 10 s; now local abort timer only, gemini.test.ts). Diagnostics method: a temporary `convex/zzDiag.ts` internalAction on dev only,
  deleted right after (never commit).
- Web shell 594 KB gzip (budget 600; 6 KB headroom). The REQUEST SCREEN IS NOT LAZY (emergency path); lazy ones are
  in src/features/navigation/lazyScreens.tsx (+ alert guide). Languages: only the active one loads first (slice 0).
- AI: `convex/ai/gemini.ts` (only Gemini caller, never throws), `prompts.ts`, `usage.ts` (intakeContext now also
  returns liteRpm; reserveIntake = S-29 per profile+clientId, per-minute, daily quota in `aiQuota` by Pacific day;
  recordIntakeCall → aiCalls redacted + ai_call event). `intake.ts` exports AI_TIMEOUT_MS 8000. AI off → rules-only
  "Fill the form" stays (Q-052 #5). GEMINI_API_KEY NOT SET anywhere yet (for_me 👉 12, dev + staging).
- Outbox (Q-056): src/lib/outboxCore.ts (pure, 13 tests) + outbox.ts (AsyncStorage key `udvasito.outbox`, Convex
  client transport), connection.ts (useConnected, useLastUpdated), WaitingForNetwork, OfflineBanner (count + Last
  updated), features/outbox/useOutboxRunner (in (app)/_layout), sign-out forgetAll. Covers requests.create,
  responses.accept/decline. Server data never cached on the device.
- Web push: VAPID keys on dev + staging only (piped, never printed); **production needs its own keys before the P4
  prod deploy**. public/service-worker.js; browser reads the public key from public.appConfig (Q-054).
- Alert guide (Q-055): /donor/alert-guide, src/lib/brand.ts (iQOO = Vivo, POCO/Redmi = Xiaomi), push.status,
  push.sendTest (3/hour). Steps are DEP-08 drafts; the developer checks them on phones.
- intake:eval (Q-057): scripts/intake-eval.ts + scripts/lib/intake-eval.ts (pure scoring, invented samples in tests
  only), convex/rules/intakeEval.ts (evalFound), internal action convex/ai/evalIntake.run (dev only, writes nothing,
  refuses --prod). Waiting for DEP-09 `tests/fixtures/intake.jsonl` (the developer collects 40 real messages) → then run rules + `-- --ai`.
- Team doc: To-do tab rev 14 (DEP-08 item reworded to "check the drafted steps"); Bangla tab rev 3 (33 P4 rows added).
- DoD still needs phones: airplane-mode posting test, web push in Chrome Android + desktop, test alert (for_me ⏳ 13).
- Stray file E:\GIT\Git\check.log (made by mistake; rm was blocked) → developer may delete it (for_me).

## P3 progress (branch `p3/volunteers`, PR into staging later; never merge before review + "merge")
- PLAN (approved): 1 apply ✅ 4f1e70b · 2 admin People SCR-A04/A05 + Admin tab ✅ d2aee6d · 3 duty card + areas
  (SCR-V02), NTF-03 at publish ✅ (commit after d2aee6d) · 4 hotline rotation, NTF-05/06 · 5 board, claim, SCR-V03, openCase ✅ 176dd75 · 6 escalation to
  district volunteers ✅ ab45eec · 7 donor search, ask, opt-in reveal ✅ ec3ed93 · 8 my data SCR-M07, export + deletion, retention cron ✅
  1ac37d4+205bed4 (Q-049) · 9 automatic flags ✅ (Q-050) · then code review (high), fixes, PR comment, wait for "merge"; then EAS update
  (hold-folder recipe) + QA phone run.
- Slice 2 facts: contactReveals.requestId optional + subjectRole 'member' (Q-043, additive). `convex/rules/people.ts`
  (mayManage, grantableRoles, SUSPEND_DAYS, suspensionEndValid). `_lib/admins.ts` exports ADMIN_ROLES, isAdminRole,
  otherActiveAdmins. Admin tab = PeopleScreen root (Q-040), hidden with `href: null` for non-admins; TabBar skips
  routes whose tabBarItemStyle is display:none. Routes /admin/people and /admin/people/[id]. P5 deferrals: undo
  verification, practice toggle, two-column admin layout. zz-preview cases: person, person-suspended, applications.
- Slice 3 facts: `convex/rules/duty.ts` coversArea; `_lib/volunteers.ts` checkAreaIds (VAL-16, shared by apply +
  setAreas) and onDutyFor(request) (approved, on duty, same world, active, verified, role ≥ volunteer, not requester,
  no block) — reuse it for the hotline (slice 4). NTF-03 sent in startRequest (also on reopen), url
  /volunteer/request/{id} → SCR-V03 MUST exist before merge (slice 5). Alert words are NOT stored in `notifications`;
  tests read them via pushNotifications.recordToken + getNotificationsForUser (convex/duty.test.ts withPhone/pushedTo).
  UI: Volunteer tab (role ≥ volunteer, href null otherwise), VolunteerScreen + exported DutyCard, DutySwitch (also on
  Home with home.onDuty + "Open board"), AreaPicker (shared with ApplyScreen; applyForm tick/choose fns generic over
  AreaValue), /volunteer/areas. Q-044 logged. zz-preview cases: duty, duty-off, areas.
- Slice 4 facts (Q-045): `rules/duty.ts` pickHotline; `matching.volunteerHotline` grants `volunteer_hotline` reveals
  (viewer = requester, subject = volunteer, expiry = contactExpiry), sets lastShownAt + volunteerShownIds/At, NTF-05
  (blood-requests) + NTF-06 (updates); frozen family / revealsFrozen / nobody on duty → fallbackShown.
  `visibility.ts` hotlinePhoneFor + endHotlineReveals (closeRequest); moveSlotRevealExpiry also moves hotline reveals.
  reopen empties volunteerShownIds. getForOwner: `volunteers` [{profileId, firstName, phone}], `volunteerAt`
  countdown (only if onDutyFor > 0 and nobody accepted), fallbackShown also when every shown volunteer is gone.
  STAFF_REVEAL_REASONS no longer has volunteer_hotline. reports.linkOf: hotline links both ways (ReportLink
  'volunteer'). Test helpers approvedVolunteer / withPushToken / pushesTo live in convex/test.setup.ts.
  zz-preview cases: hotline, waiting.
- Slice 5 facts (Q-046, 176dd75): `rules/board.ts` (onBoard, compareBoard, minutesWaiting, foldText).
  `_lib/requestFacts.ts` = searchStart, requestBasics (request card for SCR-M03 + SCR-V03), progressOf, trackRecord
  (moved out of requests/responses/matching). `_lib/volunteers.ts` boardDistricts (whole districts + each thana's
  district) and countClaim (activeClaims ±1: claim/reopen +1, unclaim/close −1). `visibility.ts` revealCaseContact
  (📞 volunteer_case reveal, ERR_REQUEST_CLOSED / ERR_REVEALS_FROZEN / ERR_BLOCKED) + caseContactFor (number only while
  open). volunteers.ts: caseRequest access (approved volunteer in board districts, admin any; else NOT_FOUND /
  FORBIDDEN), board (offset cursor over sorted list, live+covered, max 100), getRequest (practice, request, progress,
  wave, confirmedDonors first names, requester {profileId, firstName, phone, paused}, claim {state, firstName},
  canClaim, canClose, canReport), openCase, claim (no takeover), unclaim (claimer only). requests.close via
  closableRequest (owner, claimer, admin). reports.linkOf: claimer or case opener → requester link. NTF-07 url =
  /volunteer/request/{id}. UI: Board.tsx (BoardCard exported for preview), VolunteerRequestView.tsx, route
  app/(app)/volunteer/request/[id].tsx, CloseDialog.tsx shared, MyRequestView exports RequestSummary/Progress/Details,
  ContactCard `action` slot, Volunteer tab ErrorBoundary. Tests convex/board.test.ts (10). zz-preview cases: board,
  vrequest, vrequest-mine, vrequest-other, vrequest-paused.
- Slice 6 facts (Q-047, ab45eec): `rules/waves.ts` escalationDueAt (was escalateAtWithoutWaves). `_lib/volunteers`
  onDutyFor(ctx, request, reach 'area' | 'district'); NTF-07 = on-duty district volunteers + active admins, each once,
  never the requester. matching.escalateAfterRelease (unclaim → runAt max(now, due)). Tests convex/escalation.test.ts (5).
- Slice 7 facts (Q-048): `rules/donorSearch.ts` (searchableGroups/searchableGroup, inResults, eligibleNow, askRefusal,
  compareResults, lastActiveHour, SEARCH_RESULTS_MAX 50). volunteers.searchDonors (mutation, rate limit
  donorSearchPerHour 30/h per profile, audit volunteer_donor_search), askDonor (wave 0 response + NTF-02 via
  alertText.volunteerAskText; askDonorPerRequest 10/day keyed by request, counted only after the checks), revealOptInDonor
  📞 (revealPhone, volunteer_optin_call). getRequest adds `asked` (wave-0, first names) + `searchArea`. matching.recentAlerts
  exported. ReasonSheet got `reasonLabel`. UI src/features/volunteer/FindDonors.tsx (FindDonorsPanel = no Convex, used
  by zz-preview `finddonors`). Tests convex/donorSearch.test.ts (10), convex/rules/donorSearch.test.ts (12).
- Slice 8 facts (Q-049): `rules/myData.ts` (viewerRoleOf, deletionDueAt/deletionDue, EXPORT_LINK_MS). `_lib/deletion.ts`
  startDeletion (pending: reveals of the person end now, off duty + claims released, withdraw confirmed/standby, own
  open requests closed not_needed) and purgeAccount (batch 500 notifications → 'more'; requests anonymised; donor /
  volunteer / phoneVerifications / blocks / webPush / exports+files / invitations / push token / Better Auth
  session+account+user deleted; profile last). `_lib/myData.ts` numberHolders + myDataFile (whitelist). profiles:
  whoHasMyNumber, exportMyData (= `memberAction`, new wrapper in `_lib/auth.ts` → internal `callers.forAction`),
  exportBuild/exportSaved/exportExpire (internal), requestDeletion (schedules retention.purge at deleteBy),
  cancelDeletion. `retention.ts` daily (cron 21:00 UTC) + purge(profileId, requestedAt) guarded by status/requestedAt/due.
  Rate limit myDataExportPerDay 2/day. responses.withdrawResponse now exported. settings.tsx moved to
  app/(app)/settings/index.tsx; new app/(app)/settings/my-data.tsx; UI src/features/account/MyData.tsx (MyDataPanel,
  preview `mydata`, `mydata-empty`); account-status has Cancel deletion. Tests convex/myData.test.ts (15),
  convex/rules/myData.test.ts (9). Test note: fake timers can't hold > ~24.8 days, so 30-day tests run retention.daily.
- Slice 9 facts (Q-050): `rules/flags.ts` (DEFAULT_MONEY_WORDS, moneyWordPattern/moneyWordsIn — `*` = prefix, letter/
  mark boundaries; farmingSignals/farmingPlaceKey/farmingWindowStart). New settings `moneyWords`, `requestFarmingFlag`
  (63 keys now; seedSettings inserts 63). `convex/flags.ts` internal `checkRequest({requestId, farming})` scheduled
  runAfter(0) by requests.create (farming = caller.role === 'member') and requests.update (changed note, farming false).
  New index moderationItems.by_subject_kind. Severity medium; no NTF, no audit. Tests convex/flags.test.ts (8),
  convex/rules/flags.test.ts. SCR-V06 access test in convex/admin/people.test.ts + gates.test.ts. escalation.test.ts
  "released before its time" now checks 5 s early (convex-test clock drifts 1 ms per call).
  Reveal volume (S-24) was already built in P2 (`_lib/visibility.ts` flagRevealVolume).
- MERGED 2026-11-29 (developer: "merge after code review done, and continue next task"): review fixes 3c03ced, PR
  comment posted; CI bundle check had failed (612 KB) → 6410b78 `src/features/navigation/lazyScreens.tsx`
  (`lazyScreen()`: React.lazy + Suspense with LoadingScreen, a failed chunk re-arms) for PeopleScreen, PersonScreen,
  VolunteerScreen, VolunteerRequestView, ApplyScreen, AreasScreen, MyDataPanel; expo-location + expo-clipboard via
  `await import()` → 593 KB. All 11 lazy chunks served 200 text/javascript by staging (curl). Staging Convex deployed
  (`npx convex deploy -y`: +3 indexes, none deleted). `npm run seed:settings -- --prod` (4 new rows) was DENIED by the
  auto-mode classifier → for_me ⏳ 11 (optional; missing rows read their defaults). whats-new id 3 live on staging.
  EAS Update group f63522f2-63e6-4193-ba36-03ffd3428846 (preview, runtime d48c5a7b… unchanged; bundle: staging URL
  only, no dev/prod URL, no sample number). P3 DoD still needs QA step 4 on phones = for_me 👉 10 (after 👉 8).
  Headroom is only 7 KB: P4 must split the languages (load only the active one) before adding intake code.
- Review fixes (Q-051, commit after 1308e86): `_lib/claims.ts` (releaseClaims via new index requests.by_claimed,
  standDown = off duty + release, claimHolds for reopen) used by deletion, admin.people.setStatus/setRole, admin.ops
  .setStatus and the "money" auto-freeze; `internal.admin.people.endSuspensions` hourly (index profiles.by_status_until,
  no NTF); searchDonors only request thana/district (ERR_FORBIDDEN), ask/reveal only `inSearchReach` donors; last real
  admin → ERR_LAST_ADMIN on requestDeletion; admin revealPhone refuses deletion_pending (+ `can.reveal`); board page
  uncapped; settings volunteerDonorSearchesPerHour / askDonorPerRequest (65 keys); volunteerHotline takes `since`.
  whats-new.json id 3 (P3). 1146 tests.
- Still open from P2: NTF-17 for reports still opens /home until the P5 moderation queue (Q-035).

## 1. Where things are
- Repo root: `E:\ROUGH CODING\Udvasito new` → GitHub `udvasitobd/udvasito-main` (PUBLIC). Push works via the developer's
  personal GitHub (collaborator, `gh` logged in as the developer). Default branch `main`; `staging` = integration.
  Repo-local git identity = developer's GitHub login + `…@users.noreply.github.com` (keeps personal email private).
- Docs in `docs/` (vision, user-stories, grilling-notes, PRD, ADRs, specs, roadmap, build-prompts, brand-kit.md,
  questions.md). `CLAUDE.md` at root. Large files (brand-kit zip, 2 promo mp4s) in `_local/` (git-ignored).
- Brand assets already copied: `assets/` (icon, adaptive, splash-icon, splash, notification-icon, logo/*.svg),
  `public/` (favicons, icon-192/512, apple-touch, og-image). Adaptive bg `#C1121F`; logo red `#E63946` = mark only.
- Machine: Windows 11, Node 25.6.1, npm 11.8, git 2.53, gh 2.97. No Java/Android SDK (native builds via EAS cloud
  or a GitHub Actions workflow). Bash heredocs with quotes in them can break → use the Write tool for files.

## 2. Accounts (all owned by the team Gmail udvasitobd@gmail.com — NEVER a card)
| Service | State |
|---|---|
| GitHub repo udvasitobd/udvasito-main | public; `main` + `staging` pushed (0273b96) |
| Convex team `udvasitobd` | All EU (Ireland, eu-west-1). **udvasito-staging**: dev `wry-tern-774` (`npx convex dev`), prod = **STAGING** `outstanding-grasshopper-711` (created 2026-11-27, never deployed). **udvasito-prod** (created 2026-11-27): prod = **PRODUCTION** `striped-starling-176` (never deployed), unused dev `silent-elk-966`. CLI reaches any of them with `--deployment <name>` (no re-linking). |
| Convex CLI | named account `udvasito` selected for this folder only (`~/.convex/config.json` directories map); developer's personal login kept as default account `personal` — never overwrite it |
| Convex env vars (names only) | dev wry-tern: BETTER_AUTH_SECRET, SITE_URL=http://localhost:8081, PASSWORD_SIGNIN=true, GOOGLE_CLIENT_ID (staging client). staging outstanding-grasshopper: BETTER_AUTH_SECRET (own random), SITE_URL=https://staging.udvasito.com, PASSWORD_SIGNIN=true, GOOGLE_CLIENT_ID (staging client). production striped-starling: BETTER_AUTH_SECRET (own random), SITE_URL=https://udvasito.com, GOOGLE_CLIENT_ID (production client); NEVER PASSWORD_SIGNIN. GOOGLE_CLIENT_SECRET set on all three by the developer (step 3b ✅ 2026-11-27; old unseen secrets LH4C + zrYy deleted, checked). APP_ENV removed 2026-11-27. |
| Expo | account `udvasitos-team`; project **udvasito** id `3e11ddf3-c86f-4d08-8d22-433104d9a7b2` (public) hard-coded in app.config.ts (no EAS_PROJECT_ID env any more). eas-cli not installed (use `npx eas-cli@latest`); this PC is logged in (owner of udvasitos-team). EXPO_TOKEN GitHub secret = for_me step 5. **EAS env vars (plain text, public values)**: EXPO_PUBLIC_SENTRY_DSN (dev+preview+prod); EXPO_PUBLIC_CONVEX_URL / _SITE_URL = outstanding-grasshopper-711 (development+preview) and striped-starling-176 (production). GOOGLE_SERVICES_JSON (file, **secret**) on production + preview + development (step 6A ✅; app.config.ts reads it as `android.googleServicesFile`). Android credentials for `org.udvasito.app` (step 6 ✅ 2026-11-27, checked on expo.dev): default build credentials "AhFr_HynUR" = EAS-generated upload keystore (JKS; full SHA-1/SHA-256 fingerprints on the expo.dev credentials page — SHA-256 needed later for `/.well-known/assetlinks.json` App Links); FCM V1 service-account key for udvasito-516006 (firebase-adminsdk-fbsvc). No Play Store submit key (not needed: APK sideload). CHECK at build #1: a GitHub `eas build --local` may not receive **secret**-visibility vars (secret = only on EAS servers) → if the APK lacks FCM, ask the developer to switch GOOGLE_SERVICES_JSON to "Sensitive". |
| Cloudflare (replaces Vercel — ADR-024, developer decision 2026-11-27: Vercel sign-in kept failing) | account id `f42c84983e6504fa03b9cc628c64ce4f` (Google sign-in, team Gmail, Free). Zone **udvasito.com** Free plan, **pending** until Namecheap nameservers = `jen.ns.cloudflare.com` + `marvin.ns.cloudflare.com` (were dns1/dns2.registrar-servers.com; DNSSEC must stay off). DNS kept (all DNS-only): Namecheap Private Email = MX mx1/mx2.privateemail.com (10), TXT SPF `v=spf1 include:spf.privateemail.com ~all`, CNAME autoconfig/autodiscover → privateemail.com, SRV _autodiscover._tcp. Deleted: parking A @ 162.255.119.57 + www CNAME parkingpage.namecheap. AI-crawler settings left at default. **Workers Builds CONNECTED 2026-11-28** (developer said yes; GitHub app "Cloudflare Workers and Pages" installed on udvasitobd — I clicked "Only select repositories" but sudo interrupted, so repo access is unverified: the account has only udvasito-main, check at github.com/settings/installations/186644249 when convenient). **Worker `udvasito-web-staging` LIVE**: production branch `staging`, non-prod branch builds ON (preview versions), build vars EXPO_PUBLIC_APP_ENV=staging, EXPO_PUBLIC_CONVEX_URL/SITE_URL = outstanding-grasshopper-711, WRANGLER_SEND_METRICS=false, NODE_VERSION=24 (no EXPO_PUBLIC_SENTRY_DSN yet); API token "udvasito-web-staging build token" auto-made. First build of main was cancelled (main has no web setup). https://staging.udvasito.com → 200, security headers ✅, /_expo immutable (single Cache-Control) ✅, http→https 301 ✅. Cloudflare's SPA fallback answers EVERY unmatched non-/api path with index.html 200 (even Sec-Fetch-Mode no-cors) — accepted, worker/index.ts comment says so. Workers Logs: `observability.enabled=false` in wrangler.jsonc (dashboard tab froze, could not see the toggle). Production Worker `udvasito-web` NOT created (ask before first prod deploy). Original plan: `udvasito-web-staging` (branch staging, build `npm run build:web`, deploy `npx wrangler@4.161.0 deploy --env staging`, non-prod `npx wrangler@4.161.0 versions upload --env staging`) and `udvasito-web` (branch main, build `npx convex deploy --cmd-url-env-var-name EXPO_PUBLIC_CONVEX_URL --cmd "npm run build:web"`, deploy `npx wrangler@4.161.0 deploy --env=""`, build secret CONVEX_DEPLOY_KEY pasted by user; ASK before first prod deploy). Build vars per Worker: EXPO_PUBLIC_CONVEX_URL, EXPO_PUBLIC_CONVEX_SITE_URL, EXPO_PUBLIC_SENTRY_DSN, EXPO_PUBLIC_APP_ENV, WRANGLER_SEND_METRICS=false. Dashboard DONE 2026-11-27: Redirect Rule "www to udvasito.com (ADR-024)" `https://www.udvasito.com/*` → `https://udvasito.com/${1}` 301, query kept; proxied A www → 192.0.2.1 (placeholder, never delete); Always Use HTTPS ON; min TLS 1.2. curl: http://www → https://www → https://udvasito.com/<path>?<query> ✅. www is NOT a Worker route any more. TODO: Workers Logs OFF when the Workers exist. Verify `_headers` with curl (Cache-Control on /_expo not doubled). |
| Domain udvasito.com | Namecheap (only paid item). ADR-023: used everywhere; staging = staging.udvasito.com |
| Google Cloud | project **UDVASITO** id `udvasito-516006` (no billing, no trial; ToS accepted with user OK 2026-11-27, also OK for Firebase + AI Studio ToS). Auth Platform: External, **Testing**, test user = team Gmail. Client **"UDVASITO staging (dev + staging)"** Web, id `436072889616-ab3hftd03esdskdkbtkaq1rv4qm347qo.apps.googleusercontent.com` (public) → set as GOOGLE_CLIENT_ID on dev. Redirect URI: `https://wry-tern-774.eu-west-1.convex.site/api/auth/callback/google` (EU site URLs carry `.eu-west-1.`!). Second redirect URI (staging): `https://outstanding-grasshopper-711.eu-west-1.convex.site/api/auth/callback/google`. Secret: user adds a new one → dev + staging Convex (for_me step 3b A); first secret ****LH4C unseen → user deletes. Client **"UDVASITO production"** id `436072889616-etaru4u7pkdf2gloro855hj4241hj4bu.apps.googleusercontent.com` → GOOGLE_CLIENT_ID on striped-starling; redirect `https://striped-starling-176.eu-west-1.convex.site/api/auth/callback/google`; first secret ****zrYy unseen → user replaces (step 3b B). TODO: Branding home/privacy/terms links once those pages exist; publish to production before pilot (ask user) → for_me 2 since 2026-12-25 (the developer's step; no logo, so no brand verification). |
| Sentry | org **udvasito** (EU data region, `ingest.de.sentry.io`), project **udvasito-app** (React Native), Developer plan (14-day trial then free, no card). Org privacy: Enhanced Privacy ON, Require Data Scrubber + Default Scrubbers ON, Prevent Storing IP ON, Shared Issues OFF, Join Requests OFF; Global Sensitive Fields phone/phoneNumber/mobile/msisdn/reasonText; advanced rules: [Mask] BD-mobile regex (Latin+Bangla digits) from $string, [Mask] email from $string, [Remove] anything from $user.geo.** (Sentry geo-locates the connection even with infer_ip=never). DSN is public → EAS env + Cloudflare build vars (not in git). Tested 2026-11-27 from localhost: phones arrive as [phone], email masked, geo null; test issues resolved. No backend (Convex) DSN yet — SENTRY_DSN unused. |
| Cloudinary | cloud name **udvasito** (renamed from random before any upload), Free plan $0 / 25 credits, signed up with Google (team Gmail). CLOUDINARY_CLOUD_NAME set on dev, staging, production. CLOUDINARY_API_KEY + _SECRET set on all three by the developer (step 3c ✅ 2026-11-27, names checked). TODO when share cards are built: Security → strict transformations (signed URLs only) so nobody burns our credits; folders `staging/` and `prod/` (1 product environment on Free). |
| Firebase | added to Cloud project udvasito-516006 (irreversible link; Spark, no billing), **Google Analytics OFF** (ADR-018). Android app `org.udvasito.app` ("UDVASITO Android"). FCM API V1 enabled, legacy disabled. google-services.json downloaded to `C:\Users\User\Downloads\udvasito-google-services.json` (checked: project + package only, key not read) → developer uploads as EAS file var (step 6A) and deletes it. Web push stays VAPID (not Firebase). |
| Telegram bots, Gemini | not yet |

Convex region note: dashboard shows "30% regional surcharge" for EU; pricing page says included amounts are shared
across regions and Free plan has no metered billing → kept ADR T-2 (EU-Dublin). Region can't be changed later.

## 3. Key versions (pin these)
- expo ~57.0.34, react-native 0.86.3, react 19.2.3, expo-router ~57.0.32, reanimated 4.5.1, worklets 0.10.1, TS ~6.0.3
  (TS 6: `types` defaults to [] → scripts/ and convex/ tsconfigs set `"types": ["node"]`)
- nativewind 4.2.7 (+ react-native-css-interop 0.2.7, tailwindcss 3.4.19)
- convex ^1.51, @convex-dev/better-auth 0.13.1, better-auth 1.7.28, @better-auth/expo 1.7.28 (peer: expo-network,
  expo-linking, expo-web-browser, expo-constants, expo-secure-store — expo-network ~57.0.3 installed for it)
- zod 4.6.7, vitest 4.1, convex-test 0.0.75, @types/node ^22 (dev)
- Better Auth: convex/auth.ts `createClient<DataModel>(components.betterAuth)`, `betterAuth` from `better-auth/minimal`,
  plugins `[expo(), convex({authConfig}), crossDomain({siteUrl})]`; client: `convexClient()` + (web ? `crossDomainClient()`
  : `expoClient({scheme:'udvasito', storagePrefix:'udvasito', storage: SecureStore})`). Native Google sign-in:
  `authClient.signIn.social({provider:'google', callbackURL:'/'})` then navigate yourself (no auto-redirect on native).
  Google redirect URI = `<CONVEX_SITE_URL>/api/auth/callback/google`.

## 4. Decisions made in this build (not in docs)
- Routes in root `app/`; `@/*` → `./src/*`. Light theme only. Template extras removed.
- Settings: 51 rows of §5.2 → **61 keys** (grouped rows split). `convex/rules/settings.ts` = defaults + zod ranges;
  `_lib/settings.ts` = reader (falls back to default on missing/invalid). Seed inserts missing keys only.
  Seed sets min/latestAppVersion = "0.1.0" (roadmap P1 go-live step 5), demoAreaEnabled staging=true/prod=false,
  fallbackContactPhone "" (super-admin sets it), apkUrl/apkSha256 "" (until first GitHub Release),
  ai.models `gemini-3.5-flash-lite` / `gemini-3.5-flash` (spike S4 ✅ 2026-11-29; the `-latest` aliases 404), contactEmail = team Gmail.
- Added `internal.admin.ops.setSetting` (audited `setting_changed`) for the go-live steps before the settings screen exists.
  `ops.closeRequest` comes with requests in P1.
- Auth wrappers: no profile → ERR_CONSENT_REQUIRED; queries allow `frozen` (read-only), mutations only `active`;
  role rank member<volunteer<admin<superadmin; `support.helpline` = any signed-in person (under-18/status screens too).
- `/public/helpline` rate-limit key = SHA-256 of IP (IP never stored), via `convex/_lib/network.ts`: cf-connecting-ip,
  else LAST x-forwarded-for entry; never x-real-ip. Probed 2026-11-27: Cloudflare refuses a client-sent cf-connecting-ip
  (error 1000) and replaces x-forwarded-for. Returns `{phone: null}` until the number is set.
- Auth hardening (trustedOrigins, password sign-in) follows `environmentFromSiteUrl(SITE_URL)`: only an exact staging
  host (staging.udvasito.com, localhost) relaxes it; `*.workers.dev` / `*.vercel.app` are NOT staging. TODO with the staging Worker: add the
  preview origin(s) to trustedOrigins + CORS deliberately (or keep previews signed-out only).
- Sentry scrubber is default-deny (every top-level field except STRUCTURAL_FIELDS is scrubbed).
- `ops.setSetting` runs `crossCheck` (waveSizes ≥ waveCount; usageWarnPct < usageCriticalPct). Last-admin guard counts
  OTHER active real admins. `revealPhone` checks VAL-18 with `checkReason` and stores the trimmed reason.
- i18n keys for validation messages: `validation.VAL-xx.<case>` (cases: empty/short/long/chars/invalid/tooOld/range/...).
- Test harness: `convex/test.setup.ts` (`makeT`, `signIn`, `insertProfile`); glob uses array + negations (extglob fails).

## 5. Phase status
- P0 🟦 started 2026-11-27 (user: "no need to tension about the dates"). **PR #1** `p0/foundations` → `staging`
  opened 2026-11-27 (part 1: everything not waiting on accounts/phones). Code review (high) found 10 problems → all
  fixed in the "P0: review fixes" commit (see Resume here). PR NOT merged; waits for the developer's OK.
- P0 build-prompt items: 1–11, 13, 14 ✅ (Home = empty Home; CI ✅). 12 web hosting = Cloudflare Workers (ADR-024): code ✅ (wrangler.jsonc, worker/, public/_headers, serve-dist), Workers ⏳ (nameservers + Workers Builds).
- P0 DoD: Google sign-in ⏳ (client made; secret = user step 3b; then test web + Android dev build; staging + prod);
  language switch ✅ (e2e) / 2 GB phone render ⏳ phones; seed-places + count test ✅; locked-screen push ⏳ (FCM +
  build #1); Lighthouse ≤ 3 s ⏳ (Cloudflare staging); spikes ⏳ (docs/spikes.md).
- Commits: 0273b96 setup · 4da5609 Convex core · 1002f0f i18n · c9f1258 design system/sign-in/Home · c0d79fc Sentry ·
  3ce1db5 web shell/vercel.json · 2d967ce decode-uri patch · f2abb20 CI · 0df45cd/7c44473 places · 8ee3eef hospitals ·
  45908e7 seed-staging + SITE_URL env · 2c1a786 e2e · 7fb8767 docs · a38a7fa Google OAuth notes + spikes.

## 6. Rules I must not forget (short)
- PR workflow: feature branch → PR into `staging`. **Never merge a PR before the code-review + fix phase** (user order).
- Never commit secrets; never put the developer's personal email anywhere external. Secrets never printed.
- Stop & ask: new dependency not in ADRs/specs, prod schema change, rule number/copy/visibility change, skipping a test,
  isolation changes, prod deploy, EAS native build (15/month).
- Every string via t(); exact copy from specs; rule numbers from settings; rules/* pure TS + 100 % tests.

## Resume here (2026-11-27, after the docs commit following 2c1a786)
- P0 item 9 DONE: places dataset (data/sources/places pinned + data/places.json via `npm run places:build`), seed-places
  (loaded on dev deployment wry-tern: 581 places), import-hospitals (header-only data/hospitals.csv), seed-staging
  (232 fake donors on dev), test:e2e (5 tests, Chrome channel, scripts/serve-dist.ts mimics vercel.json), dataset test.
- Environment detection: convex/rules/environment.ts from SITE_URL (dev = http://localhost:8081). Staging is the PROD
  deployment of udvasito-staging, so `--prod` ≠ production. seedSettings no longer takes an environment arg.
- Lessons: `convex run` JSON args must stay < ~20 K chars (Windows); `expo serve` has no SPA fallback; Playwright uses
  installed Chrome (no browser download); stop the old dev server before e2e (port 8081).
- Questions open: Q-004, Q-005 (copy), Q-006, Q-007 offline-file design. Akbar Shah thana: added 2026-12-11.
- Google OAuth client DONE (see §2) except the secret (user). docs/spikes.md written (all 4 wait on accounts/phones).
- 2026-11-27 later: review fixes 205a0f1 (+ changelog 2db9b43), PR comment posted, CI green. Created Convex staging +
  production deployments, Expo project (id in app.config.ts), Google production client; staging/prod env vars set.
- 2026-11-27: PR #1 MERGED into staging (aa6dac5, developer OK). Staging Convex deployed (`npx convex deploy -y`, targets
  outstanding-grasshopper-711 because CONVEX_DEPLOYMENT=dev:wry-tern-774 is in udvasito-staging) + seeded: settings 61
  (staging values, pilotDistrictIds filled), places 581, hospitals 0, practice donors 232.
- Google sign-in TESTED on localhost:8081 → dev: account chooser → consent → /home; reload keeps session; Sign out →
  /sign-in; no console errors. The consent screen says "Sign in to wry-tern-774.eu-west-1.convex.site" — ADR-023 wants
  udvasito.com: TODO with Vercel = rewrite `/api/auth/*` on udvasito.com (and staging.udvasito.com) to the Convex site,
  point Better Auth baseURL + Google redirect URIs there, and fill Branding (name, logo, privacy/terms links).
- Branch p0/part-2 (open): generated api.d.ts (network module), clearer seed-places label, scrubber fix (contexts and
  frame source lines kept in shape — the live Sentry test showed `react_native_context` arriving as "[removed]"
  because SENSITIVE_KEY's `text` matches "con*text*"; Sentry discarded it as invalid data).
- 2026-11-27 (developer: "yes go ahead with all three"): Sentry, Cloudinary, Firebase set up — details in §2.
- 2026-11-27: steps 3c + 6 ✅ (checked); secret files deleted (user OK). **Switched hosting to Cloudflare** (ADR-024):
  `vercel.json` → `wrangler.jsonc` (2 Workers via `env.staging`), `worker/index.ts` (/api/auth/* pass-through to
  CONVEX_SITE_URL, drops cf-*/x-forwarded-*/x-real-ip, redirect manual, logs nothing; else 404), `public/_headers`
  (CSP etc., parser + limits test in scripts/lib/headers-file.ts), serve-dist reads dist/_headers + SPA fallback.
  `wrangler deploy --dry-run` OK for both envs. Wrangler NOT a devDependency: pinned `npx wrangler@4.161.0`.
  All docs switched (CLAUDE.md, ADRs 1.4, roadmap RB-3, specs, PRD, README, spikes S3, brand-kit). Promo videos show
  **www.udvasito.com** (developer checked 2026-11-27 — brand-kit was wrong) → www MUST redirect to udvasito.com.
- 2026-11-27: step 5 ✅ (Expo robot user `github-actions`, role Developer, on org udvasitos-team; its token is the
  GitHub repo secret EXPO_TOKEN — name checked). Namecheap contact verification ✅ (developer). Cloudflare zone
  udvasito.com **ACTIVE** 2026-11-27 ("Your domain is now protected by Cloudflare").
- for_me.md is a LIVE CHECKLIST (developer's wish): top = "👉 Do now", then "✅ Done" (move items there the moment
  the developer says done / I verify), then "⏳ Later". Keep it current in every commit.
- 2026-11-27: PR #2 MERGED (squash 3b95976) after review + fixes + CI green (developer: "merge it once the checks pass").
  Test phone: iQOO Z10 Turbo Pro (Vivo family). Developer: "do the recommendations" for open questions → Q-004 A,
  Q-006 keep all, Q-007 offline file confirmed, Q-005 2/4/7 stay (1/5 in the app, Claude writes 3/6); new Q-008 (P1 on staging
  alongside P0 leftovers), Q-009 (no legal drafts → content:build refuses without them; consent tested by tests only),
  Q-010 (need 2 more phones). Developer: "start working on next phase" → **P1 started, branch `p1/walking-skeleton`**.
- P1 PLAN (build-prompts §2 order, vertical slices, commit `P1: …`, PRs into staging, review + fix before merge):
  rules first (6: eligibility/compatibility/limits, pure + 100 % tests) → 2 sign-in/helpline → 3 onboarding 18+ + ?c=
  → 5 shells (M01/M10/M06/O05/O06/P08/P09) → 1 consent + legal renderer (content waits for DEP-02) → 4 verification
  (in-person now; Telegram when the bots exist) → 7 donor setup/tab → 8 request form + place picker → 9 matching v1 +
  Expo push → 10 inbox → 11 accept/decline → 12 contact exchange → 13 status/close/my requests → 14 30-s helpline →
  15 rate limits. Human: Cloudflare GitHub app (asked in for_me), Telegram bots (RB-5), EAS build (ask), phones, DEP-01/02.
- OLD NEXT (P0 leftovers): (1)+(2) DONE (nameservers switched by me after the developer's sign-in, DNSSEC off; step 5 done).
  (3) PR #2 p0/part-2 → staging: code review DONE (5 findings) + fixes DONE 2026-11-27 (Worker serves the app to crawlers via ASSETS binding + `routeFor`, 404 for missing files, security headers on every Worker response, serve-dist uses the same rule + no crash on broken URLs; IP finding: Better Auth limiter is OFF on Convex — probe 401×5 — noted in worker comment + spikes S3). WAITING: developer says "merge"; (4) Workers Builds (ask before installing the Cloudflare GitHub app) + staging Worker + staging.udvasito.com;
  spike S3 (Better Auth baseURL, Google redirect URIs on udvasito.com); (5) Telegram bot, Gemini key, CONVEX_DEPLOY_KEY
  (staging) for CI; spikes S1, S2, S4; EAS build #1 (ask first). Never merge a PR before review + fixes.
- P1 PROGRESS (branch `p1/walking-skeleton`, pushed; no PR yet — open one into staging when the loop works, then
  review + fix before merge):
  ✅ 6 rules (220845d) · ✅ completeOnboarding + consents.accept + legal header check (6ed94a0) · ✅ 1+3 welcome/consent,
  About you, /privacy /terms, ?c= capture (45f1582, 9fefdd0) · ✅ 5 shells: tab bar (Home, More), More, Settings,
  account-status, update-required, profiles.updateLanguage + LanguageSync (9a6079b) · ✅ 2 sign-in was done in P0.
  ⏭ /download (SCR-P08) moved to the go-live slice: needs the APK release; settings has no size/date fields — decide
  then (GitHub release API vs new settings keys → ask). Home sections join with their features.
  ✅ 4a in-person verification startInPerson/lookupInPerson/confirmInPerson + SCR-O04 + SCR-V06 (37b4e6d) · ✅ 4b
  Telegram start/webhook/handleMessage/acceptMismatch/registerWebhook + SCR-O04 Telegram + mismatch cards (b51c595).
  All verification goes through convex/_lib/verification.ts markPhoneVerified(ctx, profile, via, {verifierId, phone})
  — slice 7 adds the donor `live` recompute THERE. Telegram is hidden in the app until settings.verification.telegram
  && telegramBot ≠ ''. Bot replies: convex/_lib/copy.ts bilingual(key) from en/bn.json (JSON import, bundles fine).
  Dev deployment wry-tern-774 has the code; webhook answers 401 without the secret (checked).
  ✅ 7 donor server: donors.upsert/getMine/setAvailability, places.list (parentId), rules/donor.ts notLiveReasons,
  refreshDonorLive in markPhoneVerified, firstLiveAt (bb6220a) · ✅ 7 donor UI: /donor/setup 4 steps + Donate tab +
  Home donor cards, components BloodGroupPicker/ChoiceGroup/Select/SwitchRow, per-account device draft (cleared on
  finish + sign-out), "use my location once" matched on the device, Q-018 copy (c0df3ae). Checked in Chrome via a
  throwaway app/zzpreview.tsx (deleted): pickers with dev places, search "kot" → Kotwali, every step's errors, Bangla.
  Found + fixed: quick taps lost checklist ticks (stale closure) → setup form updates are functional (f) => ….
  LEFT FOR LATER SLICES: notification prompt after donor setup (slice 9 push), Requests-for-you + badge (slice 10),
  Paused (out of P1), alert settings D05 / hide profile / history (later phases). Matching must re-check
  notLiveReasons per candidate (age + consent drift), not trust the stored live flag alone.
  ✅ 8 request server: rules/request.ts (VAL-04…11, needed-by chips, urgency, slug, clientId), requests.create
  (by_clientId idempotency → {requestId, existing}; another account's clientId → ERR_FORBIDDEN; S-22 open/monthly
  counts by_requester_status + _creationTime ≥ dhakaMonthStart; contactPhoneVerified via visibility.isOwnVerifiedPhone;
  hospital → its own place ids + rounded point; else thana centre), hospitals.search (search_all; '' + districtId →
  by_district list), _lib/places.checkPlaceChain shared with donors (2dfb014) · ✅ 8 request UI: /request/new form path
  (BloodGroupPicker + any/not_sure, whole blood/platelets + dengue tick, Stepper, PlacePicker, needed-by chips + Pick
  date/time, contact pre-filled, More details, Check and post summary, error summary, limit banners), Home hero +
  dengue link, TimeField, useNow, newClientId, useLocateArea moved to features/places (returns point, kept on device
  only — donor setup passes only ids so the draft never holds it). Q-019 copy + decisions. Checked in Chrome via a
  throwaway app/zz-request.tsx (deleted): errors, 3 quick taps = 3 bags (stepper is step-based), district → thana →
  place, Bangla digits/date/time, search cmch → no matches (no hospitals until DEP-01), Post reaches the server (925b2db).
  AFTER POST: goes to /home with Sent until SCR-M03 (/request/[id], slice 13) exists — change it then.
  convex-test creation times only move forward → fake-time tests must start at the earliest time.
  ✅ 9 matching v1 + NTF-01 (3dfcf84) · ✅ push on Android (c24453e) · ✅ 10 inbox/markOpened (c1e3a40) · ✅ 11+12
  accept/decline, slots, contact reveals, SCR-D03/D04 (b55f0b7, 9bdf011) · ✅ 13 getForOwner/listMine/close + SCR-M03/
  M04 + Home cards + useLiveQuery 15 s fallback (406203b, fdea762, 6f32aea) · ✅ 14 volunteerHotline at S-13 →
  fallbackShown + "no donors yet" with _lib/bloodBanks (4743b1c, b0d12c5) · ✅ 15 S-25 sign-up limit (f14ed09).
  ALL 15 SLICES BUILT 2026-11-28 (769 tests). S-22 was already in requests.create; S-23/S-24/S-37 are P2.
  S-25 key = Better Auth session.ipAddress (auth.ts advanced.ipAddress reads cf-connecting-ip first), hashed via
  _lib/network.addressKey; session without an address → not limited. Q-022…Q-025 wait for the developer.
  SCR-M03 body lives in src/features/requests/MyRequestView.tsx (pure, takes `view` + `now`) so previews can render it.
  PR #3 p1/walking-skeleton → staging OPENED 2026-11-28. Code review (high) → 6 findings, ALL FIXED (2b44f89 stale
  health consent → _lib/donors.isLiveNow in matching + accept; 257890f push.unregister in every state; 1ea789c
  hospitals.search by caller area, Q-026; bf92eeb inbox drops hiddenByModerator; ceb89b4 placeText dropped with a
  hospital; e5edd27 pushed alerts 'sent'). Review comment posted on the PR. CI bundle check had failed (671 KB):
  fixed 84c4f7f (556 KB). Team doc Bangla tab: 15 rows added (rev 2).
  2026-11-28 developer: "merge it and yes. Q-022-Q026, your recommendation" → PR #3 MERGED (707a767), Convex staging
  deployed (+ index phoneVerifications.by_external); Workers Builds connected; PR #4 Q-022 expo-clipboard + Q-023
  NTF-09 to confirmed donors on not_needed (body key notifications.NTF-09.body.notNeeded) MERGED (62bdf61; review
  inline, no findings — background review agent died on usage limit); PR #5 wrangler observability off + worker
  comment MERGED (ec71b0f). staging.udvasito.com LIVE, sign-in page renders, no console errors. EAS preview env:
  EXPO_PUBLIC_CONVEX_URL/SITE_URL = staging, SENTRY_DSN, GOOGLE_SERVICES_JSON (APP_ENV comes from eas.json).
  Donor live rule needs phoneVerified → 3-phone run needs the Telegram test bot (for_me 👉 3).
  for_me 👉 4 = helpline number (developer types own number via dashboard → admin/ops:setSetting).
  eas.json development + preview: SENTRY_DISABLE_AUTO_UPLOAD=true (no SENTRY_AUTH_TOKEN; the Gradle source-map upload
  would fail the build). Production profile still uploads → needs SENTRY_AUTH_TOKEN (EAS secret, developer pastes) or
  the same switch before build #3. Developer said "yes build" 2026-11-28 for build #1.
  EAS build #1 (preview, 2d32bf24) ERRORED at "Configure expo-updates": runtime version mismatch — the fingerprint
  hashed the GOOGLE_SERVICES_JSON file secret (../eas-environment-secrets/<hash>), which exists only on EAS. Fix:
  fingerprint.config.js ignorePaths ['../eas-environment-secrets/**'] (proved locally: file present + skip = same hash
  d48c5a7… as no file). Retry = budget row 2 "Reserve — fix a native config mistake from build 1" (roadmap §2.4).
  Removed my duplicate EAS preview var EXPO_PUBLIC_APP_ENV (eas.json profile env already sets it).
  Lesson: decompress EAS log files (gzip) before reading; Node needs C:/ paths, not /c/.
  EAS build #2 (preview, 2c7bb228-48f2-4e3e-a348-e2e6d675ec05, commit f7fce85) FINISHED in 23 min: 0.1.0, versionCode 1,
  runtime d48c5a7b… (= local), channel preview. Builds used this month: 2 of 15 (quota reset date still unknown →
  check expo.dev billing page). Developer installed it on the iQOO Z10 Turbo Pro (2026-11-28): native Google sign-in
  WORKS (spike S3 sign-in ✅ on Android). It then hit ERR_CONSENT_REQUIRED on the root error screen (no legal files →
  no /welcome) → fixed by PR #10 (merged b208995, legal draft + ErrorBoundary fonts, self-review fixed 3 wrong claims)
  + EAS Update group 099926ee-a438-42ab-bd9f-383523efc89f on branch/channel `preview` (android, runtime d48c5a7…,
  checked: bundle has outstanding-grasshopper-711, no dev/prod URL, no sample number). Then PR #11 (update bar,
  merged 5cc506a) + EAS Update group b10ed724-6eb0-4023-85a4-bbe5cf1af1ee (same runtime; the only localhost:8081 in
  the bundle is Expo's font asset path, harmless) — the phone needs ONE more close/open-twice, after that the bar
  shows. After an `eas update`, dist/ holds the Android export: run build:web before test:e2e. EAS UPDATE RECIPE: (0) add the
  release's entry to public/whats-new.json and merge to staging FIRST (Cloudflare serves the notes), then move
  app/zz-preview.tsx AND .env.local (dev Convex URL) to the scratchpad hold, then
  `EXPO_PUBLIC_APP_ENV=staging npx eas-cli@latest update --channel preview --environment preview --platform android
  --message "…" --non-interactive`, move both back (eas.json profile env is NOT applied to updates). Waiting: developer
  reopens the app twice → welcome → profile (for_me 👉 6). Team doc To-do tab bookmark rev 13 (book the
  law teacher's first read; 5 points to check). Q-027 (backup keep time) open. Push on the phone still untested. The phone screenshot `issue 1.jpg` sits untracked in the repo
  root — never commit it.
  NEXT (was): ask the developer for EAS build #1 (preview APK, 1 of 15/month); Telegram bot wiring when the token is in;
  then the 3-phone DoD run; Sentry DSN as a Cloudflare build var (public value) when the dashboard tab works.
- P2 (2026-11-28) branch `p2/matching-engine`, **PR #12 → staging** (https://github.com/udvasitobd/udvasito-main/pull/12).
  ALL P2 FEATURES BUILT, 8 slices: 057e4f0 ranking · b107252 waves 2–3 + final-wave groups + escalate · efdf8e7 still
  coming / withdraw / not responding · 0cc5136 need more / needed-by / auto-close / reopen · b927b14 SCR-M09 donation
  confirmation + rest period · 84c1a4c availability pause + hourly cron · e214032 report & block + automatic freezes +
  read-only G6 · f3630a3 S-23/S-24. 76 test files / 951 tests. Decisions Q-029…Q-036 (standing instruction, all
  logged). whats-new.json entry id 2 added for P2. Code review (high) DONE: 9 findings → 7 fixed in c6b7ef2 (blocks
  free places + blocked standby never promoted; reopen resets fallbackShown + new optional requests.liveSince for
  stale escalations / NTF-07 minutes; notifications.by_recipient_template for pendingOutcomes; LOAD_SPREAD_DAYS),
  2 kept as decided in Q-033 (rest period after a changed answer; no-show counted from the first event). Q-037
  logged; summary comment posted on PR #12. **MERGED 2026-11-28** (developer "merge", squash 9ad268b on staging);
  staging Convex deployed (3 new indexes, nothing deleted); EAS update group 87e1fd21-bd38-4a0b-974d-f1cd8ea6c4d6
  (preview channel, runtime d48c5a7b…, bundle checked: staging URL only, no sample number). Test phones (Q-010 ✅):
  iQOO Z10 Turbo Pro (team Gmail, family), POCO M2 + Redmi Note 12 (donors); no 2 GB phone (Q-038, developer).
  Three-phone script = for_me 👉 8 (90c9dfb). WAITING: the run. Donors need verified phones → in person by the team
  account, which must be super-admin on staging: my `npx convex run --prod admin/bootstrap:bootstrapSuperAdmin` was
  DENIED by the auto-mode classifier → the developer runs it from the dashboard (for_me 👉 8 A1). Don't retry it.
  P2 facts to remember: blocks work both ways (`_lib/blocks.ts`); frozen viewers get no numbers (`mayShowNumber` in
  visibility.ts); NTF-07 (matching.escalate) and NTF-17 (reports.create) open /home until admin/volunteer screens exist
  → P3/admin phase MUST change those urls. S-23 held-back donors show as donor_calls in getForOwner (computed from the
  missing reveal, not stored). S-24 flag lives in grantReveal → P3 staff reveal functions get it for free; F-705 may
  want a hard stop too (Q-036). New index contactReveals.by_viewer. `blocks.remove` has no UI (no blocked list in specs).
- TEAM TO-DO DOC (Claude Docs, made 2026-11-27): https://claude.ai/artifact/PJT9GL12qaHMyQ63Tw2L6v — project
  b498ce34-9880-4845-8fc5-54431dd450cb; tab "To-do" 1e0a4b77-629a (body 8e30bb71-e1ec), tab "Bangla to check"
  fc1b86ea-accf (body 054015cc-eff6, table mnm1hfaezn3.358: Screen | English | Claude's Bangla | Your fix | Key;
  81 rows after 2026-11-28 — Q-020/Q-021 lines, date-fns wording, proposed Q-023 line; bookmark rev 2). Edit it ONLY via the
  Claude Docs connector (load the docs skill, then read with sinceRev before writing — the team edits it). When a job is
  handed over, tick it there + Status dropdown in the "Before the first campus drive" table. Read "Your fix" cells
  and copy fixes into specs/en/bn (then copy:extract). Since 2026-12-11 the developer does every
  job outside the code too; Claude drafts as much of it as it can. No member numbers in any text.
  TODO for me from the doc: internal.admin.ops op to create/activate campaigns (none exists; the developer sends codes).
- convex-test: the fake clock moves 1 ms per write → compare with returned expiresAt / loose bounds, not exact NOW.
  Stub fetch with vi.stubGlobal('fetch', …) and set process.env in beforeEach; t.fetch('/path') hits http.ts routes.
- Telegram bot go-live (human + me): developer makes the bot in BotFather (staging bot first) and pastes the token as
  TELEGRAM_BOT_TOKEN in the Convex dashboard; I generate TELEGRAM_WEBHOOK_SECRET and pipe it in unprinted
  (node crypto → `npx convex env set` via stdin); then `npx convex run telegram:registerWebhook`; then set
  settings.verification {telegram: true, telegramBot: '<name>'} via internal.admin.ops.setSetting.
- Legal files: DRAFT IN THE REPO since 2026-11-28 (developer: "write the legal texts by yourselfs, a law teacher will
  review that before final publish" → Q-009 update). src/content/legal/{privacy,terms}.{en,bn}.md, version
  2026-11-28-pilot, effective 2026-11-28; written ONLY from what the code/specs really do (specs §5, PRD §3.3/§5.9/§6).
  /src/content/legal/ is NO LONGER in .git/info/exclude. Production is blocked until the law teacher's read (DEP-02a,
  roadmap go-live step 0) — then set `reviewedBy` in the front matter. Any change to what we collect/keep/show
  (new field, retention, a provider) MUST update these 4 files in the same PR; a meaning change needs a new
  version = settings.consentVersion (everyone re-consents). The notice PROMISES things not built yet: retention crons
  (PRD §5.9: 30-day request scrub, slip photo 7 days, reveals/audit/consents 12 months, AI logs 30 days, push tokens 60
  days) and F-603 data rights (copy/delete within 30 days) → must exist before the public launch (T0).
  Legal text adds ~18 KB gzip to the web shell (574/600 KB on 2026-11-28) → lazy-load it if the budget gets tight.
- Root ErrorBoundary renders OUTSIDE RootLayout's providers → it now reads font state itself (src/lib/fonts.ts
  appFontsLoaded via expo-font isLoaded). Without it the iQOO system font mis-measured bold text ("Try again" off-centre).
- UPDATE BAR (CMP-UpdateBanner, specs §1.3.5, Q-028, 2026-11-28): every release people will notice ADDS an entry to
  public/whats-new.json (id = previous + 1, date, en + bn with the same number of lines; whatsNew.test.ts checks it)
  AND raises `CURRENT_RELEASE_ID` in src/lib/updateStore.ts to that id in the same commit (a number since 2026-12-01 so
  the notes stay out of the start-up shell; updateStore.test.ts fails until they match).
  Web: bar when the live /whats-new.json id > the bundled id (checked on open + visibilitychange + focus; Update now =
  reload). Android: bar when expo-updates finds an update (ON_LOAD at start + AppState 'active'; Update now = fetch if
  needed + reloadAsync with a white reload screen) or latestAppVersion > app version with apkUrl set (opens apkUrl).
  Android reads notes from SITE_URL/whats-new.json (src/lib/links.ts: staging.udvasito.com unless APP_ENV=production)
  only once an offer exists. Forgot the entry → Android bar without "What's new", web no bar. Files: src/lib/whatsNew.ts
  (pure), updateStore.ts (useSyncExternalStore — no zustand/zod in the web shell), updates.ts (web) /
  updates.native.ts, components/UpdateBanner.tsx (rendered by Screen under OfflineBanner; UpdateWatcher in the root
  layout). Checked in Chrome on a local build (bar, What's new EN/BN, Later) and by e2e (8 tests: bar + axe + Escape
  + Later with a mocked newer /whats-new.json; no bar at the same version). The Android bar can only show from the
  update AFTER the one that brings it. test:e2e is NOT in CI and runs against dist/ — rebuild (build:web) before it;
  it now expects the consent gate (/ → /welcome) first. Known (not fixed): the web Dialog's focus trap focuses the
  aria-hidden backdrop Pressable first (react-native-web focuses even tabindex=-1); Escape works once open.
- Local checks without signing in: temporary re-export routes (e.g. app/zzpreview/…) + `npx tsx scripts/serve-dist.ts`
  (8081). serve-dist forbids iframes; for a 390 px view use a frame-friendly server from the scratchpad. `pkill` does
  NOT exist in Git Bash here — stop node servers with PowerShell Stop-Process (match the command line).
- Unit tests (vitest "unit" project) resolve @/ and @convex/ aliases (vitest.config.mts).
- BUNDLE: Metro does NOT tree-shake. A bare `zod` import ships all locales (~100 KB gzip), bare `date-fns` ships all
  ~300 functions. Lint now forbids zod in convex/rules (except settings.ts) and bare 'date-fns' in app code. To see
  what is in the shell: `npx expo export --platform web --source-maps --output-dir <scratch>` then decode the map
  (per-source byte count script was in the scratchpad as sizes.py — VLQ decode of `mappings`). bundle:check fails
  locally when app/zz-preview.tsx has a sample +880 number: move it aside before checking.
- House style = prettier --single-quote --print-width 120 (no config file); run it on new files before the check.
- Chrome screenshots can time out when the window is hidden: use read_page / javascript_tool to check the DOM.
- Previews: app/zz* and src/content/legal/ are in .git/info/exclude (can never be committed). The Chrome window is
  maximised, so resize_window does nothing: replace the page body with 360 px iframes via javascript_tool instead.
  Run the dev server WITHOUT CI=1 when adding files (CI mode has no file watching → "Unable to resolve").
- Typed routes: after adding a route file run `CI=1 npx expo start --web --port 8099` ~25 s to regenerate
  .expo/types/router.d.ts, otherwise tsc rejects the new href.
- Copy rule (developer, Q-014): specs English-only → write the plain Bangla translation; don't ask.
