# questions.md — open questions for the developer and the team

Format: ID · date · phase · question · options · recommendation · status.
Reply in the chat with the ID and your choice (e.g. "Q-001: A"). Claude records the answer here.

---

### Q-001 · 2026-11-27 · P0 · Schedule: the build starts 4 days late
The roadmap planned P0 for Mon 23 – Wed 25 Nov and the pilot go-live (end of P1) for **Sat 28 Nov**. Today is Fri 27 Nov
and P0 has just started.
- **A.** Shift every phase by 4 days (P0 → Fri 27 – Sun 29 Nov, pilot go-live → **Wed 2 Dec**, release APK v1.0.0 →
  Sat 12 Dec, P7 ends Thu 17 Dec). Nothing is cut yet.
- **B.** Keep the judging date fixed and take cuts from roadmap §9 from the top as phases slip.
- **C.** Compress P0 + P1 into 4 days and keep all later dates.

**Recommendation: A** for the pilot (safety first: never rush the emergency path), and apply **B** only if the judging
date cannot move. Needs: the real judging date from the team.
**Answer (2026-11-27, developer):** "just keep working, no need to worry about the dates." → dates are guidance; no schedule cuts. Recorded in roadmap change log 1.2.
Status: ✅ answered

### Q-002 · 2026-11-27 · P0 · Use the new domain udvasito.com?
The developer bought **udvasito.com** (Namecheap, the only paid item). All documents, copy strings and the promo film use
`udvasito.vercel.app`.
- **A.** Pilot stays on `udvasito.vercel.app` (as documented). Add udvasito.com later with an ADR.
- **B.** Connect udvasito.com to Vercel now (free on Hobby) as the main address; keep `udvasito.vercel.app` working as a
  redirect. Write ADR-023, update copy strings that show the address, and use `udvasito.com` for the Google sign-in screen
  (this also answers spike S3 better: Google shows our own name).
- **C.** Use udvasito.com only for the landing page / APK download; the app stays on vercel.app.

**Recommendation: B** — a real domain builds trust with families and judges, costs nothing extra on Vercel, and makes
the Google sign-in screen show our own address. Needs team approval because it changes copy and an accepted decision.
**Answer (2026-11-27, developer): B — use the new domain everywhere.** Written as ADR-023; all docs switched to `udvasito.com`; staging web = `staging.udvasito.com`. *(2026-11-27 later: hosting moved from Vercel to Cloudflare — ADR-024; `udvasito.vercel.app` was never created.)*
Status: ✅ answered

### Q-003 · 2026-11-27 · P0 · Android notification channel names disagree
`specs.md` §1.2.1 says one channel **`blood-requests`** (importance MAX, lock-screen PUBLIC). §6.8 says
**`urgent-requests`** (high) for NTF-01/02/07/08/16 and **`updates`** (default) for the rest.
- **A.** `blood-requests` (MAX) for the urgent templates + `updates` (default) for the rest — §1.2.1 is the newer text
  (v1.1 issue-check fix) and renamed `urgent-requests`.
- **B.** Use §6.8 names exactly.

**Recommendation: A.** Channels are created in JavaScript at first launch (no native rebuild needed to change them later,
but a renamed channel loses the user's per-channel settings, so we fix it now).
**Answer (2026-11-27, developer): "you decide" → A.** specs §6.8 updated to match §1.2.1 (specs change log 1.3).
Status: ✅ answered

### Q-004 · 2026-11-27 · P0 · When is the `profiles` row created?
The P0 Definition of Done says Google sign-in creates "a `profiles` row". The schema makes `name`, `dateOfBirth` and
`phone` required, and those are asked only in onboarding (SCR-O03, P1).
- **A.** P0 sign-in creates only the Better Auth user; `profiles.me` answers "needs onboarding"; the row is created by
  `profiles.completeOnboarding` in P1 (no placeholder values).
- **B.** Create a row at sign-in with empty name/DOB/phone (needs the schema to make them optional — a later required →
  optional change on live data).

**Recommendation: A** — no half-filled rows, schema stays strict. The DoD item is then checked as "a Better Auth user is
created and `profiles.me` returns needs-onboarding" in P0 and "a `profiles` row" in P1.
Also decided with it: `minimumAppVersion` / `latestAppVersion` are seeded as **0.1.0** (the default 1.0.0 would block
the pilot APK v0.1.0); `fallbackContactPhone` is seeded empty until the super-admin sets it through `internal.admin.ops`.
**Answer (2026-11-27, developer): "do the recommendations"** → A confirmed.
Status: ✅ answered

### Q-005 · 2026-11-27 · P0 · Copy missing from specs (not invented — waiting for text)
These strings are needed but specs has no exact English + Bangla text. Until they arrive the code uses only existing keys:
1. **Bangla tab labels** (specs §1.4.1 gives English only). Tabs come in P1; P0 uses a plain stack.
2. **Not-found page button** — now uses `common.back` ("Back"); a "Go to Home" label would need new copy.
3. **Web skip link** ("Skip to main content") — WCAG 2.4.1; not shown yet.
4. **Language switch accessible name** — reuses `welcome.chooseLanguage`. OK?
5. **Account-status actions** (SCR-O06) are in English only: "View my request · Call helpline", "Contact us (email)",
   "Cancel deletion" — need Bangla (P1).
6. **`common.offline`** says "({{count}} waiting)" even when nothing is waiting — needs a variant without the count, e.g.
   EN "You're offline. We'll send your changes when you're back online." + BN text.
7. **Language names in the toggle** — specs §1.3.5 shows the toggle as "বাংলা / EN" but gives no key, and the welcome
   screen's large buttons need the full name "English". They are written once in `LanguageToggle.tsx` (each name in
   its own script, identical in both languages), not in en.json / bn.json. OK, or should specs give them keys
   (e.g. `language.bn`, `language.en`, `language.enShort`)?

**Recommendation:** member 3 (Bangla content) writes 1, 3, 5 and the no-count variant of 6 in both languages; 2 and 4 stay as
they are; 7 stays as it is unless the team wants keys. Then `npm run copy:extract` picks them up from specs.
**Answer (2026-11-27, developer): "do the recommendations"** → 2, 4 and 7 stay as they are; member 3 writes 1, 3, 5 and the no-count variant of 6 (team job in for_me.md).
**Update (2026-12-11):** Claude writes the rest itself, in standard Bangla (Q-014 rule), and the developer reads it in the
“Bangla to check” list. 1 and 5 are already in the app.
**Done (2026-12-11):** 3 — `common.skipToContent` "Skip to main content" / "মূল বিষয়বস্তুতে যান"; the header and the main area are
landmarks on every page. 6 — `common.offlineNoneWaiting`, shown when nothing waits. Found on the way and fixed: five links
did nothing on the Enter key (one was Home's dengue link), and Space didn't tick checkboxes, choices and switches.
Status: ✅

### Q-006 · 2026-11-27 · P0 · Small additions made to the specs contracts (please confirm)
1. `public.appConfig` (specs §6.1) also returns **`helplineAvailable: boolean`** (true when `fallbackContactPhone` is
   set). Helpline buttons are hidden while no number exists, instead of showing a button that cannot work (§1.9). The
   number itself is still fetched only on tap (D-R3).
2. **Practice sign-in** is not shown on the sign-in screen until the practice area is built (P5, D-R4) — an unfinished
   feature is invisible (§1.9).
3. **Security fix without an SDK change:** `npm audit` flagged `decode-uri-component` ≤ 0.5.0 (high, DoS) inside
   expo-router's `query-string`. `package.json` overrides it to 0.5.1, and a 2-line shim (`src/vendor/`) lets Metro load
   the new ESM-only build. URL parsing was tested (`%2F`, Bangla, malformed escapes). Remove both when Expo ships the fix.
4. **`seedSettings` picks staging or production values from the deployment's `SITE_URL`**, not from `--prod`
   (staging is the prod deployment of `udvasito-staging`, so the flag cannot tell them apart). Unknown → it stops.

**Recommendation:** keep all four.
**Answer (2026-11-27, developer): "do the recommendations"** → all four kept.
Status: ✅ answered

### Q-007 · 2026-11-27 · P0 · Places dataset: which files, and permission to download them
ADR-013 candidates checked (licence first):
- `bangladesh-geo-data` repos on GitHub: **no licence** → cannot be used.
- `nuhil/bangladesh-geocode` (MIT; data from BBS / UN OCHA COD-AB, CC BY-IGO): 8 divisions, 64 districts, 495 upazilas with
  English + Bangla names, centres and BBS codes. Its published upazila list has **no Chattogram metropolitan thanas**; its
  `pipeline/sources/bbs_admin3_points.csv` has them in English with BBS codes and centres, but no Bangla names.
- `mdtanjilhasan/bd-geocode-with-lat-long` (MIT, 2020): has the Chattogram thanas with English **and** Bangla names and centres
  (some rows elsewhere have no coordinates). Its spellings differ from BBS (e.g. "Potenga" / "Patenga").

**Recommendation:** divisions, districts and upazilas from nuhil (BBS codes as `code`); metropolitan thanas = BBS admin-3
codes, English names and centres, plus Bangla names from bd-geocode-with-lat-long with the "থানা" suffix removed; member 2
checks the thana list and spellings against the CMP official list (roadmap §5.2). Attribution in `docs/data-licences.md`
and on the About page.
Files to download (≈ 229 KB in total, committed under `data/sources/places/` with their licences):
nuhil/bangladesh-geocode@master — `divisions/divisions.json` (1.4 KB), `districts/districts.json` (11 KB),
`upazilas/upazilas.json` (90 KB), `pipeline/sources/bbs_admin3_points.csv` (37 KB), `pipeline/sources/manifest.json` (1.3 KB),
`LICENSE` (1 KB); mdtanjilhasan/bd-geocode-with-lat-long@master — `all-in-one/db_geocode.json` (86 KB), `LICENSE` (1 KB).

**Decision made with it (please confirm):** `src/data/places.min.json` is keyed by place `code`, not Convex `_id` (ids
differ between staging and production, but one app bundle serves both). In P1 the app maps code → `_id` from the places
it fetched; that needs `code` added to the `places.list` result (additive change to specs §6). The offline file holds no
phone numbers or addresses (`hospitals.bloodBanksNear` is member-only).
**Answer (2026-11-27, developer): "yes"** → files downloaded at pinned commits into `data/sources/places/`, built with
`scripts/build-places.ts`; licences in `docs/data-licences.md`. Akbar Shah thana has no centre in any source and is left out
until member 2 adds one. The code-keyed offline file still needs the team's confirmation.
Status: ✅ answered (offline-file design confirmed 2026-11-27: "do the recommendations")

### Q-008 · 2026-11-27 · P1 · P0 is not finished and the P1 go-live date (Sat 28 Nov 14:00) has passed
Still open in P0: Android development build #1, Google sign-in on Android and on production, a push to a locked phone,
Lighthouse ≤ 3 s, spikes S1–S4. They wait on human steps (Cloudflare ↔ GitHub, Telegram bot, Gemini key, phones,
an EAS build).
- **A.** Build P1 now on staging; finish the P0 items alongside as the human steps arrive; go live on production only
  when the P1 Definition of Done passes and DEP-01/DEP-02 exist. Claude asks before every production deploy.
- **B.** Stop P1 until P0 is fully done.

**Recommendation: A** (follows Q-001 "just keep working").
**Answer (2026-11-27, developer): "do the recommendations"** → A.
Status: ✅ answered

### Q-009 · 2026-11-27 · P1 · The privacy notice and terms (DEP-02) do not exist yet
The consent screen (SCR-O01, gate G3) links to `/privacy` and `/terms`, rendered from `src/content/legal/*.md` (roadmap
§5.4). Claude may not write legal text, and a placeholder page or a dead link is not allowed (specs §1.9).
- **A.** Build the consent screen, `consents.accept`, G3 and the legal-page renderer now. `npm run content:build` refuses
  to build without all four legal files, so nothing ships without the real draft. Until member 4 delivers it, the flow
  is tested with automated tests only; real people (and the team on staging) see the consent screen once the draft is in.
- **B.** Ship the consent screen without links until the draft arrives (consent without the notice — not valid).

**Recommendation: A**; member 4's draft (EN + BN) is the most urgent team job.
**Answer (2026-11-27, developer): "do the recommendations"** → A.
**How it is built:** with **no** legal files the build works but `/welcome`, `/onboarding`, `/privacy` and `/terms`
do not exist (gates never send anyone there, the addresses show "not found"); with **some but not all four**, or a
wrong `version`/`effective` header, `npm run content:build` stops and leaves the legal pages out.
**Update (2026-11-28, developer):** *"write the legal texts by yourselfs, a law teacher will review that before final
publish"* → this replaces "Claude may not write legal text" for DEP-02. Claude wrote the **draft** privacy notice and
terms in English and Bangla (`src/content/legal/{privacy,terms}.{en,bn}.md`, version `2026-11-28-pilot`). It is based
only on what the app really collects and does (specs §5, PRD §3.3, §5.9, §6). Member 4 arranges the law teacher's first
read (DEP-02a). That read and its fixes are required **before anything goes to production** (roadmap P1 go-live step 0).
The full review (DEP-02b) then becomes the final version, a new `consentVersion`, and everyone re-consents once.
Status: ✅ draft in (staging) · ✅ law teacher's read 2026-12-21, no changes (Q-104)

### Q-010 · 2026-11-27 · P1 · Test phones: one named so far
Named: **iQOO Z10 Turbo Pro** (Vivo family; Android version not given). P0 needs a cheap 2 GB phone (Bangla rendering)
and a Xiaomi/Redmi (spike S2); the P1 Definition of Done needs **three phones** (requester + two donors).
**Recommendation:** the team lends two more Android phones — ideally one cheap 2 GB phone and one Xiaomi/Redmi. The iQOO
covers the Vivo battery-settings guide (SCR-M08 "Vivo").
**Answer (2026-11-27, developer): "do the recommendations"** → borrow two phones (team job in for_me.md).
**2026-11-28, developer:** the two more phones are a **POCO M2** and a **Redmi Note 12** (both Xiaomi family, so they
also cover spike S2). No 2 GB phone — see Q-038. Status: ✅ answered


### Q-011 · 2026-11-27 · P1 · A date picker for date of birth, last donation and "pick date & time"
SCR-O03 (date of birth), SCR-D02 (last donation) and CMP-NeededByPicker ("Pick date & time") need a date picker, but
no picker library is named in ADRs/specs, and specs has no copy for "Day / Month / Year" boxes.
- **A.** Add `@react-native-community/datetimepicker` (MIT, free, Expo's recommended picker). Android shows the phone's
  own calendar (already in the phone's language); the web uses the browser's own date box. No new copy needed. Needs a
  native build, but build #1 has not been made yet, so it costs no extra build.
- **B.** No new library: three typed boxes (day / month / year). Needs 3 new copy strings (EN + BN) reviewed by member 3.

**Recommendation: A.**
**Answer (2026-11-27, developer):** A — the phone's own calendar (`@react-native-community/datetimepicker`, ADR-025).
Status: ✅ answered

### Q-012 · 2026-11-27 · P1 · The "version + effective date" line on the privacy and terms pages
SCR-P06/P07 say the pages show the version and effective date at the top, but specs has no copy for that line.
- **A.** Add `legal.version` = "Version {{version}} · in effect from {{date}}" / "সংস্করণ {{version}} · কার্যকর {{date}} থেকে"
  (member 3 reviews the Bangla).
- **B.** Member 4 writes the version and date as the first line of each legal text; the app adds nothing.

**Recommendation: A** (the line always matches the file header, so it can never be out of date).
**Answer (2026-11-27, developer):** A — `legal.version` added to specs SCR-P06/P07 (member 3 reviews the Bangla).
Status: ✅ answered

### Q-013 · 2026-11-27 · P1 · What is kept for someone under 18
SCR-O03 marks an under-18 account `underage_blocked`. Specs does not say which details are kept. A child cannot give
consent (PDPO 2025), so keeping their name and mobile number has no purpose.
- **A.** Keep only the date of birth (the reason for the block) and the status; no name, no number, no consent row.
- **B.** Keep the name and number like any other account.

**Recommendation: A** — built this way (`profiles.completeOnboarding`); easy to change before go-live if the team prefers B.
**Answer (2026-11-27, developer):** A — keep only the date of birth.
Status: ✅ answered

### Q-014 · 2026-11-27 · P1 · Missing words for the tab bar, More, Settings, account-status buttons and /download
specs §1.4.1, SCR-M10, SCR-M06, SCR-O06 and SCR-P08 name these labels in English only (or not at all); there is no
Bangla and no copy key. Draft (keys follow the specs' style; member 3 reviews the Bangla like all other copy):

| Key | English | বাংলা |
|---|---|---|
| `tabs.home` | Home | হোম |
| `tabs.requests` | Requests | অনুরোধ |
| `tabs.donate` | Donate | রক্ত দিন |
| `tabs.volunteer` | Volunteer | স্বেচ্ছাসেবক |
| `tabs.admin` | Admin | অ্যাডমিন |
| `tabs.more` | More | আরও |
| `more.learn` | Learn about donating | রক্তদান সম্পর্কে জানুন |
| `more.dengue` | Dengue & platelets | ডেঙ্গু ও প্লাটিলেট |
| `more.applyVolunteer` | Apply to volunteer | স্বেচ্ছাসেবক হতে আবেদন করুন |
| `more.about` | About UDVASITO | উদ্ভাসিত সম্পর্কে |
| `more.download` | Download / install app | অ্যাপ ডাউনলোড / ইনস্টল করুন |
| `settings.language` | Language | ভাষা |
| `settings.privacy` | Privacy notice | গোপনীয়তা নীতি |
| `accountStatus.viewRequest` | View my request | আমার অনুরোধ দেখুন |
| `accountStatus.contactUs` | Contact us by email | আমাদের ইমেইল করুন |
| `accountStatus.cancelDeletion` | Cancel deletion | মুছে ফেলা বাতিল করুন |
| `download.title` | Get the UDVASITO app | উদ্ভাসিত অ্যাপ নিন |
| `download.android` | Android | অ্যান্ড্রয়েড |
| `download.apk` | Download for Android | অ্যান্ড্রয়েডের জন্য ডাউনলোড করুন |
| `download.apkMeta` | Version {{version}} · {{size}} · {{date}} | সংস্করণ {{version}} · {{size}} · {{date}} |
| `download.step1` | Tap the button and open the file when the download finishes. | বোতামে ট্যাপ করুন, ডাউনলোড শেষ হলে ফাইলটি খুলুন। |
| `download.step2` | If your phone asks, allow installs from this source (your browser or Files app). | ফোন জিজ্ঞেস করলে এই উৎস থেকে ইনস্টলের অনুমতি দিন (আপনার ব্রাউজার বা ফাইলস অ্যাপ)। |
| `download.step3` | Tap Install. | Install চাপুন। |
| `download.step4` | Open UDVASITO and allow notifications, so blood requests reach you. | উদ্ভাসিত খুলুন এবং নোটিফিকেশনের অনুমতি দিন, যাতে রক্তের অনুরোধ আপনার কাছে পৌঁছায়। |
| `download.checksum` | SHA-256 checksum (to check the file is genuine) | SHA-256 চেকসাম (ফাইলটি আসল কি না যাচাই করতে) |
| `download.iphone` | iPhone | আইফোন |
| `download.iphoneStep1` | Open udvasito.com in Safari. | Safari-তে udvasito.com খুলুন। |
| `download.iphoneStep2` | Tap Share, then "Add to Home Screen". | Share চাপুন, তারপর "Add to Home Screen"। |
| `download.iphoneStep3` | Open UDVASITO from your Home Screen. | হোম স্ক্রিন থেকে উদ্ভাসিত খুলুন। |
| `download.computer` | Computer | কম্পিউটার |
| `download.install` | Install the web app | ওয়েব অ্যাপ ইনস্টল করুন |

Existing keys are reused where they already say the same thing: Settings → `settings.title`, Sign out →
`settings.signOut`, Terms → `welcome.terms`, Call helpline → `request.fallbackTitle`, "Or use the web app" →
`update.useWeb`, the iPhone alerts note → `alertGuide.ios`. The iPhone guide uses icons instead of the illustrations
specs mentions (none exist yet). Rows and tabs for features not built yet stay hidden (specs §1.9).
- **A.** Use this draft now; member 3 reviews the Bangla before the first campus drive.
- **B.** Wait for member 3 to write the copy first (the shells wait too).

**Recommendation: A.**
**Answer (2026-11-27, developer):** "use the default Bangla translation of English everywhere" → A, and a standing rule:
where specs gives English only, the Bangla is the plain standard translation of that English (no question needed).
Member 3 may still polish it in review.
Status: ✅ answered

### Q-015 · 2026-11-27 · P1 · Phone verification: one verified account per number, and what the daily limit counts
Specs gives `ERR_PHONE_IN_USE` ("already verified on another account") only on `acceptMismatch`, and says
`inPersonVerificationsPerDay` limits `confirmInPerson` without saying which outcomes count.
- **A.** Every way a number becomes verified (in person, Telegram, WhatsApp) refuses a number that is already verified
  on another account **in the same area** (real or practice — practice accounts use real numbers, D-R4). The daily limit
  counts **successful** in-person verifications only; "It doesn't match" verifies nothing and is always allowed (still
  audit-logged). The SCR-V06 footer "{{n}} of {{max}}" shows the same count.
- **B.** Check only on `acceptMismatch`, as written; count every confirmation.

**Recommendation: A** — otherwise one number could verify any number of accounts, which is what the error exists to
stop; and a limit on "no match" answers would only block honest volunteers.
**Applied:** A (standing instruction "do the recommendations"); tell me if you want B.
Status: 🟦 applied, waiting for review

### Q-016 · 2026-11-27 · P1 · What the member sees when an in-person check says "It doesn't match"
SCR-O04 has copy for a Telegram mismatch, but none for the member's screen after a volunteer taps "It doesn't match"
(the volunteer sees `verifyInPerson.failed`).
- **A.** Add `verify.inPersonFailed` — "The volunteer couldn't match your number. Check the number you entered, then
  get a new code." / "স্বেচ্ছাসেবক আপনার নম্বর মেলাতে পারেননি। আপনার দেওয়া নম্বরটি দেখে নিন, তারপর নতুন কোড নিন।"
- **B.** No message: the code card closes and the "Verify in person" button comes back (the volunteer tells the person
  face to face).

**Recommendation: A.** Until answered the screen does **B** (no new copy is invented).
Status: ⬜ open

### Q-017 · 2026-11-27 · P1 · Telegram bot: what it says, and the edge cases specs leaves open
Specs (§6.5) gives the webhook ("upsert verification") and the app-side copy, but not the bot's own messages or what
happens when the shared contact is odd. The Telegram flow is built as follows (specs §6.5 has a new copy table):
- **Bot replies** (English line, then Bangla): `telegramBot.share` "Share my phone number" (the button label — the same
  words `verify.telegramSteps` already quotes), `telegramBot.verified` "✅ Verified — go back to UDVASITO",
  `telegramBot.ownNumber` "Please share your own number.". Late or unknown links reuse `verify.expired`.
- **Someone else's contact** (a forwarded card) → `telegramBot.ownNumber`; nothing changes.
- **Not a Bangladeshi mobile** (e.g. a foreign Telegram number) → `validation.VAL-03.invalid`; the link stays open so
  the person can verify in person instead.
- **Number already verified on another account** (Q-015) → `errors.ERR_PHONE_IN_USE`; nothing changes.
- **A link opened from a second Telegram account** → `verify.expired`; a link belongs to the first account that opens it.
- **Different number than the one typed** → the bot still says "Verified — go back"; the app then asks
  `verify.mismatch` with `verify.useVerified` / Cancel (specs SCR-O04).

**Recommendation:** keep as built — every case is safe (nothing is verified unless it is the person's own Bangladeshi
number, not used elsewhere), and the new English lines are short enough for member 3 to review with the Bangla.
**Applied:** as above (standing instruction "do the recommendations"); member 3 to review the three new bot lines.
Status: 🟦 applied, waiting for review

### Q-018 · 2026-11-27 · P1 · Words for donor setup and the Donate tab that specs names in English only
SCR-D02 names the gender options, the place pickers, "I don't know my group" and the last-donation fields in English
only, with no keys; SCR-D01 needs a label for the availability control and a way back into setup (to add the blood
group later, as `donor.setup.unknownGroup` promises). Following the standing rule (Q-014: "use the default Bangla
translation"), specs SCR-D02 now has a copy table with 18 keys (`donor.setup.dontKnowGroup` … `common.noMatches`).
Also decided while building (no copy involved):
- The health-data consent version is the current legal version (`settings.consentVersion`); a new version makes the
  donor not live until they accept it again (`donor.notLive.consent`), like the main consent (X08).
- "Paused until" is hidden in P1 (roadmap: availability pause is out of scope); Available / Not available work.

**Recommendation:** keep as built; member 3 reviews the 18 Bangla lines.
**Applied:** as above (standing instruction "do the recommendations").
Status: 🟦 applied, waiting for review

### Q-019 · 2026-11-27 · P1 · Request form (SCR-M02 form path): words and rules specs leaves open
SCR-M02 names the units stepper buttons in English only and has no words for the place-name field, distances, the
"Pick date & time" fields, an empty "needed by", or the monthly-limit banner (whose `{{phone}}` is fetched only on
tap, D-R3). Following the standing rule (Q-014), specs SCR-M02 now has a copy table with 13 keys
(`request.unitsIncrease` … `validation.VAL-08.empty`). Also decided while building:
- **Numbers kept as constants, not settings:** "Now" = within 2 h, "Tomorrow" = 12:00, 1–10 bags, 5 minutes of grace
  and 30 days ahead (VAL-08), and the text lengths. They are definitions written in specs §4 / SCR-M02 and are not
  in the settings list (§5.2). Each sits in one place (`convex/rules/request.ts`).
- **Contact "verified":** `contactPhoneVerified` is true only when the contact number is the requester's own verified
  number. Any other number is posted but shows "phone not yet verified".
- **Place lists come from the server** (`places.list`, `hospitals.search`), not the bundled file: posting needs a
  network anyway, and the offline outbox is out of P1 scope. "My place isn't in the list" asks district → thana
  (the division follows from the district) → place name.
- **Location:** the reading stays on the phone (it sorts nearby hospitals or picks the thana). The server stores the
  hospital's point or the thana's centre, rounded to 3 decimals, never the reading.
- **The form starts with no "needed by" choice**, so urgency is never assumed.
- **Monthly limit:** banner `request.monthlyLimit` plus the "Get help" helpline button, which fetches the number.
- **After posting:** SCR-M03 (`/request/[id]`) comes in slice 13. Until then, the app goes to Home with the "Sent" toast.
- **Not in this slice:** the money-word flag (the automatic-flags step; specs has no word list, and none is invented)
  and a per-minute rate limit on posting (slice 15).

**Recommendation:** keep as built; member 3 reviews the 12 Bangla lines.
**Applied:** as above (standing instruction "do the recommendations").
Status: 🟦 applied, waiting for review

### Q-020 · 2026-11-27 · P1 · Push alerts (matching v1): words and rules specs leaves open
- **Android channel names:** specs §1.2.1 fixes the channel ids (`blood-requests`, `updates`) but not the names people
  see in Android Settings. Following the standing rule (Q-014), specs §6.8 now has
  `notifications.channel.bloodRequests` "Blood requests" / "রক্তের অনুরোধ" and `notifications.channel.updates`
  "Updates" / "হালনাগাদ".
- **"Fix" on the alerts banner** (SCR-D01 point 3) has no key: added `donor.alertsFix` "Fix" / "ঠিক করুন". The
  alert guide it should open (SCR-D07) is P4, so in P1 "Fix" shows the Android permission dialog, or opens the app's
  Android settings when the dialog may no longer be shown. When SCR-D07 is built, "Fix" opens it instead.
- **Travel range is respected from wave 1:** a donor who chose "my thana only" is alerted only for requests in their
  thana (PRD §5.3 filter). Neighbouring thanas count from P2, with the thana tiers.
- **Distance in the alert** ("· 3.2 km"): from the centre of the donor's thana to the hospital (or the request's
  thana centre), one decimal under 10 km. The app never sends the donor's own location to the server.
- **"By {{time}}":** the time alone when it is today in Dhaka ("10:30 PM"), else date and time ("28 Nov, 9:00 AM").
- **No Android device registered** (web-only donors, P1 has no web push): the donor still gets the `responses` row,
  so the alert waits in the app (notification channel `inapp`) and counts toward the wave size.
- **Quiet hours (S-21) and the daily cap (S-20)** are enforced from P2, as the P2 prompt lists them. Until then a wave
  can reach a donor at night. With S-08 wave 1 = 10 donors per request this is bounded; flagging it so the team
  knows.

**Recommendation:** keep as built; member 3 reviews the 3 Bangla lines.
**Applied:** as above (standing instruction "do the recommendations").
Status: 🟦 applied, waiting for review

### Q-021 · 2026-11-28 · P1 · Answering a request (SCR-D03, SCR-D04): words and rules specs leaves open
- **New copy** (specs gives English only, or no words; standard Bangla per Q-014) — member 3 to check:
  - SCR-D03 state chips: `alerts.state.new` "New" / "নতুন", `alerts.state.confirmed` "Confirmed" / "নিশ্চিত",
    `alerts.state.standby` "On standby" / "অপেক্ষমাণ".
  - SCR-D04 sheet: `alert.callMode.label` "How will you talk to the family?" / "পরিবারের সঙ্গে কীভাবে যোগাযোগ
    করবেন?", `alert.callMode.mutual` "Share numbers" / "নম্বর শেয়ার করুন", `alert.callMode.donorCalls` "I'll call
    them" / "আমি নিজেই কল করব", `alert.confirm` "Confirm" / "নিশ্চিত করুন", `alert.send` "Send" / "পাঠান".
  - CMP-ContactCard role chip: `contact.role.requester` "Requester" / "অনুরোধকারী", `contact.role.donor` "Donor" /
    "রক্তদাতা".
  - Time left after the deadline comes from date-fns ("in 2 hours" / "২ ঘন্টা এর মধ্যে"); member 3: is the date-fns
    Bangla wording acceptable, or should we write our own?
- **`ERR_NOT_ELIGIBLE` reasons:** the "↳ reason" rows of specs §6.7 are now read by `copy:extract` as
  `errors.ERR_NOT_ELIGIBLE.reason.<reason>` (they produced broken keys before). The cooldown date and the age limits
  are shown in the reader's language.
- **Who is confirmed:** the first `unitsNeeded + S-12` donors to tap Confirm (one transaction, so never more). The
  request becomes `covered` when `unitsConfirmed` reaches `unitsNeeded`; it stays open until the family closes it.
- **When the number stops showing:** a confirmed slot's reveal expires S-18 days after the latest possible close
  (needed-by + S-17 auto-close). Slice 13 moves it to closedAt + S-18 when the family closes the request.
- **Contact details paused** (`revealsFrozen`): accept still confirms the donor but grants no reveal and the screen
  says `request.revealsFrozen`.
- **"Donated recently" when declining:** the date is optional; when given it becomes the last donation (the later of
  the known and the new date), counted as whole blood (the longer interval, as in donor setup), and the next eligible
  date moves.
- **Requester's track record:** "donations confirmed" counts confirmed donors on the requester's earlier requests
  that either side marked as donated (the confirmation flow is P3, so it is 0 until then).
- **Directions:** a listed hospital opens Google Maps at its own point; a typed place opens a search for its name and
  thana (its point is only the thana centre).
- **Closed request:** banner `alerts.closedItem` with `publicRequest.closed` as the thanks line.
- **Not visible in P1** (build prompt scope): "Still coming?", "I can't make it anymore", Report and block, the
  offline outbox. NTF-04 opens `/request/{id}` (SCR-M03, slice 13).

**Recommendation:** keep as built; member 3 reviews the 10 Bangla lines and the date-fns wording.
**Applied:** as above (standing instruction "do the recommendations").
Status: 🟦 applied, waiting for review

### Q-022 · 2026-11-28 · P1 · Copy-number button on Android needs a clipboard library
CMP-ContactCard has a copy-number button. React Native no longer ships a clipboard, and no clipboard library is
named in the ADRs, so CLAUDE.md says to ask before adding one.
- **Option A (recommended):** add `expo-clipboard` (Expo's own module, MIT, free, stores nothing, part of the Expo
  SDK we already use) with a one-line ADR-012 note. Needs a new native build (EAS, counts toward the 15/month).
- **Option B:** keep what is built now — the button on web (browser clipboard); on Android the number is selectable
  text (long-press → Copy), Call and WhatsApp work as specified.

**Built for now:** option B (nothing half-working: the button is hidden where it cannot work).
**Decision 2026-11-28 (developer): A.** `expo-clipboard ~57.0.2` added; the button shows on Android and web. Arrives on
phones with the next EAS build. Status: ✅ decided

### Q-023 · 2026-11-28 · P1 · Closing a request: who is told, and with which words
`requests.close` (specs §6.2) sends NTF-09 to donors who are notified, opened or on standby. Two gaps:
1. **Confirmed donors are not told.** If the family taps "No longer needed", a confirmed donor may already be on the
   way. In "I'll call them" mode (D16) the family does not even have the donor's number to call them off. Their
   SCR-D04 screen does turn to "closed" live, but nothing reaches their lock screen.
2. **NTF-09's body says "has been arranged"**, which is wrong when the reason is "No longer needed" (e.g. the patient
   was discharged or bags came from a blood bank).
- **Option A (recommended):** also send NTF-09 to confirmed donors when the reason is `not_needed`; add an NTF-09
  body variant for `not_needed`: "The {{group}} request at {{hospital}} is no longer needed. Thank you for being
  ready." / "{{hospital}}-এর {{group}} অনুরোধটির আর প্রয়োজন নেই। প্রস্তুত থাকার জন্য ধন্যবাদ।"
- **Option B:** keep the spec as written (confirmed donors hear nothing until the donation-confirmation prompt, P2).

**Built for now:** option B, exactly as specified (copy and rules are the team's call — CLAUDE.md §3).
**Decision 2026-11-28 (developer): A.** specs §6.2 `requests.close` and the NTF-09 row updated; new key
`notifications.NTF-09.body.notNeeded` (Bangla for member 3 to check). Status: ✅ decided

### Q-024 · 2026-11-28 · P1 · 30-second helpline and "no donors yet": three small readings of the specs (please confirm)
1. **`requests.getForOwner` returns `fallbackShown: boolean`, not `fallbackPhone`.** specs §6.2 lists an optional
   `fallbackPhone`; roadmap P1 (F-504) and D-R3 say the helpline goes through `useHelpline()` and is fetched only on
   tap. Built the D-R3 way: SCR-M03 shows the "Call the UDVASITO helpline" button, and the number arrives when it is
   tapped. Like every helpline button, it stays hidden until `fallbackContactPhone` is set (Q-006).
2. **"Volunteer contact in 0:21" countdown is not shown in P1.** Its copy (`request.volunteerIn`) promises *a
   volunteer's number*, but no volunteers exist until P3, so the helpline simply appears at S-13. The countdown
   arrives with volunteers.
3. **"No donors yet" step 2 ("Share your request on Facebook and WhatsApp") is hidden** until the share card exists
   (if-time, SCR-M05): advice to share with no share button would be a dead end (specs §1.9). Steps are numbered in
   the order shown, and each appears only when it can be done (helpline once a number is set; blood banks when the
   district has any with a public number).

Also: a practice request lists practice blood banks only, so nobody practising calls a real blood bank.
**Recommendation:** keep as built. **Decision 2026-11-28 (developer): keep.** Status: ✅ decided

### Q-025 · 2026-11-28 · P1 · Sign-up limit S-25: how "network" is measured, and a risk at blood drives
Built (slice 15): `profiles.completeOnboarding` allows `signupsPerDevicePerHour` (S-25, default 5) new profiles per
network per hour, then `ERR_RATE_LIMITED {minutes}`, with the helpline button under the message (D-R3).
1. **How the network is known.** A Convex mutation cannot see the caller's address, so the key is the address
   Better Auth stored on the person's session at sign-in (same Cloudflare header as `GET /public/helpline`), hashed.
   A session without an address is not limited — one shared bucket would lock out everyone at once.
2. **Risk.** Mobile operators often put many customers behind one shared public address, and a blood drive puts a
   whole hall on one Wi-Fi. At 5 an hour, real people at a drive could be told to wait.
   - **Option A (recommended):** keep 5 as specified; operations raise S-25 (allowed up to 50) with
     `internal.admin.ops.setSetting` before a drive, and lower it again after.
   - **Option B:** raise the default now (e.g. to 20).
3. **"Posting rate limit" (roadmap F-802).** No number is written for it anywhere, so nothing new was invented:
   posting is bounded by S-22 (1 / 2 open requests, 5 a month), already enforced in `requests.create`.

**Recommendation:** A. **Decision 2026-11-28 (developer): A.** Status: ✅ decided

### Q-026 · 2026-11-28 · P1 · Code review of PR #3: practice accounts and the hospital list (please confirm)
The review found that a practice account (made with `internal.admin.ops.setDemo`, as in the go-live smoke test)
could never post at a listed hospital: the list showed real hospitals, and a practice request may only name a
practice one (`ERR_DEMO_ISOLATION`). Fixed: `hospitals.search` now shows a signed-in practice account the practice
hospitals only (specs SCR-A09: "UDVASITO Practice Hospital", a `hospitals` row with `isDemo: true`), and
everyone else the real ones — the same rule as the "no donors yet" blood-bank list. Isolation is stricter, not
looser: real and practice rows still never meet. Until a practice hospital exists, a practice account uses "My place
isn't in the list".

**Recommendation:** keep. **Decision 2026-11-28 (developer): keep.** Status: ✅ decided

### Q-027 · 2026-11-28 · P1 · How long are daily backups kept? (needed for the privacy notice)
NFR-03 asks for a daily backup export (specs §6 cron, `exports.kind = "daily_backup"`), but PRD §5.9 gives no keep
time for it. A backup holds personal data, so the privacy notice must say how long. A deleted account also stays in
the backups taken before it was removed, until those backups expire. Backups are not built yet, so the draft notice
(2026-11-28-pilot) does not mention them.
- **A.** Keep each daily backup **7 days**, then delete it (a new admin-editable setting next to S-26/S-27). The notice
  gets one line: "Backup copies are kept for 7 days, so deleted data also leaves them at most 7 days after deletion."
- **B.** Keep backups **30 days**. Deleted data can then stay in a backup up to 30 days after the deletion.
- **C.** Other.

**Recommendation: A**: it keeps the least personal data (minimisation, PDPO 2025) and still allows a week to notice and
undo a mistake. The line goes into the notice when the backup job is built; the law teacher reads it in DEP-02b.
Status: ❓ open (not blocking: no backups exist yet)

### Q-028 · 2026-11-28 · P1 · "New version available" bar with what's new (developer request)
The developer asked: whenever a new update is pushed, the older version should show a top bar saying a new version is
available, please update, together with the changes. Nothing in specs covered it (only the hard block, gate G1 /
SCR-O05, for an app that is too old), so it was added to specs §1.3.5 as `CMP-UpdateBanner`, with new copy in
English and standard Bangla (`update.available.*`, `update.whatsNew.title`):
- **Android app:** expo-updates checks when the app opens and each time it comes back to the screen; **Update now**
  downloads the update if needed and restarts the app into it. A newer APK (`settings.latestAppVersion` + `apkUrl`,
  ADR-007) shows the same bar with **Download update**.
- **Web:** the page compares its own release with the live `/whats-new.json` when it opens and each time the tab comes
  back into view; **Update now** reloads the page.
- **What's new:** the notes come from `public/whats-new.json` (one entry per release, English + Bangla, written at each
  release). The website always serves the newest copy, so an older app can show what a newer one brings.
- Checks happen only on open / return to the app — never on a timer — so no new rule number was needed. No new
  service, library or personal data: the app reads one small file from its own website.

**Decision 2026-11-28 (developer): build it.** Status: ✅ decided

### Q-029 · 2026-11-28 · P2 · How exact is "most recently active" in the ranking tie-breakers?
PRD §5.3 lists the tie-breakers inside a place tier as: exact group before compatible → most recently active → fewer
alerts in the last 7 days → lower no-show count. `lastActiveAt` is a timestamp to the millisecond, so if it is compared
exactly, two donors almost never tie and the last two tie-breakers (which spread the load and protect rare-group donors
from being alerted every day) would never matter.
- **A.** Compare to the millisecond (the later tie-breakers practically never apply).
- **B.** Compare by calendar day in Bangladesh time: "active today" beats "active yesterday"; between two donors active
  on the same day, the one with fewer alerts this week goes first, then the one with fewer no-shows.
- **C.** Compare by a rolling window (for example "within the last 24 hours").

**Recommendation: B** — it keeps the PRD's order and lets every tie-breaker do its job; it needs no new rule number
(a calendar day is not a product setting). After all tie-breakers: nearest thana centre, then a stable id order, so the
result never changes between two runs.

**Decision 2026-11-28 (developer's standing instruction "do the recommendations"): B.** Status: ✅ decided

### Q-030 · 2026-11-28 · P2 · Where does the "No donor yet" alert (NTF-07) open before the volunteer screens exist?
Roadmap P2 (F-704 hook) says `internal.matching.escalate` notifies admins now. specs §6.8 says NTF-07 opens
`/volunteer/request/{id}` (SCR-V03), but that screen is built in P3 — before then the tap would open "page not found",
which CLAUDE.md rule 8 forbids (no dead links). Two smaller points with the same cause:
- **"Not sure" requests** send no donor waves (PRD §5.2), so "after the final wave interval" has no wave to count from.
- **Who counts as an admin:** active profiles with the role `admin` or `superadmin`, in the same world as the request
  (practice requests reach practice admins only — CLAUDE.md rule 6).

Options for the tap:
- **A.** Open Home in P2; switch to `/volunteer/request/{id}` when SCR-V03 ships in P3. The alert words are as specs
  says; the admin acts by phone or in the Convex dashboard tools until P3.
- **B.** Send nothing until P3 (contradicts the roadmap).
- **C.** Build a small admin request screen now (admin screens are out of P2 scope).

**Recommendation: A**, and for "Not sure": escalate when the final wave would have ended — S-10 × S-09 after publish
(15 min for "Now" with the defaults), the same clock as every other request; no new rule number.

**Decision 2026-11-28 (developer's standing instruction "do the recommendations"): A**, plus the "Not sure" timing.
P3 must change the NTF-07 address in `convex/matching.ts` `escalate` — done 2026-11-29 (Q-046 item 12). Status: ✅ decided

### Q-031 · 2026-11-28 · P2 · Gaps in "Still coming?", withdrawing and "Donor not responding"
specs §6.3 / §6.6 and PRD §5.5–§5.6 leave four points open:
1. **"NTF to requester" when a donor withdraws** (`responses.withdraw`): §6.8 has no template for it, and copy may not
   be invented. Options: **A.** no separate push — SCR-M03 updates live (the donor's card goes away), a promoted
   standby donor reaches the family with NTF-04 ("{{name}} can donate!"), and otherwise the search runs again;
   **B.** write a new NTF template (needs EN + BN copy from the team).
2. **Two "Still coming?" checks** (S-15 after confirmation, S-15c before needed-by): does a "Yes" to the first stop the
   second? Options: **A.** each check is its own question — the second asks again close to the time, but a check is
   skipped when it is not after the confirmation or when it falls inside the answer window (S-16) of the check
   before it (so a "Now" request confirmed 35 min before needed-by is asked once, not twice in 5 minutes);
   **B.** a "Yes" stops all later checks (then the second check would only reach donors who never answered — who
   already triggered a replacement).
3. **Silence on a covered request without a standby donor:** the job table says "run next wave now", PRD §5.6 says
   waves stop when covered. Options: **A.** send the next wave as a backup even while covered (the status stays
   covered; whoever says yes fills the extra slot or waits on standby); **B.** do nothing — the family can tap
   "Donor not responding".
4. **No next wave left** (all S-10 waves sent) when a donor withdraws or is marked not responding and no standby
   exists: **A.** run the escalation now (NTF-07 to admins, once per request, only when no donor is confirmed);
   **B.** nothing more.
Also recorded: a promoted standby donor gets NTF-16, the family gets NTF-04 for them (the same as a new "yes"), and the
"Still coming?" checks start for them. The no-show count for silence ("stays silent and the donation is later
confirmed by someone else", PRD §5.5) is added when the outcome is recorded (slice 6), not at the timeout.

5. **A donor marked "not responding"**: PRD §3.3 has no row for them. SCR-M03 keeps them on the family's list with
   their number ("in case they call"). On the donor's own screen: **A.** no change to who sees what — the family's
   number shows only to a *confirmed* donor, so they see the request without it; **B.** keep showing them the family's
   number (a visibility change: needs the team).

**Recommendation: A for all five** (5A changes no visibility rule; the team can choose 5B later).
**Decision 2026-11-28 (developer's standing instruction "do the recommendations"): A for all five.** Status: ✅ decided

### Q-032 · 2026-11-28 · P2 · Gaps in update, "Need more bags", reopen and auto-close
specs §6.2 / §6.6 and PRD §5.6 leave these points open:
1. **Which closed requests can be reopened** (`requests.reopen`, S-34)? **A.** only those the family closed themselves
   ("All bags arranged" / "No longer needed"), within S-34 of closing *and* while needed-by is still ahead — an
   auto-closed (`expired`) or removed request, or one whose time has passed, is posted again as a new request (donor
   alerts for a time that has gone help nobody); **B.** also after needed-by, with a new time (needs a time picker and
   an argument specs does not list).
2. **Confirmed donors after "No longer needed"** were told (NTF-09) they are not needed. On reopen: **A.** they keep
   their place and are asked "Still coming?" (NTF-08, "the family is waiting") at once — the usual answers apply (yes /
   can't make it → the next donor / silence → standby or a backup wave); **B.** keep them without asking; **C.** release
   them. After "All bags arranged" nothing was said to confirmed donors, so they keep their place without a message.
3. **What reopen restarts:** **A.** like a new request (§6.6 `startRequest`): wave 1 for donors not yet alerted, then
   waves 2–3; "no donors yet" is worked out again; the escalation can run again; standby donors move up first into
   open places (NTF-16 tells them plainly); contact details show again under the open-request rule; the helpline stays
   once shown. Jobs left from before the close (a wave, the escalation) do nothing.
4. **Who hears about an auto-close** (`expired`, S-17)? §6.6 names only the requester (NTF-10, the outcome prompt —
   it comes with SCR-M09 in slice 6). **A.** no donor push (no stale late-night push to everyone alerted; their alert
   shows "closed"); contact details shorten as at any close; **B.** NTF-09 to waiting donors.
5. **"Need more bags"** (units up): **A.** standby donors move up first (F-402 "auto-promoted when a slot re-opens"),
   then — still short — the next wave now, or after the last wave the escalation (as when a donor withdraws).
   `requests.update` takes any VAL-06 number; fewer bags never removes a confirmed donor (the status follows coverage).
6. **A new needed-by** through `requests.update` (no screen uses it yet): **A.** urgency is worked out again for later
   waves, auto-close and the "Still coming?" check before needed-by move with it, and contact details stay visible
   until the new auto-close + S-18.

**Recommendation: A for all six.**
**Decision 2026-11-28 (developer's standing instruction "do the recommendations"): A for all six.** Status: ✅ decided

### Q-033 · 2026-11-28 · P2 · Gaps in "Did the donation happen?" (SCR-M09, F-502)
specs SCR-M09, §6.3 `recordOutcome`, §6.6 `confirmationPrompt` / `autoClose` and PRD §5.5 leave these points open:
1. **When NTF-10 goes.** §6.6 says "first contact shared + S-19". For a request needed in three days that asks the
   day after a donor said yes, before the donation. **A.** S-19 after the *later* of the first contact shared and the
   end of the request (its close, or needed-by if that came first); the one reminder S-19b after the prompt; neither
   inside the quiet hours S-21 (moved to their end). Auto-close asks the family at once (§6.6) — that counts as their
   prompt. Asked: the family, while any donor who held a confirmed place has no final answer from them, and each such
   donor without their own final answer. "Not yet" is not final, so the reminder asks again. At most one prompt and one
   reminder per person per request (a close–reopen–close asks nobody twice). Nobody for a request an admin removed or
   that was merged. **B.** literally first contact + S-19.
2. **Who may answer.** **A.** the family about each donor who held a confirmed place (also one marked "not
   responding" — they may have come after all); that donor about themselves; at any time after the confirmation.
3. **"Change (within 7 days)"** has no row in §5.2 (CLAUDE.md rule 9). **A.** the window is S-18 (also 7 days) from
   the answer, no new setting; "Not yet" can always be changed; later → `ERR_ALREADY_RESPONDED`; the same answer again
   changes nothing. **B.** a new §5.2 row (S-19c) — needs the team.
4. **The donation date.** SCR-M09 has no date field. **A.** "Yes, donated" from the donor = today (Dhaka date) — the
   latest possible date, so the rest period never ends too early; an optional `donationDate` must lie between the day
   they were confirmed and today. Type = the request's component; the later of the known and the new date counts.
   Changing the answer afterwards does not shorten the rest period (the donor can correct the date in their donor
   profile) — safety first. Only the donor's own answer sets it (G-19).
5. **The no-show for silence** (PRD §5.5, Q-031 point 4). **A.** when a donor confirms "Yes, donated" — the first such
   confirmation on that request — each other donor still confirmed who left their last "Still coming?" unanswered and
   has not said they donated gets one no-show (ranking only, S-37). Counted once per request (no new field: the first
   `donation_confirmed_by_donor` event decides). The family's report alone never adds a no-show (G-19). Known limit: a
   silent donor who says "Yes, donated" *after* the other donor keeps the no-show (it needs a new field to undo).
6. **Where the prompt shows** (G-19 point 3: "push and a card on next app open"). **A.** NTF-10 opens
   `/confirm/{id}`; Home shows a "Did the donation happen?" section (`confirm.title`) with a row per request still
   waiting for the caller's answer → SCR-M09. Two phone-free queries that §6 does not list: `responses.outcomeView`
   (SCR-M09) and `responses.pendingOutcomes` (Home) — SCR-M09 shows no phone number, so it does not reuse the 📞
   queries. Events `donation_confirmed_by_donor` / `donation_reported_by_requester` carry `{outcome, changed}`.

**Recommendation: A for all six.**
**Decision 2026-11-28 (developer's standing instruction "do the recommendations"): A for all six.** Status: ✅ decided

### Q-034 · 2026-11-28 · P2 · Gaps in pausing requests (SCR-D01 "Paused", VAL-20, F-602)
SCR-D01 names the sheet's choices in English only ("1 week, 1 month, until date") and gives no key for them, for the
"Paused" choice or for the sheet; specs does not say what "until" a date means for the time a pause ends.
1. **Words.** Following Q-014 / Q-018, specs SCR-D01 now has 7 keys: `donor.pausedChoice` "Paused" / "বিরতি",
   `donor.pauseSheet.title` "Pause requests" / "অনুরোধে বিরতি দিন", `donor.pauseSheet.week` "1 week" / "১ সপ্তাহ",
   `donor.pauseSheet.month` "1 month" / "১ মাস", `donor.pauseSheet.untilDate` "Until a date" / "একটি তারিখ পর্যন্ত",
   `donor.pauseSheet.date` "Pause until" (VAL-20's name) / "যে তারিখ পর্যন্ত বিরতি", `donor.pauseSheet.confirm`
   "Pause" / "বিরতি নিন". The sheet shows the result with the existing `donor.paused` ("Paused until 5 Dec 2026"),
   which also shows on the Donate tab and on the Home donor card while paused. Member 3 reviews the Bangla.
2. **When a pause ends.** **A.** "Paused until 5 Dec" = requests come again on 5 Dec: the pause ends that morning when
   the quiet hours (S-21) end — 07:00 — so NTF-13 never arrives at night; the hourly cron finds it within the hour.
   `donors.setAvailability` takes the last day as `pausedUntil: "YYYY-MM-DD"` (Dhaka date, VAL-20: tomorrow to 180
   days ahead) and stores the end time. **B.** the pause covers the whole of 5 Dec and ends at the next morning.
3. **"1 week" / "1 month".** **A.** 7 days; the same day next month (31 Jan → 28 Feb). Tapping "Paused" again while
   paused opens the sheet on the current date to change it.
4. **The hourly job.** `internal.donors.endPauses`: up to 100 pauses a run (more in a follow-up run at once) → available,
   NTF-13 on the `updates` channel opening `/donor`, event `availability_changed {state: "available"}` with
   `actorRole: "system"`. The automatic end does not count as the donor confirming their availability
   (`availabilityConfirmedAt` stays, for the S-28 freshness nudge). Ending suspensions and expiring phone verifications
   (the same §6.6 row) join the hourly list with their features.
5. **A new index** (additive; no production data yet): `donorProfiles.by_pause ["availability", "pausedUntil"]`, in
   specs §5 as well (CLAUDE.md rule 12).

**Recommendation: A for 2 and 3; 1, 4 and 5 as built.**
**Decision 2026-11-28 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied,
the 7 Bangla lines wait for member 3's review

### Q-035 · 2026-11-28 · P2 · Gaps in report & block (SCR-C01, `reports.create`, PRD §5.8, story D08)
specs gives the reasons, the freezes and the copy, but not:
1. **Who can be reported.** "Asked for money" freezes an account at once, so anyone who could type a person's id could
   freeze them. **A.** A report that names a request must be about someone met through it: its requester, by someone
   alerted to it; or a donor alerted to it, by its requester. Otherwise `ERR_NOT_FOUND`. A report without a request
   (no P2 screen sends one) only goes to the queue and freezes nothing. Not yourself; same area (practice / real).
2. **What a freeze does.** Already: a frozen account cannot change anything (`ERR_FROZEN`), is never matched as a donor,
   and G6 sends it to SCR-O06. **A.** SCR-O06 gets "View my request" (newest open request, hidden when none); the
   request opens read-only — no actions, no "Report", and **no phone numbers** while frozen (the account is paused for
   review; it should not collect donors' numbers meanwhile). Its open requests keep searching and the family's number
   stays visible to confirmed donors, so a real patient behind a false report is not left alone; the admins get a
   high-severity item at once. Only an `active` account is frozen (a second report adds to the queue only). Audit
   `account_frozen_auto` and event `account_frozen` (PRD §3 events list); `reveals_frozen_auto` for a paused request.
3. **What a block does** (D08: "block that requester from ever notifying or contacting me"). **A.** Both ways: never
   matched (already), `responses.accept` → `ERR_BLOCKED`, and neither sees the other's number from then on, even on a
   request where contact was already shared. `blocks.remove` exists; specs has no "blocked people" list yet, so no
   screen offers it (no dead control).
4. **Severity** (moderation order, SCR-A02). **A.** high: money, or any report that froze something; medium: fake,
   harassment; low: other.
5. **NTF-17** opens `/admin/moderation`, which is an admin-phase screen. **A.** As Q-030: it opens Home until then; the
   body names the reason with the report sheet's words (`report.money` …) in the admin's language. The reporter and the
   subject are never sent it. The admin phase must change the address in `convex/reports.ts`.
6. **Where "Report" shows.** SCR-D04 lists it for notified/opened and confirmed; story D08 says "on every request and
   after contact is shared". **A.** At the bottom of SCR-D04 in every state; on SCR-M03 under each donor card (with
   "Donor not responding" in one row). The link uses `report.title` "Report a problem" (no new copy). The rate limit
   (10 a day) is a fixed abuse limit named in `_lib/rateLimits.ts`, like the other §6 API-table limits.
Also fixed on the way: `SwitchRow` on the web kept a hidden, focusable checkbox (two tab stops for one control); it is
now only drawn there (WCAG 2.4.3 / 4.1.2).

**Recommendation: A for all six.**
**Decision 2026-11-28 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-036 · 2026-11-28 · P2 · What the last two limits do (S-23, S-24; PRD §5.8, story X06)
PRD §5.8 gives the numbers — "contact reveals received by a requester per day: 10" and "admin/volunteer number reveals
per person per day before a flag: 20" — but not what happens at the line. X06: "honest users' emergency requests are
never slowed".
1. **S-23, past the line.** Options: **A.** the donor who says yes is still confirmed and gets the family's number (they
   are already told "Please contact the family now"); the family is not shown that donor's number and sees "{{name}}
   will call you" (`contact.donorWillCall`, NTF-04 `body.donorCalls` — existing copy). Nothing is refused or delayed.
   **B.** refuse the yes (`ERR_RATE_LIMITED`) — a donor turned away in an emergency. **C.** show the number tomorrow —
   too late to matter. Counting (A): donors' numbers shown to the requester through confirmed slots since midnight in
   Dhaka, over all their requests; a donor who chose "I'll call them" does not count; a donor held back stays "will
   call you" on that request. The donor's own screen shows their choice unchanged.
2. **S-24.** **A.** A flag, not a block (PRD "before a flag"): the volunteer's or admin's reveal that goes past the line
   in a Dhaka day adds one `reveal_volume` item (medium) to the moderation queue, about that person; once a day; the
   same number again (same request, same reason) does not count; confirmed slots never count. It sits in
   `grantReveal`, so the volunteer and admin reveal functions of later phases (F-705, F-805, SCR-A05) get it without
   extra code. F-705 also says "rate-limited (S-24)": the volunteer phase decides whether "Ask this donor" needs a hard
   stop besides its own limit of 10 per request.
3. **New index** `contactReveals.by_viewer` (additive; no production data yet) so both counts read only today's rows.

**Recommendation: A for all three.**
**Decision 2026-11-28 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-037 · 2026-11-28 · P2 · Code review of PR #12: gaps the review found
1. **A block and a held place.** A block (report sheet or `blocks.create`) left a confirmed donor in place — the request
   stayed "covered" by someone whose number nobody could see — and a blocked standby donor could still move up.
   **A.** A block frees a confirmed or standby place either person holds on the other's **open** requests (state
   `withdrew`, event `donor_withdrew{from, blocked: true}`); a confirmed place is filled like any drop-out (standby
   first, else the next wave or the escalation). Nobody is told about the block. The blocked donor's SCR-D04 shows the
   specs state `ERR_BLOCKED` ("You can't respond to this request.") instead of answers. A standby donor blocked either
   way never moves up. Unblocking does not give a freed place back. Closed requests keep their history (numbers stay
   hidden while blocked). **B.** keep the place and only hide numbers (a dead slot).
2. **Reopen = a new search.** **A.** The helpline check (S-13) runs again from the reopen (`fallbackShown` reset). New
   optional field `requests.liveSince` (when the current search began; unset = the post) so an escalation planned
   before a close and reopen does nothing (`escalate{since}`), and NTF-07's "Waiting {{min}} min" counts from the
   current search, not from the first post.
3. **Home's "Did the donation happen?"** read only the caller's 50 newest notifications, so a busy donor or admin could
   lose the card. **A.** New index `notifications.by_recipient_template`; the card reads the caller's NTF-10 prompts.
4. **"Last 7 days" in the ranking** (CLAUDE.md rule 9). The 7 days are part of PRD §5.3's tie-breaker wording, not a
   §5.2 setting. **A.** A named, documented constant in the pure rules module (`LOAD_SPREAD_DAYS`, like
   `NEEDED_BY_MAX_DAYS`). **B.** A new admin-editable §5.2 row — that is a new rule number, so the team decides.
5. **Not changed (already decided):** changing "Yes, donated" afterwards keeps the rest period (Q-033 point 4: a
   mistaken "No" must never make a real donor eligible too early; the donor can correct the date in their donor
   profile, which overwrites it). The silent-donor no-show stays "counted once per request" from the first
   `donation_confirmed_by_donor` event (Q-033 point 5): the first "donated" tap already counts it, and reading
   responses instead would count it twice after a changed answer.

**Recommendation: A for 1–4; 5 as decided.**
**Decision 2026-11-28 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-038 · 2026-11-28 · P2 · No 2 GB test phone
PRD §7, specs NFR-12 / the platform table, roadmap §2.3, P0's Definition of Done and DEP-14 name "a 2 GB RAM phone" as
the test device.
**Developer's decision (2026-11-28): "nowadays no one uses 2 GB RAM phones, so don't bother about devices."**
Applied: the low-end test phone is the **POCO M2** (Android 10 class); the others are the Redmi Note 12 and the iQOO Z10
Turbo Pro. The cold-start target (≤ 3 s) is now measured on the POCO M2. Nothing else changes: the app still installs
on Android 7.0+ (API 24), and the "light app on weak networks" aims (vision principle 6, small bundles, no heavy
shadows) stay. Status: ✅ decided

### Q-041 · 2026-11-28 · P3 · Where the "new volunteer application" alert opens
`volunteers.apply` sends NTF-17 to the admins; NTF-17's link is `/admin/moderation` (the moderation queue, P5), but
applications wait in SCR-A04's **Volunteer applications** tab, which P3 builds.
**Recommendation:** open `/admin/people` (SCR-A04); `{{kind}}` = `admin.applications` "Volunteer applications" in the
admin's language. Reports keep opening Home until the moderation queue exists (Q-035).
**Decision 2026-11-28 (proposed in the P3 plan, developer "ok"):** as recommended. Status: 🟦 applied

### Q-042 · 2026-11-28 · P3 · Gaps in the volunteer application (SCR-V01, `volunteers.apply`)
1. **"Whole district" label.** SCR-V01's layout names the shortcut but the copy has no key. **A.**
   `volunteer.apply.wholeDistrict` "Whole district" / "পুরো জেলা" (standard translation, developer rule).
2. **Applying again.** **A.** While pending, sending again replaces the answers (the admins are alerted once). After a
   rejection or a revocation the person may apply again: back to pending, the old review is cleared, the admins are
   alerted again (event `volunteer_applied{again: true}`). An approved volunteer's call changes nothing; areas change
   on SCR-V02.
3. **Areas.** **A.** Thanas from several districts and whole districts may be mixed; a thana inside a chosen whole
   district is dropped; any id that is not a district / thana → VAL-16 "Choose at least one area."
4. **Consent version.** **A.** The number-display consent follows the current legal version, like the donor's health
   consent (Q-018); a `consents` row `volunteer_number_display` is written once per version. The tick is asked again
   when applying after a rejection.
5. **Who sees "Apply to volunteer".** **A.** Members (SCR-M10 "if not volunteer"); volunteers and admins already have
   the Volunteer tab (admins' duty: slice 3).
**Recommendation: A for all five.**
**Decision 2026-11-28 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-040 · 2026-11-28 · P3 · What the Admin tab opens before the dashboard exists
Specs §1.4.1 gives admins an **Admin** tab whose root is the dashboard (SCR-A01, P5). P3 builds only People
(SCR-A04 / SCR-A05), and an empty or "coming soon" dashboard is not allowed (specs §1.9).
**Options:** A. the Admin tab shows People (applications + search) as its root until P5 replaces it with the dashboard;
B. no Admin tab in P3, People reached from More.
**Recommendation: A** — admins see the tab they will keep, and it does real work from day one.
**Decision 2026-11-28 (proposed in the P3 plan, developer "ok"):** A. Status: 🟦 applied

### Q-043 · 2026-11-28 · P3 · Gaps in People and Person (SCR-A04, SCR-A05, `admin.people.*`)
1. **Reveal without a request.** `admin.people.revealPhone {profileId, reason}` must write `contactReveals`, but the
   table required `requestId` and a subject role of donor / requester / volunteer. **A.** `requestId` becomes optional
   (absent for an admin reveal) and `subjectRole` gains `member` — an additive change, no live rows touched. Every
   admin reveal is its own row and audit entry (no dedupe); reason `admin_reveal`.
2. **Who may change whom.** **A.** Nobody changes their own role or status here; only a super-admin changes an admin
   (role or status) or grants admin; a super-admin changes only from the CLI. The last active admin cannot be demoted,
   suspended or banned (`ERR_LAST_ADMIN`). "Volunteer" needs an application and approves it; leaving the volunteer
   role revokes it and ends duty. Approving never lowers a role.
3. **Suspension lengths.** **A.** 3, 7, 14 or 30 days (`convex/rules/people.ts`, `SUSPEND_DAYS`); suspend / ban ends
   duty and stops alerts; restore brings them back; the person gets NTF-14 opening `/account-status`.
4. **Rejected application link.** **A.** NTF-15 for a rejection opens `/volunteer/apply` (the reason and "apply
   again"); an approval opens `/volunteer`.
5. **Copy.** **A.** The SCR-A04 / SCR-A05 labels, roles, statuses and confirmations listed in specs ("Copy (Q-043)",
   "Roles and statuses") in standard Bangla (developer rule).
6. **Deferred to P5 (with the other admin screens).** "Undo phone verification", the practice-account switch (the CLI
   `internal.admin.ops.setDemo` covers it until then) and the two-column desktop admin layout (specs §1.4.1).
**Recommendation: A for 1–5; 6 as listed.**
**Decision 2026-11-28 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-044 · 2026-11-28 · P3 · Gaps in the duty switch and NTF-03 (SCR-V02 top, SCR-M01, `volunteers.setOnDuty` / `setAreas`)
1. **Copy.** SCR-V02 names "since hh:mm" and "Edit areas", SCR-M01 names "Open board", but there are no keys. **A.**
   `volunteer.dutySince` "On duty since {{time}}" / "{{time}} থেকে ডিউটিতে আছেন" (time = today's clock time, or the
   date when duty began on another day); `volunteer.editAreas` "Edit areas" / "এলাকা বদলান"; `home.openBoard`
   "Open board" / "বোর্ড খুলুন" (standard translation, developer rule).
2. **Where "Edit areas" goes.** **A.** A sub-screen `/volunteer/areas` with the application's area picker; Save →
   `volunteers.setAreas` (VAL-16) and back to the duty card.
3. **Verified number for duty.** **A.** Going on duty needs a verified number (`ERR_PHONE_NOT_VERIFIED`) because that
   number is what families see; going off duty always works.
4. **Who hears of a new request (NTF-03, and later the hotline).** **A.** Approved and on duty, in the same world
   (practice or real), account active, number verified, role volunteer or above; never the requester, never a pair
   where one blocked the other. NTF-03 is sent again when a request is reopened (`startRequest` runs on reopen).
5. **Admins on the Volunteer tab.** **A.** Admins see the tab (specs §1.4.1); one without an approved application sees
   "Apply to volunteer" there instead of the switch; approval keeps the admin role (Q-043).
6. **Approved and back on SCR-V01.** **A.** `/volunteer/apply` sends an approved volunteer to `/volunteer`.
7. **NTF-03's link.** It opens `/volunteer/request/{id}` (SCR-V03), which this phase builds before the branch is merged.
**Recommendation: A for 1–6.**
**Decision 2026-11-28 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-045 · 2026-11-28 · P3 · Gaps in the on-duty hotline (V09, F-702, specs §6.6 `volunteerHotline`, SCR-M03 item 4)
1. **How long the family sees a volunteer's number.** V09 says "only while the request is open". **A.** The
   `volunteer_hotline` reveal ends when the request closes (any close); it moves with needed-by like a confirmed slot
   while open. A reopen starts a new round (`volunteerShownIds` emptied): the hotline runs again after S-13 and may show
   the same or other volunteers; numbers that ended at the close stay ended.
2. **The countdown** ("A volunteer's number will appear in 0:21"). **A.** Shown only while at least one on-duty
   volunteer covers the area and no donor has said yes — otherwise the words would promise something that won't come.
3. **Family who may not see numbers now** (account frozen, contact details paused after a report). **A.** The helpline
   instead; no volunteer's number is given and no NTF-05 is sent.
4. **A volunteer shown who later can't be** (revoked, suspended, blocked either way). **A.** Hidden from the family;
   if nobody is left, the helpline shows instead, so the family is never left with nobody.
5. **Rotation ties.** Equal `lastShownAt` and `activeClaims` keep the order of the duty index (oldest row first).
6. **S-24 (PRD §5.8 "admin/volunteer number reveals").** **A.** Counts numbers volunteers and admins *see*; the hotline
   shows the volunteer's number to the family, so it no longer counts (removed from `STAFF_REVEAL_REASONS`).
7. **Reporting.** V09: "volunteers can report and block requesters". **A.** A report naming the request is linked both
   ways between the family and a volunteer shown to them (new link `volunteer`; the volunteer's report on the family is a
   `requester` link). "Asked for money" freezes at once as for anyone; "Fake request" from a volunteer pauses nothing
   (only a confirmed donor's does, G-09).
8. **Copy.** The volunteer card's role chip: `contact.role.volunteer` "Volunteer" / "স্বেচ্ছাসেবক". The card shows the
   first name and number only (no area or distance — V09 names just those).
9. **Channels.** NTF-05 on `blood-requests` (the volunteer may get a call any moment); NTF-06 on `updates`.
**Recommendation: A for 1–4, 6, 7.**
**Decision 2026-11-28 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-046 · 2026-11-29 · P3 · Gaps in the volunteer board and request view (F-703, story V02, SCR-V02 item 2, SCR-V03, specs §6.4)
1. **"Open requests in my district".** **A.** The districts the volunteer covers: each whole district they ticked, plus
   the district of each thana they ticked (a thana-only volunteer sees the whole district). On duty or not. The request
   view, claim and "Reveal number" are limited to the same districts; an admin may open any request in their world
   (NTF-07 reaches admins).
2. **Which requests.** **A.** Searching and covered ones (covered last, so "Mine" still shows a covered request to
   close); never closed or moderator-hidden ones; "Not sure" included.
3. **Order.** **A.** Searching before covered; "needed now" first; then requests with no confirmed donor, the longest
   waiting at the top; then the earliest needed-by. "Waiting n min" counts from the start of the current search (publish
   or reopen) while no donor is confirmed.
4. **Pages.** specs gives `paginationOpts`; the board sorts across districts, so database pages cannot keep that
   order. **A.** The arguments stay; the cursor is a position in the sorted list ~~, at most 100 a call~~ (the 100 cap was removed in Q-051 item 5). The screen shows
   20 and "Show more" (`volunteer.showMore`) asks for 20 more, so the list stays live and never repeats an item.
5. **Default filter.** **A.** All (Unclaimed / Mine / All), so a quiet board is never empty by surprise.
6. **Two volunteers, one request.** **A.** "I'm on it" on a request someone else claimed changes nothing — the view
   shows "Nusrat is on it"; only the claimer can release it. An admin without an approved application cannot claim (no
   volunteer row); taking a claim over comes with the admin tools (P5).
7. **Claims and the request's life.** **A.** The claim stays on the request through close and reopen; `activeClaims`
   goes down at close and back up at a reopen. Releasing after the final wave should let the escalation run — that
   joins the escalation slice (NTF-07 to on-duty volunteers).
8. **The family's number** (`volunteers.openCase` 📞). **A.** The number the family gave on the request
   (`contactPhone`), behind **Reveal number** (`volunteer.reveal`; no typed reason — VAL-18 asks one only for opt-in
   donors and admins). One `volunteer_case` reveal and audit entry per request (S-24 counts it); it lasts like a
   confirmed slot's. Not on a closed request (read-only, the number goes away), not while contact details are paused
   (`ERR_REVEALS_FROZEN`), not across a block (`ERR_BLOCKED`).
9. **What the view shows.** **A.** The same request card as SCR-M03 (patient name, ward; the note with any phone number
   masked, as donors see it), the family's first name, progress, confirmed donors' first names. "Candidates already
   asked" arrives with Find donors (slice 7). The slip-pending chip waits for slip upload (if-time); the board already
   returns it.
10. **Reports.** **A.** A volunteer who claimed the request or opened its case may report the family (link
    `requester`); one with neither gets `ERR_NOT_FOUND`, as before.
11. **Closing.** **A.** As specs §6.3: the family, the volunteer who claimed it, or an admin; the same "close?" question
    as SCR-M03 (`CloseDialog`).
12. **NTF-07.** **A.** Opens `/volunteer/request/{id}` now that it exists (closes the Home stop-gap of Q-030).
13. **Copy** (standard Bangla): `volunteer.filterMine` "Mine" / "আমার", `volunteer.filterAll` "All" / "সব",
    `volunteer.allGroups` "All groups" / "সব গ্রুপ", `volunteer.allComponents` "All types" / "সব ধরন",
    `volunteer.showMore` "Show more" / "আরও দেখুন", `volunteer.confirmedDonors` "Confirmed donors" / "নিশ্চিত রক্তদাতা".
**Recommendation: A for 1–12.**
**Decision 2026-11-29 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-047 · 2026-11-29 · P3 · Gaps in escalation to volunteers (F-704, story V03, specs §6.6 `escalate`, NTF-07)
1. **"All on-duty volunteers in the district".** **A.** Every on-duty volunteer whose board shows the request: a whole
   district ticked, or any thana in the request's district (Q-046 item 1) — wider than NTF-03 and the hotline, which
   reach the request's own thana or district. The same people as NTF-03 otherwise: approved, active, verified number,
   no block either way with the family, same world (practice reaches practice people only).
2. **Each once, never the requester.** **A.** An admin who is also on duty gets one alert. A person never gets
   "No donor yet" about their own request (an admin who posted it included), as NTF-03 (Q-044). Admins are not
   filtered by blocks (moderation duty), as before.
3. **A released claim** (Q-046 item 7). `escalate` skips a claimed request and nothing ran it again. **A.** Releasing a
   claim plans escalation for its time — S-10 × S-09 after the search started (publish or reopen), when the final
   wave's interval ends on schedule — or straight away if that has passed. It still needs the final wave sent, no
   donor confirmed, nobody on the case and no escalation yet in this search, so it fires once.
4. **Words.** **A.** NTF-07 in each person's language; the volunteer who released it is told too if on duty there.
**Recommendation: A for 1–4.**
**Decision 2026-11-29 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-048 · 2026-11-29 · P3 · Gaps in Find donors / Ask / opt-in reveal (F-705, story V10, SCR-V03 item 4, specs §6.4)
1. **Which groups.** "Group default = compatible per PRD §5.2". **A.** The exact group plus every red-cell-compatible
   group for whole blood (as the final wave), exact only for platelets; "Any group" and "Not sure" search every group.
   The group filter narrows within those only — a volunteer can never ask an incompatible donor.
2. **Area.** **A.** The request's thana (default) or its whole district; one thana or district id per search.
3. **Who never shows.** **A.** The family, the volunteer themselves, anyone blocked either way with the family or the
   volunteer, hidden or not-live donors, donors of an unknown group, and the other world (practice ↔ real).
4. **What a row shows.** **A.** First name, group, thana, last active **to the hour** (never a live trace), eligible
   now (age + interval for this component), already asked (any response for this request: a wave or a volunteer),
   "Can be called" (V10 opt-in) and whether Ask is possible now. Never a number. At most 50 rows, askable first, then
   eligible, then the exact group, then most recently active.
5. **When Ask is refused.** **A.** The donor's own choices decide as for a wave: available, platelet opt-in, interval,
   travel range from their own area, verified-only, daily alert cap, quiet hours (urgent override for "now"). Refused →
   ERR_NOT_ELIGIBLE; the volunteer only sees "This donor can't be asked for this request right now." (a block is never
   named). Asked already → nothing again. Only accepted asks count toward the 10 per request (all volunteers together).
6. **The ask itself.** **A.** A response row (wave 0, `viaVolunteerId`) and NTF-02 in the donor's language with the
   same body as NTF-01 (units, time, distance); the donor answers on the usual alert screen and the normal flow follows.
7. **Reveal.** **A.** Only a donor who opted in (`volunteersMayCall`), live, not blocking the volunteer, on an open
   request; reason 5–200 characters (VAL-18); one `contactReveals` row (volunteer_optin_call), audit
   `volunteer_optin_revealed`, S-24 volume check — the same path as every other 📞 function.
8. **Limits and logs.** **A.** 30 searches an hour per volunteer; each search writes audit `volunteer_donor_search`
   (filters + result count, no names or numbers) and the event.
9. **Copy.** The screen needs labels specs did not list. **A.** Added to SCR-V03 "Copy (Find donors, Q-048)": group,
   compatible groups, area, whole district, the three switches, eligible / not eligible yet, can't be asked now, can't
   ask (error), last active (hour / hours / days / over a month) and "Candidates already asked".
**Recommendation: A for 1–9.**
**Decision 2026-11-29 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-049 · 2026-11-29 · P3 · Gaps in Privacy & my data (SCR-M07, F-603, story D07, PRD §5.9, specs §6.1)
1. **What "deletion_pending" does at once.** Specs only say "status deletion_pending". **A.** From the moment the
   person confirms: every number of theirs still showing stops (all their `contactReveals` end now); a volunteer goes
   off duty and their claims are released (the escalation runs as after any release); their donor profile stops
   matching and a confirmed or standby place goes to the next donor (as a withdraw); their open requests close as
   "not needed". Cancelling restores `active` only — closed requests stay closed, duty and alerts start again as the
   person chooses.
2. **Who may delete.** **A.** An active account (consent current). Frozen, suspended and banned accounts ask the team
   (helpline / email) — a pending review is not erased by the person under review. Practice accounts may delete too.
3. **The purge (S-27 days later).** **A.** Deleted: profile, donor profile, volunteer application, phone checks, the
   person's blocks, push tokens and web-push devices, notifications, download files, any invitation for their number,
   and the sign-in itself (Better Auth sessions, accounts, user). Their requests keep only anonymous facts: patient
   name, ward, note, contact number and slip photo removed, `personalDataPurgedAt` set. Kept with ids only: responses
   (anonymous counts), contact-reveal records, consents and the audit log (12 months, PRD §5.9), reports. Audit
   `deletion_completed` by the system.
4. **When it runs.** **A.** Planned at the moment of the request (specs "purge scheduled at +S-27 days") and checked
   again by the daily 03:00 retention run (safety net; follows a changed S-27). A purge runs only while the account is
   still pending from that same request and it is due, so a cancelled deletion never runs.
5. **Download file.** **A.** JSON, a whitelist of the person's own fields: profile (with their own number), donor
   profile (place names), volunteer application, their requests (with the number they typed), their responses (request
   date, group, component, hospital only), consents. Never another person's name, number or id. 2 a day; the link and
   the file are deleted after 24 hours; audit `export_created`.
6. **Who has my number.** **A.** Every reveal of the person's number, newest first (at most 100): the viewer's first
   name, their role in it (family / donor / volunteer / admin, from the reveal's reason), the request's date and
   hospital (none for an admin look-up), and until when. Past ones stay listed.
7. **Copy.** **A.** Added to SCR-M06/SCR-M07 (Q-049): the settings row, the request line, "not for a request",
   "until", the download text, the ready line, "Open the file" and the twice-a-day message.
**Recommendation: A for 1–7.**
**Decision 2026-11-29 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-050 · 2026-11-29 · P3 · Automatic flags: money words and request farming (F-803, story A02, G-09, G-10)
Specs ask for a "money-word check → moderation flag (non-blocking)" on `requests.create` and A02 for "request-farming
patterns (many groups / hospitals / reveals, requests never closed)", but give no word list and no numbers. Reveal
volume (S-24) was settled in Q-036 and is built.
1. **Money words.** **A.** A setting `moneyWords` (admins edit it with the other settings in P5): payment services,
   money and paying in English, Banglish and Bangla — bkash\*, bikash\*, nagad\*, rocket, upay, money, cash, taka\*,
   tk, pay, paid, payment\*, send money, fee, fees, cost\*, ৳, বিকাশ\*, নগদ\*, রকেট\*, টাকা\*, পেমেন্ট\*, ফি,
   খরচ\*, হাদিয়া\*, সম্মানী\*, বখশিশ\*. Case doesn't matter; an entry matches a whole word, or with `*` any word
   starting with it (Bangla endings: টাকার, বিকাশে); digits and symbols next to it don't join it ("500tk", "৳৫০০").
   Read in everything typed on a request — patient name, ward, place, note — at posting and when the note changes.
   **B.** A fixed list in the code — nobody but the developer could change it. **C.** Ask the AI — PRD §6: AI is a
   suggestion, and the check must work with AI down.
2. **Request farming.** **A.** A setting `requestFarmingFlag` = {days: 30, groups: 3, places: 3, donors: 15,
   unclosed: 3}: over one person's requests created in the last 30 days (the new one included), 3 different blood
   groups ("any" and "not sure" don't count), 3 different hospitals (a thana when no hospital was chosen), 15
   different donors' numbers received through confirmed slots, or 3 requests left to close by themselves (auto-closed
   `expired`). A family with one patient — even monthly thalassemia transfusions — stays under every line.
   Checked when a **member** posts; requests posted by volunteers and admins are not read for farming (they post for
   many families by design; their own reveals are covered by S-24).
3. **Severity, repeats, no blocking.** **A.** Both `medium` (between a report's `high` "asked for money" and `low`
   "other"). One open `money_mention` item per request and one open `request_farming` item per person; after a
   decision, a pattern still there flags again at the next posting. The check runs in its own job after the request
   is saved (`internal.flags.checkRequest`), so a flag never delays, blocks or fails a request (F-803, A02). New index
   `moderationItems.by_subject_kind` (additive; no production data yet).
4. **Notifications and audit.** **A.** No push for a flag — they wait in the queue (P5); NTF-17 stays for reports and
   volunteer applications, so admins aren't woken for a word like "cost". No audit row (the item is the record; the
   audit list §6.9 has no flag action), as for S-24.
**Recommendation: A for 1–4.**
**Decision 2026-11-29 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-051 · 2026-11-29 · P3 · Code review of PR #13: claims, suspensions, the search area and two limits
The review of P3 found gaps where specs say what must hold but not how. Each is settled as below.
1. **A claim must not outlive the volunteer.** When a volunteer is suspended, banned, frozen ("asked for money", or by
   the operations CLI) or leaves the volunteer role, they go off duty **and** every open request they claimed is
   released (the escalation is planned again, as after "Release") — as deletion already did. A reopened request keeps
   its old claim only while that volunteer is still approved, active and in a volunteer role. New index
   `requests.by_claimed` (additive; no production data yet).
2. **Suspensions end by themselves** (specs §6.6 "End suspensions"): hourly, `statusUntil` passed → `active`, the
   reason cleared, the donor profile matches again, audit `status_changed` by the system. **No notification** — §6.6
   names none and copy may not be invented; the account simply works again. Duty and claims ended by the suspension stay
   ended. New index `profiles.by_status_until`.
3. **"Find donors" stays with the request.** The search accepts only the request's own thana or its district
   (`ERR_FORBIDDEN` otherwise); "Ask" and "Reveal number" accept only a donor the search could show — in the request's
   district, a group that can give. Otherwise the search would be the donor directory PRD §3.3 rules out.
4. **The last admin and deletion.** The last active real admin can't start deleting their own account
   (`ERR_LAST_ADMIN`, "There must always be at least one admin."), like a role or status change. Practice admins can.
   An admin can't reveal the number of someone who is deleting their account (the promise is that it stops showing at
   once); SCR-A05 hides **Reveal number** for them.
5. **Board pages.** The 100-per-call cap is removed: the board is read whole for its order anyway, so "Show more" now
   always reaches the next requests (CLAUDE.md rule 8).
6. **Limits as settings** (CLAUDE.md rule 9, PRD §5.8 "Volunteer donor searches per hour 30; Ask this donor per
   request 10"): new settings `volunteerDonorSearchesPerHour` (30, 1–200) and `askDonorPerRequest` (10, 1–50). The
   download limit (2 a day) stays a fixed abuse limit, as written in the specs §6.1 table (like reports 10 a day).
7. **The hotline job belongs to one search**, like the escalation (Q-037): a job planned before a close and reopen
   does nothing; the new search waits its own S-13.
**Decision 2026-11-29 (developer's standing instruction "do the recommendations"): as above.** Status: 🟦 applied

### Q-052 · 2026-11-29 · P4 · AI intake, redaction, alert guide and outbox: the open details
P4's sources leave these open. Proposed in the P4 plan; the developer approved the plan ("ok, approved").
1. **Illness list (PRD §6.2 rule 3)** is a constant in the code (`DIAGNOSIS_WORDS` in `convex/rules/redaction.ts`),
   not a setting — emptying a setting must never weaken privacy. It covers the PRD examples plus common conditions in
   English, Banglish and Bangla (cancer, kidney, operation, সিজার, ডেলিভারি, দুর্ঘটনা…). Dengue and platelets are
   never on it: the request needs them.
2. **Name labels (rule 2)** are the PRD labels plus the honorifics Bangladeshi names start with (Ms., Md., Mst., মোঃ,
   মোছাঃ, মিসেস, মিস্টার) and the Banglish spellings (rogi, rogir nam, nam, naam). The text after a label goes up to
   the next comma, line break, `।`, `;` or `|` — even when that removes more than the name (the rules parser has
   already read the full text). "Hospital name" / "হাসপাতালের নাম" is a place and stays. A contact name in brackets
   or after a dash right behind a phone number goes too. A name with no label cannot be found by code; the box asks
   people not to write names (`request.aiNotice`). The removed values are never returned, only counted.
3. **S-29 "AI calls per request"** (`aiIntakeCallsPerRequest`, 2) is counted per person and draft: `intake.parse` gets
   the draft's `clientId` (the one `requests.create` later uses) as an extra argument. The 10-per-hour limit stays.
4. **Rules first, AI fills the gaps.** The AI only fills fields the rules parser left empty; it never overwrites one.
5. **AI switched off** (`ai.features.intake` off): "Fill the form for me" stays and fills from the rules only, with no
   AI wording (`request.aiNotice` hidden); missing required fields → `request.aiMissing`. Specs §3.2 said to hide
   the button; the admin copy `admin.aiOff` says "the app uses the non-AI version", and voice needs the button to
   become a form. Specs updated. AI error / quota / timeout → `request.aiUnavailable`, as written.
6. **Brand steps (DEP-08)**: Claude drafts the EN/BN battery and notification steps; member 3 checks them on the test
   phones. The iQOO is a Vivo phone, so the test phones cover Xiaomi (POCO, Redmi) and Vivo — the two brands the
   Definition of Done asks for.
7. **Intake samples (DEP-09)**: until member 3's 40 anonymised messages are in `tests/fixtures/intake.jsonl`, the
   tests use invented samples (test files only); the Definition of Done score waits for the real set.
8. **Outbox** covers what the emergency path writes: posting a request (`requests.create`) and answering an alert
   (`responses.accept` / `decline`), each deduplicated by its `clientId`.
9. **Parser signature.** `parseIntake(text, refData, now)`: no `lang` — one message often mixes English, Bangla and
   Banglish, so every rule runs on every message; `now` because "today" and "kal" depend on it and rules never read
   the clock. It also returns `hospitalCandidates` (specs §6.10 `intake.parse` returns them). The device has no
   hospital or place lists (`NO_REF_DATA`); the server matches hospitals and thanas. Specs updated.
10. **Time words** (Asia/Dhaka). Day: aj/ajke/আজ = today; kal/আগামীকাল = tomorrow; porshu/পরশু = the day after;
    `5/12` (day first), `5 December`, `৫ই ডিসেম্বর` (no year → the next one). Part of the day, when no hour is
    written: sokal/সকাল 09:00, dupur/দুপুর 13:00, bikal/বিকাল 16:00, sondha/সন্ধ্যা 18:00, rat/রাত/tonight 21:00.
    Hours: "10 tay", "১০টায়", "3pm", "10:30"; with a part of the day the hour follows it (bikal 4 = 16:00,
    rat 2 = 02:00 the next day); alone, 1–6 is afternoon/evening and 7–11 morning, the other half of the day used
    when that one has passed ("8 tay" at 10:00 → 20:00), marked low. "10 ta" / "১০টা" counts as an hour only next to
    a part of the day ("2 ta lagbe" counts bags). A date with no time → 12:00, like the Tomorrow chip; today with no
    time → Today; a time today that has passed → Now. "Ekhoni / এখনই / right now" → Now even with a day word;
    "urgent / জরুরি" → Now only when no day or time is written ("URGENT … today" → Today). More than 30 days ahead or
    in the past → nothing (VAL-08). Dengue with no component word → platelets.
11. **What `intake.parse` returns, in detail** (settled while building, under the standing instruction "do the
    recommendations"). `aiFields`: the fields the AI filled, so the form can mark exactly those "AI suggested"
    (CMP-AISuggestedField). `hospitalCandidates`: at most 10, in the `hospitals.search` shape (names, place ids, the
    thana's names), so the form can show the choice without a second call. `missing`: `bloodGroup` / `place` / `neededBy`. The AI's `hospitalName` may
    only narrow the hospitals the message named, never replace them; a hospital not in the list becomes the place
    name, with the AI's `area` as district and thana (not when the message names another district). The AI's
    `datetime` is Dhaka time unless it has an offset; earlier today → Now; another past day or beyond 30 days →
    nothing. An AI reply that finds nothing is not an error (no `aiError`). Thanas are matched on the server against
    the bundled places file (the one `seed-places` loads) and turned into ids by code, so a call never reads the
    whole places table. The AI quota day is the calendar day in Los Angeles (the free tier's reset). Specs §6.4
    updated.
**Decision 2026-11-29: as above (developer approved the P4 plan; #11 by the standing instruction).** Status: 🟦 applied

### Q-053 · 2026-11-29 · P4 · "Fill the form for me": the words specs does not give
**Question.** SCR-M02 names `request.aiFilled` ("We filled {{count}} fields") and `request.aiMissing` ("We couldn't
find: {{fields}}") but not the words for `{{fields}}`, nor a heading for choosing between hospitals when a message
names one that several fit ("Metro"), nor the one-field form of `request.aiFilled`.
**Options.** (a) Reuse the form's labels ("We couldn't find: Where is blood needed?, When is it needed?") — reads
badly. (b) Add short words for the three required fields, a "Which hospital?" heading and the singular toast.
**Recommendation.** (b): `request.missing.bloodGroup` "blood group" / "রক্তের গ্রুপ", `request.missing.place` "place" /
"স্থান", `request.missing.neededBy` "when it's needed" / "কখন লাগবে", `request.whichHospital` "Which hospital?" /
"কোন হাসপাতাল?", `request.aiFilled_one` "We filled {{count}} field. Please check it." (the Bangla is the same as the
plural). Member 3 reviews the Bangla with the rest of P4 (slice 9).
**Decision 2026-11-29 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-054 · 2026-11-29 · P4 · Web push (F-303): the details specs leaves open
**Question.** specs gives `push.registerWebSubscription` (upsert), the `webPushSubscriptions` table and "removed after
5 consecutive failures", and RB-8 puts the VAPID public key "also in the web build". Open: which endpoints to accept,
how many browsers per person, how long a push service keeps an alert, where the browser gets the public key, and
what "Fix" does on the web when the browser has blocked notifications.
**Options and recommendation.**
1. **Endpoints.** The server POSTs to whatever endpoint is registered, so accept only https URLs on the browsers' push
   services (`fcm.googleapis.com`, `*.push.services.mozilla.com`, `*.notify.windows.com`, `*.push.apple.com`), no
   port or credentials, ≤ 1,024 characters → `ERR_VALIDATION` otherwise. A member cannot make UDVASITO call other sites.
2. **Browsers per person: 5** (phone, laptop, office PC …); registering a 6th drops the oldest. An endpoint already
   known moves to the account now signed in.
3. **TTL:** a blood request 6 h (`urgency: high`), any other alert 24 h (`normal`). After that the push service drops
   it; the alert is still in the app.
4. **Public key:** served by `public.appConfig.webPushKey` from the Convex env (one place per environment, no rebuild
   when keys change) instead of `EXPO_PUBLIC_VAPID_PUBLIC_KEY` in the web build (removed from `.env.example`). VAPID
   contact `https://udvasito.com` (no personal email). One key pair per Convex deployment.
5. **Sign-out** in the browser unsubscribes there and removes that endpoint only — the person's Android app keeps
   its token (before this, `push.unregister` always removed the Android token).
6. **"Fix" on the web:** a browser that has *blocked* notifications can only be changed in its own site settings, so
   the SCR-D01 banner shows no button there until the alert guide (SCR-D07, next slice) gives the steps.
7. **Library:** `web-push` 3.6.7 (stable since Jan 2024, with types) rather than 4.0.0 (Nov 2026, ESM-only, no types).
8. **Delivery record:** the `notifications` row's channel is `expo` when the Android app got it, else `webpush`; a web
   push that no browser took sets `failed` (`failure: "webpush"`), so the admin numbers do not count it as delivered.
**Decision 2026-11-29 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-055 · 2026-11-29 · P4 · Alert guide (SCR-D07): the checks and words specs leaves open
**Question.** SCR-D07 lists two checks with ✅/⚠ ("Notifications allowed", "Push token registered") and a battery
guide, but gives no words for "Push token registered", for a check that is not done, for the "Open settings" button,
or for a browser that has blocked alerts; no function says whether a device is registered; and the battery state
cannot be read by the app at all (that needs a native module UDVASITO does not have).
**Options and recommendation.**
1. **Registered check:** a new member query `push.status({endpoint?})` → `{registered}` — a browser names its
   subscription (registered when it is the caller's), the Android app asks about the account's token. It never
   returns a token, an endpoint or anyone else's data.
2. **Words** (Bangla: standard translation, member 3 reviews): `alertGuide.registered` "Alerts set up on this
   device", `alertGuide.notYet` "Not yet" (shown beside ⚠, so the state is never colour or icon alone),
   `alertGuide.openSettings` "Open settings", `alertGuide.webBlocked` "Your browser is blocking alerts. Tap the icon
   left of the web address, then allow Notifications." "Fix" (`donor.alertsFix`) and "Try again" (`common.retry`)
   are reused.
3. **Battery:** shown as the brand's steps with "Open settings" (the app's own settings page), not as a ✅/⚠ check.
   The brand comes from the phone (`Platform.constants` Brand / Manufacturer — no new library): Redmi and POCO →
   Xiaomi, iQOO → Vivo, OnePlus → Oppo/Realme, itel → Tecno/Infinix, anything else → Other.
4. **Where it opens:** the SCR-D01 banner's "Fix" now opens the guide (Q-020's direct permission prompt moves into
   the guide), the banner also shows when the device is not registered (specs SCR-D01 point 3 "or token missing"),
   and the Donate tab gets a row "Make sure alerts reach you" so the guide can be opened again. After donor setup,
   a refused permission opens the guide (SCR-D02 states).
5. **"Home banner" in build-prompts P4 step 7** is read as the SCR-D01 banner: specs SCR-M01 has no alerts banner,
   and Home's first job is "Need blood" — a second warning there would push it down.
6. **Test alert:** NTF-18 on the `updates` channel (specs §6.8: only blood-request alerts use `blood-requests`),
   opening `/donor/alert-guide`; it is a normal `notifications` row, practice data for a practice account.
7. **iPhone:** on an iPhone or iPad browser outside the Home Screen app, the guide shows `alertGuide.ios` and the test
   button only; the Donate tab row is shown there too, and hidden in a browser with no push at all.
**Decision 2026-11-29 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-056 · 2026-11-29 · P4 · Offline outbox (F-207): what it keeps, and who reports a late answer
**Question.** Specs and roadmap P4 ask for a persisted outbox with "Waiting for network", dedupe by `clientId` and
"cached last data with 'Last updated'", but leave open: which actions go in it, what happens to an answer that arrives
after the person left the screen (or after the app was restarted), where "Last updated" is shown, and whether data the
server sent is cached on the device.
**Options and recommendation.**
1. **Which actions:** `requests.create`, `responses.accept`, `responses.decline` (the plan approved for P4). Donor
   availability keeps its optimistic switch (SCR-D01), outside the outbox.
2. **How:** the item is written to device storage first, then sent through the Convex client (which holds a mutation
   while the connection is down and sends it when it returns); it leaves the outbox when the server answers, success
   or error. After a restart the runner in `(app)/_layout` sends what is left with the same `clientId`, so the server
   returns the first result (one record). Items carry the profile id; only the signed-in person's are sent or counted.
3. **Late answers:** the screen that sent the action handles the answer while it is open (errors in place, as before).
   After the person left it, the runner shows a toast: "Sent" (a posted request also opens its page — SCR-M02 offline
   "when sent → navigate"), or `outbox.requestNotSent` / `outbox.answerNotSent` with the reason. The toast is the only
   place for that late error because the screen is gone; the request text says to post again.
4. **States on screen:** Post reads "Saving…" with "Waiting for network" under it while the connection is down (F-207
   *Saving… / Sent ✓ / Waiting for network*), "Posting… donors will be alerted in seconds" while it is up. The alert
   sheets show "Waiting for network" above their button.
5. **"Last updated hh:mm"** goes in `CMP-OfflineBanner` (every screen has it), as the time the connection dropped:
   the screens keep the last data the server sent while the app is open. Nothing the server sent is written to the
   device (it can hold revealed phone numbers and health data — PDPO 2025); an app opened with no connection shows
   its skeletons and the banner. The waiting count in the banner uses Bangla digits in Bangla.
6. **Privacy:** the outbox holds the person's own request (with the contact number they typed) on their own device
   until the server answers; sign-out removes it. It is never logged or sent anywhere else.
**Decision 2026-11-29 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-057 · 2026-11-29 · P4 · Intake evaluation (DEP-09): how a field counts as right, and where the AI run happens
**Question.** Roadmap §3 P4 asks for "≥ 85 % of fields correct with AI, ≥ 60 % with rules only" on the 40 messages in
`tests/fixtures/intake.jsonl` (§5.6), written to `docs/intake-eval.md`. The §5.6 example shows the fields but leaves
open: the allowed values (`neededBy` is shown only as `tomorrow_morning`), what "correct" means for a field the
message does not give, which clock relative times are read against, and how the AI run gets its key.
**Options and recommendation.**
1. **Fields:** the six of the §5.6 example, all required in every line: `bloodGroup` (a group, `any`, `not_sure`, or
   null when the message gives none), `component`, `units`, `hospital` (the English name from the hospital list, or
   null), `neededBy`, `isDengue`. `lang` is `bn`, `banglish` or `en`; an optional `source` is `text` (default),
   `paste` or `voice`, so the report can show pasted posts apart.
2. **Right = what the form shows after filling:** an empty group, hospital or time is right only when the message gives
   none; an empty component, bag count or dengue chip shows the form's default (whole blood, 1 bag, no dengue), as people
   see it.
3. **"When" labels:** `now`, `today`, `tomorrow`, `day_after`, `date` (a later day), optionally with
   `_morning` (05–12), `_afternoon` (12–17), `_evening` (17–21) or `_night` (21–05). A day alone accepts any time on
   that day. Every message is read as if sent at 08:00 Dhaka time on 2 Dec 2026, so runs compare.
4. **Where:** rules only runs on the developer's computer with `data/hospitals.csv`. With AI it runs as an internal
   action (`ai/evalIntake.run`) on the dev deployment, so `GEMINI_API_KEY` stays in Convex (CLAUDE.md rule 18). It does
   what `intake.parse` does (rules first, AI only when a required field is empty, redacted text only), writes no AI
   log, event or quota row (the set is not people's requests), and refuses production.
5. **The report** lists ids, fields and values only, never a message.
**Decision 2026-11-29 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-058 · 2026-11-29 · P4 · Code review of P4: a repeated "Can't help", and limits that stay in code
**Question.** The P4 code review (PR #14) raised two points that are not plain bugs:
(a) `responses.decline` takes no `clientId`. When the first reply is lost and the outbox sends the decline again
(Q-056), the server answers `ERR_ALREADY_RESPONDED` and the person is told their answer was not sent, although it was.
(b) Some limits are numbers in code, not `settings` rows (CLAUDE.md rule 9): browsers kept per person
(`WEB_PUSH_PER_PROFILE` = 5, Q-054), failed sends before a subscription is removed (`WEB_PUSH_MAX_FAILURES` = 5,
specs §7), `intake.parse` 10 an hour and `push.sendTest` 3 an hour (specs §6.4).
**Options and recommendation.**
1. **(a)** A decline sent when the person's answer is already "declined" returns `null` and changes nothing (no second
   event, no new reason). Any other answered state still gets `ERR_ALREADY_RESPONDED`, so a decline after an accept
   is still refused. No new argument: the API in specs §6 stays the same; its row says so.
2. **(b)** Keep them as named constants. They are the abuse limits written in specs' API tables and NFRs, not product
   rules of specs §5.2 / PRD §5.8 — the same line P1–P3 drew in `convex/_lib/rateLimits.ts`. If the team ever wants to
   tune one without a deploy, it gets a §5.2 row first.
**Decision 2026-11-29 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-059 · 2026-11-29 · P5 · Practice accounts before their phone signs in; PIN; removal; switching off
**Question.** Specs §6.4 says `admin.demo.createAccount {name, role, donorGroup?}` creates "the Better Auth user +
profile with `isDemo: true`". But a profile needs a date of birth and a real phone number (§1.9 rule 4: no fake
numbers), which exist only once the phone that will use the account onboards. Where does the account live until then,
and what do Remove and "switching off signs out all practice sessions" do exactly?
**Options and recommendation.**
1. **A small table `practiceAccounts`** `{practiceId, authUserId, name, role, donorGroup?, createdBy}` (additive;
   indexes `by_practiceId`, `by_authUserId`). `createAccount` (super-admin) creates the Better Auth user
   `p-NN@practice.udvasito.invalid` with its PIN and this row; the **profile is created at that phone's first
   onboarding**, where the server (never the client) sets `isDemo: true` and `practiceId` from the row. The sign-in hook
   accepts a practice address that has a row; any profile it has is a practice profile by construction.
2. **IDs** `P-01`…`P-10`, the lowest free one. **PIN:** 6 random digits from the crypto generator, hashed by Better
   Auth's own password hasher, returned once by the action, never stored in plain text or logged. **New PIN** replaces
   the hash and signs the account out everywhere.
3. **Remove** deletes the sign-in and its sessions at once, and the practice profile (if any) with the same code as an
   account deletion, without the 30-day wait (it is practice data, but it holds a real number).
4. **Switching the area off** deletes every practice session, and the auth wrapper refuses a practice profile while the
   area is off, so a sign-in token that has not expired yet stops working at once too.
5. The **wrong-PIN lock** (5 per ID in 15 minutes) is an abuse limit in `convex/_lib/rateLimits.ts`, like the other
   limits of specs' API tables (Q-058 b), not a §5.2 row.
**Decision 2026-11-29 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-060 · 2026-11-29 · P5 · Practice account roles and the optional donor group
**Question.** `createAccount` takes a role and an optional donor group. Which roles, and what do they do, when roles
normally come from the volunteer application (Q-043) and the donor group from donor registration?
**Options and recommendation.** Roles **member** or **volunteer**, never admin (the same rule as
`internal.admin.ops.setDemo`). A practice **volunteer** applies on the normal "Apply to volunteer" screen and the
application is **approved at once** (audit `volunteer_reviewed` by the system, reason "practice account"), so the phone
goes through the real volunteer steps (areas, number-display consent). The **donor group** pre-selects the blood group
in the donor form, which the person can change; the table shows the group from the donor profile once it exists.
**Decision 2026-11-29 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-061 · 2026-11-29 · P5 · Practice hospital and what "Reset practice data" removes
**Question.** SCR-A09 needs a practice hospital "placed at the venue's coordinates when known" but no function creates
or moves it. Reset lists requests, responses, notifications, contact reveals and events; practice reports, moderation
items and slip photos would then point at deleted requests.
**Options and recommendation.**
1. Switching the area on creates **"UDVASITO Practice Hospital" / "উদ্ভাসিত অনুশীলন হাসপাতাল"** (`isDemo: true`,
   type hospital) if it does not exist, in the pilot district's first city thana (by code), at that thana's
   point. A super-admin can move it to
   the venue (`admin.demo.placeHospital {lat, lng, upazilaId}`, audit `demo_hospital_placed`).
2. **Reset** also deletes the practice requests' reports, moderation items and slip photos, so nothing points at a
   deleted request. It runs in batches, keeps the accounts and the hospital, and writes audit `demo_reset`.
**Decision 2026-11-29 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-062 · 2026-11-29 · P5 · Volunteer coverage by hour: no event records it
**Question.** SCR-A01 card 6 shows "hours with no volunteer on duty in the last 7 days". The phase prompt says to stop
and ask if a metric needs data no event records: `volunteer_duty_changed` is written when a person switches duty, but
not when duty ends by itself (suspension, role removed, account deleted), so replaying events gives wrong hours.
**Options and recommendation.** Each 5-minute stats run counts the volunteers on duty now (index `by_duty`) and keeps
the highest count per hour in `dailyRollups` (`volunteers_on_duty`, dims `{hour}`). The strip shows an hour as covered
when any sample in it found someone on duty. Hours before the first sample show "no data yet", never "no volunteer".
Asked in the P5 plan; the developer answered "start p5".
**Decision 2026-11-29 (developer's "start p5" on the plan that asked it): as recommended.** Status: 🟦 applied

### Q-063 · 2026-11-29 · P5 · Admin screen copy that specs does not list
**Question.** Specs §3.6 gives only some labels for SCR-A01–A10 (for example `admin.bloodPool`, `admin.funnel`). The
screens also need labels such as the funnel steps, "Updated {{time}}", "Show as table", the moderation decisions, the
audit filters and the practice-area actions.
**Options and recommendation.** As in Q-043: Claude writes the missing labels in plain English with the standard Bangla
translation (memory rule "use the default Bangla translation everywhere"), uses the words specs already uses, adds them
to specs §3.6 under each screen, and the team reviews the Bangla with the rest of the copy.
**Decision 2026-11-29 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-064 · 2026-11-29 · P5 · Moderation decisions: what each one does, and who is told
**Question.** SCR-A03 lists the decisions (Dismiss · Warn user · Hide request · Suspend · Ban · Restore), says the
person is told with NTF-14 and that a decision "lifts or keeps automatic freezes as chosen", but not what each decision
changes, when a Dismiss should message someone, or what happens to a hidden request. Slips (F-209) come in P7.
**Options and recommendation.**
1. **Effects.** Warn: a message only. Hide request: the request closes as `removed` (a new close reason; donors still
   waiting or confirmed get NTF-09 "no longer needed", no "Did it happen?" prompt, the family cannot reopen it) and is
   hidden. Suspend (1–30 days; the panel offers 3/7/14/30 as SCR-A05) and Ban: as SCR-A05 (`status_changed` too, duty
   ends, donor `live` recomputed, last-admin rule, only a super-admin changes an admin). Restore: active again, the
   request un-hidden (it stays closed), contact details shown again.
2. **"Lift the automatic pause"** (switch, default on) for Dismiss, Warn and Hide request, only when **this item's**
   report froze the account or paused the request's contact details — a pause from another open item is never lifted
   by this one. Suspend and Ban replace the account pause.
3. **Who is told.** NTF-14 for every decision except a Dismiss that lifts nothing: a message about a dismissed report
   would tell the person they were reported and could put the reporter at risk (harassment, money scams). This is the
   one exception to the roadmap DoD wording "every moderation decision … notifies the person"; every decision still
   writes audit.
4. **Nobody decides an item about themselves** (as Q-043 for roles and status) — another admin must.
5. **Copy and indexes.** Labels added to specs SCR-A02/A03 (and the audit action names under SCR-A06, used by SCR-A03's
   audit log and by SCR-A06). New indexes `reports.by_item` and `auditLog.by_target` (additive; no production data).
   NTF-17 for a report now opens `/admin/moderation`. SCR-A03 shows no slip until slips exist (P7) — no dead control.
**Decision 2026-11-29 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-065 · 2026-11-30 · P5 · Audit log: whose rows each admin sees
**Question.** SCR-A06 shows the audit log to admins, and practice accounts can be admins (Q-059). Audit rows carried
no `isDemo`, so a practice admin would have seen real names, and real admins the practice noise (§1.9 rule 6).
**Options and recommendation.**
1. **Every audit row records its world** (`auditLog.isDemo`, optional → backfilled → required later, rule 15): the
   acting person's world, or for the system the world of what it acted on. An operator making or resetting practice
   accounts, and setting changes, belong to the real log. `writeAudit` requires it, so no writer can forget.
   Indexes `by_world` and `by_world_action`; rows before this change get their world from `migrations:auditWorld`
   (run once per deployment after the deploy that adds it).
2. **`admin.audit.list`** returns only the caller's world; asking for a person of the other world is `ERR_NOT_FOUND`.
   `to` is exclusive; the screen sends Asia/Dhaka days.
3. **The person filter** is a name you tap in the log, or SCR-A05's "Their actions in the audit log" (`?actor=`).
   A table on wide screens, one card per entry on a phone. Export stays hidden until it exists (if-time).
4. Copy added to specs SCR-A06.
**Decision 2026-11-30 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-066 · 2026-11-30 · P5 · AI controls: which switches, who changes them, what "today" means
**Question.** SCR-A07 lists five AI features with on/off switches, but this version has only Intake (the others come
with their features in P7). The switches and the free quota belong to the whole platform, and practice accounts can
be admins (Q-059). PRD §6.3 names an 80 % cut-off with no setting for it.
**Options and recommendation.**
1. **Only the features this version has are listed** (today Intake); the others appear with their features, so no
   switch does nothing (rule 8).
2. **A real admin changes a switch** (`admin.ai.setFeature`, audited `ai_feature_changed`, real world). A practice
   admin sees the same status read-only (`ERR_FORBIDDEN` on change) — the switch acts for everyone at once.
3. **"Today" is the quota day:** the free tier resets at midnight Pacific time; the screen shows the reset in Dhaka
   time. Counts and use are the whole platform's; the AI log shows the caller's world only (redacted input, first
   200 characters, no person's id).
4. **The 80 % cut-off is a setting** `aiFallbackPct` (50–99, default 80; specs §5.2). Under / over / full per model.
5. **Dashboard Alerts** show a feature that is off and the everyday model's use from the cut-off.
6. New indexes `aiCalls.by_world` and `aiCalls.by_feature_ok` (additive; no production data). Copy added to SCR-A07.
**Decision 2026-11-30 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-067 · 2026-11-30 · P5 · Free-tier usage: what we measure, how, and against which limits
**Question.** SCR-A08 lists measured values ("requests, notifications sent, AI calls per model per day, slip storage
bytes, events table size estimate, Cloudinary usage, EAS Update MAU") without saying where each number comes from,
which limit it is measured against, or what "requests" means. Cloudinary is not used yet (share cards are P7). The
70 / 90 % copy has the numbers typed in, but they are the S-30 settings.
**Options and recommendation.**
1. **Rows = the ADRs §3 services that have a place to watch**, in that order, each with a link to the provider's own
   dashboard (generic addresses — no account names in the public repo). Cloudinary joins with the share cards.
2. **Live:** the two Gemini models (today's quota day, as SCR-A07). **Nightly at 03:00 Dhaka** (`usage.measure`,
   the day that ended): pushes sent to the app / to browsers and failures; blood requests posted ("requests" — each
   one drives matching, waves and alerts, the main use of function calls, for which Convex has no free API); stored
   files; and the events table so far (rows, and a size estimate from their JSON, carried forward one day per run so a
   night reads one day of events). **Monthly, by hand:** EAS Update monthly active users, typed by a real admin from
   the Expo dashboard (`admin.usage.setEasUpdateUsers`, audited `usage_recorded`). Link only: function calls, reads
   and compute, EAS Build, Cloudflare, Sentry.
3. **The free limits are a setting** `usage.limits` (0.5 GB database, 1 GB files, 1,000 app-update users; decimal
   units so warnings come a little early). Statuses use S-30; the copy shows the setting's numbers (`{{pct}}`).
4. **Degradation:** the PRD §7 order and what is degraded now (AI switched off, AI over its cut-off). Images and
   non-essential pages have no switch yet.
5. **Dashboard Alerts** list rows from the warning share, except the Gemini models (the AI alert covers them from
   the AI cut-off, Q-066). Numbers are the whole platform's; a practice admin only views.
6. New index `usageCounters.by_service_metric_day`; new setting; new audit action (all additive; no production data).
**Decision 2026-11-30 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-068 · 2026-11-30 · P5 · Practice area page (SCR-A09): copy, account limit, venue point, reset scope
**Question.** SCR-A09 names its parts (switch, practice accounts with ID + PIN, practice hospital moved to the venue,
"Reset practice data", walkthrough, practice funnel) but gives only `admin.demo`, `admin.demoNote` and
`admin.practicePinOnce` as copy. It does not say how many practice accounts may exist, how the venue's point is
entered, what "Reset practice data" deletes, or who may do what.
**Options and recommendation.**
1. **Copy:** the SCR-A09 "Copy (Q-068)" block (switch, accounts, PIN dialog, hospital, reset, walkthrough, funnel),
   standard Bangla. The walkthrough summarises PRD §2.3 part 2 without its timings (those are settings, rule 9).
2. **Limit:** a setting `practiceAccountsMax` (default 10, 1–99). IDs are P-01… (lowest free number).
3. **Who:** admins view; real admins switch the area and reset; real super-admins create accounts, give a new PIN
   (old PIN stops, sessions revoked), remove accounts and move the hospital. A practice account only looks
   (`ERR_DEMO_ISOLATION` for any change).
4. **PIN:** made in an action from the crypto generator, shown once, stored only as Better Auth's password hash.
5. **Removal:** deletes the sign-in, and the practice profile through the normal deletion path (the real number given
   on that phone goes at once).
6. **Venue point:** a thana of the pilot district plus latitude/longitude typed from a map app, accepted only inside
   Bangladesh (20.5–26.7 N, 88–92.7 E); no phone location is read. The hospital is made with the first account, or
   when the area is switched on, once the pilot district is set.
7. **Reset scope:** practice requests with their responses, notifications, shown numbers, slip photos and practice
   reports/moderation items, and practice events — in batches. Accounts, profiles and the hospital stay. The
   practice funnel is recomputed at the end.
8. New table `practiceAccounts`, new setting, audit actions `demo_account_removed` and `demo_hospital_placed`
   (all additive; no production data).
**Decision 2026-11-30 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-069 · 2026-11-30 · P5 · Practice sign-in: what the server hook does exactly
**Question.** Specs `/api/auth/*` and D-R4 give the rule (practice accounts only, area on, sign-up off, 5 wrong PINs →
15-minute lock) but not: which attempts count towards the lock, what a refused sign-in answers, what happens to the
other Better Auth password routes in production, and whether the S-25 sign-up limit applies when judges onboard
together on the venue's network.
**Options and recommendation.**
1. **Only failed attempts count** (rate limit `practicePin`, 5 per ID per 15 minutes); a judge who types the right
   PIN never uses up a try. The lock answers with code `PRACTICE_LOCKED` → `signin.practiceLocked`.
2. **A refusal answers exactly like a wrong PIN** (unknown ID, area off, a real address outside staging tests), so it
   tells nobody whether an ID exists → the VAL-27 message.
3. **Outside staging tests (P-10)** sign-up and the change-password, reset-password, change-email and link/unlink
   routes are closed: the app never uses them, and a practice account must not change its PIN or attach a Google
   account.
4. **S-25 does not apply to practice onboarding:** a super-admin made each account (at most `practiceAccountsMax`),
   and judges share one network at the venue. Real onboarding keeps S-25.
5. While the area is off a practice account counts as **signed out** everywhere (`ERR_UNAUTHENTICATED`, also before
   onboarding). Before onboarding, `profiles.me` already flags it as practice so the practice banner shows.
**Decision 2026-11-30 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-070 · 2026-11-30 · P5 · Rule settings screen (SCR-A10 core): labels, descriptions, hidden numbers
**Question.** SCR-A10 asks for a table of all settings with "key, label, value, unit, description, 🩺 marker", but
specs gives no copy for the 68 labels and descriptions, no units, and two settings hold phone numbers (the helpline
and the WhatsApp verification number), which only 📞 functions may return (CLAUDE.md rule 2).
**Options and recommendation.**
1. **Labels** follow the PRD §5 rule names (S-01…S-37), in the same words the app already uses (a wave is a
   "search" / "খোঁজ", AI stays "AI"); the copy table is now in specs SCR-A10.
2. **Description** = the facts the code holds: allowed range and the PRD rule reference, plus "Default: …" when the
   value was changed. No free-text description per setting (it would repeat the label and drift from the PRD).
3. **Units** (years, kg, days, hours, minutes, seconds, km, %) come from a fixed map in the screen's pure helper;
   grouped settings show one line per field by its code name, like the key itself.
4. **Phone numbers never leave the server** here: the helpline and WhatsApp numbers show as "Set (number hidden)" /
   "Not set". A stored value outside its range is shown with a warning ("the app uses the default").
5. Practice-area admins may open it too (read-only platform rules, nothing personal).
**Decision 2026-11-30 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-071 · 2026-11-30 · P5 · First web load over budget: admin copy loads with the admin screens
**Question.** With the P5 admin screens the first web load reached 616 KB gzip (specs §7.1 budget: 600 KB). Two
causes: the 417 admin strings (`admin.*`) were inside the start-up language file every visitor downloads (~9 KB of
the Bangla file), and the practice screen imported the funnel from the dashboard, so Metro put the whole dashboard
into the shared start-up chunk (~9 KB). specs §1 says all strings are in `en.json` / `bn.json`.
**Options and recommendation.**
1. **Recommended:** `npm run copy:extract` writes the `admin.*` keys to `src/i18n/en.admin.json` / `bn.admin.json`
   and the rest to `en.json` / `bn.json`, as before. The admin and volunteer screens load the admin copy together
   with their code (`loadAdminCopy()` in `src/lib/i18n.ts`); a language switch then loads it for the new language.
   The backend merges both parts. A test makes sure `admin.*` keys are used only in `src/features/admin` and
   `src/features/volunteer`. No copy changes, no new dependency, nothing changes on Android.
2. The funnel moves to `src/features/admin/dashboardParts.tsx`, so the dashboard code stays in its own chunk.
3. Alternative: raise the budget. Rejected, because the budget protects members on slow phones and data.
**Result:** 598 KB gzip. Only ~2 KB is left, so P6 should move admin-only icons out of the shared icon file.
**Decision 2026-11-30 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-072 · 2026-11-30 · P6 · Landing and About pages: missing copy
**Question.** SCR-P01 names the header buttons, the section titles and the footer items but gives no copy for them.
SCR-P05 lists what About must show (mission, team, the 7 commitments, data credits, reviewer, GitHub, contact) but
has no text at all. The team members' names are not in the documents (vision §8 gives roles; only member 1 is named).
**Options and recommendation.**
1. **Copy tables added to specs SCR-P01 and SCR-P05.** The 7 commitments are PRD §6.4 word for word. The mission
   uses the vision's one-line pitch and the rules from PRD §3.3. The data credits are the real sources in
   `data/sources` (both MIT) and the Noto fonts (OFL). Bangla is the standard translation.
2. **Team by role, not by name**, until the team sends the names each member wants on a public page (a to-do for
   member 5 in the team list). No phone numbers, ever.
3. **Hidden until real:** the medical-review line shows only when `settings.medicalReviewer.name` is set; the Live
   impact block and the dengue strip appear with `features.impactNumbers` / `features.learnPages` (P7); the
   OpenFreeMap/OpenStreetMap credit appears with the pin map. No dead links, no placeholders (specs §1.9).
4. **Who sees the landing page:** web visitors who are signed out. A signed-in member goes straight to Home, and the
   Android app never shows it (SCR-P01 "Native: redirect"). The first-visit consent (G1) still runs when a visitor
   taps **Need blood** or **Become a donor** — the landing page itself needs no consent, as it collects nothing.
**Decision 2026-11-30 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-073 · 2026-11-30 · P6 · Download page: APK size and date
**Question.** SCR-P08 shows the APK's "version, size, date" (`download.apkMeta`), but specs §5.2 has settings only
for the version, the URL and the checksum.
**Options and recommendation.**
1. **Recommended:** two new settings, `apkSizeMb` (0–200, 0 = unset) and `apkDate` (`YYYY-MM-DD`, "" = unset),
   set by an admin with each release, like `apkUrl`. `download.apkMeta` is one sentence, so the line shows once both
   are set (never half a line). `public.appConfig` returns them, and the reviewer's name for About (Q-072).
3. **More → "Download / install app"** shows on the web always (the iPhone and computer guides apply there) and in
   the Android app once `apkUrl` is set (otherwise the page would have nothing for an Android phone).
2. Alternative: read the size from the file with a HEAD request. Rejected: GitHub Release links redirect and may not
   send a size across origins, and the date would still be missing.
**Decision 2026-11-30 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-074 · 2026-11-30 · P6 · "A timer-free build" for the usability test
**Question.** Build prompt P6 item 7 asks for "usability test support: a timer-free build". Nothing else in the
documents says what that build is: no on-screen timer, or no request timers (waves, the 30-second volunteer
fallback, auto-close) firing during the test?
**Options and recommendation.**
1. **Recommended: no separate build.** The test runs on the live platform in the **Practice area** (D-R4). Practice
   requests reach only practice donors and never send a real alert, so the request timers disturb nobody, and the times
   are measured on exactly what the public uses. The note-taker times each run with a phone stopwatch; the app shows
   no timer and records no timing (no new analytics). Between people an admin taps **Reset practice data**. Protocol,
   task card and the results table: `docs/usability-test.md`.
   **One change to the roadmap's task card:** "at CMCH" becomes "at UDVASITO Practice Hospital", because in the
   Practice area the hospital search shows only the practice hospital (practice and real data never meet). Finding it
   takes the same steps as finding CMCH.
2. A build with the request timers switched off. Rejected: it would test something the public never uses, would need
   new switches touching rule numbers (CLAUDE.md rule 9), and would spend a native build.
3. An on-screen stopwatch in the app. Rejected: it changes what the person sees and is a visible control nobody else
   needs (specs §1.9).
4. Run it on staging with Google sign-in and the real hospital list (task card unchanged). Rejected: every first-timer
   would need a Google account that has never used staging, and staging has no "reset" for the request limits.
**Decision 2026-11-30 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-075 · 2026-11-30 · P6 · First screen ≤ 3 s (LCP) on Lighthouse Slow 4G with a single-page app
**Question.** Specs §7.1 asks for the landing page `/` to reach LCP ≤ 3.0 s and Performance ≥ 70 on Lighthouse mobile
(Slow 4G, 4× CPU), measured on the Cloudflare preview. ADR-001 builds the web app as a single-page app
(`web.output: "single"`): nothing shows until the whole start-up script has arrived and run. Measured on the preview
(Lighthouse 12.8.2, mobile, Slow 4G):

| | Before P6: `staging.udvasito.com/sign-in` (1 run; no landing page yet) | After P6, on the preview: landing `/` (2 runs) | About (2 runs) | Sign-in (1 run) |
|---|---|---|---|---|
| First paint (FCP) | 10.0 s | **0.8–0.9 s** (the splash, in the HTML itself) | 0.8–1.0 s | 0.9 s |
| LCP | 10.7 s | **4.1–4.7 s** | 4.2–4.9 s (11.9 s before the fonts waited for it) | 4.7 s |
| Performance | 45 | **68–69** | 69–73 | 71 |
| Accessibility · Best practices · CLS | 100 · – · 0 | **100 · 96 · 0.008** | 100 · 96 · 0 | 100 · 96 · 0.002 |

The start-up script is 556 KB gzip (inside the 600 KB budget of specs §7.1).

What is left is the start-up script itself: 556 KB at Lighthouse's 1.6 Mbit/s is about 2.8 s of download before a
single line runs, then about 1 s of 4× slowed-down CPU. Most of it is the platform, not our screens: Expo Router
≈ 430 KB, React Native Web ≈ 283 KB, react-dom ≈ 175 KB, Convex ≈ 169 KB (minified, before gzip); UDVASITO's own code
is about 15 %. No amount of trimming our code reaches 3.0 s.
**Options and recommendation.**
1. **Pre-render the public pages** (`web.output: "static"`): the landing, About, Download, Privacy and Terms come as
   ready HTML, so the hero shows before any script runs (LCP ≈ 1.5 s expected). Needs a new ADR replacing ADR-001's
   choice (team approval, CLAUDE.md rule 1), making every screen safe to render without a browser, and an `app.config`
   change — so it waits for the next native build. About 1–2 days.
2. **Keep the single-page app for T0 and record the miss** in the P6 Definition of Done: the visitor sees the splash
   in about 1 s and the page in 4–5 s on Lighthouse's Slow 4G; Accessibility stays 100.
3. Load routes on demand (`asyncRoutes`). Rejected: experimental in Expo Router, changes `app.config`, and cuts only our
   15 % — the platform code still loads first.
**Recommendation: 2 now, 1 after judging** (with an ADR the team approves). Also noted: on the `*.workers.dev`
preview the console shows one refused request to the sign-in service (`get-session`, CORS). That is correct — the
preview's address is not a trusted origin; `staging.udvasito.com` and `localhost` show no error.
**Decision 2026-11-30 (developer's standing instruction "do the recommendations"): option 2 applied; option 1 waits
for the team and a new ADR.** Status: 🟦 applied (option 2) · ⬜ option 1

### Q-076 · 2026-12-01 · P7 · Duplicate warning and merge (F-208, F-707): the rules, what a merge does, missing copy
**Question.** Specs gives the duplicate-warning copy (SCR-M02), the setting S-31 (`duplicateWindowHours`), the
functions `requests.checkDuplicate`, `requests.publicView` and `requests.merge` (§6.2) and "Merge (if-time)" on SCR-V03,
but not: what counts as the same request when no hospital was chosen, which request a merge keeps, what happens to a
donor who answered both, who is told, the merged request's bags, the `{{time}}` words, and any copy for the volunteer's
merge list, the merged banner or the notification to the two families.
**Options and recommendation.**
1. **Same request (warning, R12):** an open request (live or covered, not hidden) in the same area (real or practice)
   with the same blood group — never "Not sure" — and the same hospital, posted within S-31 hours; without a hospital,
   one also without a hospital in the same thana. The newest one is shown. My own requests count too ("Yes, open that
   request" then opens my own request, SCR-M03); anyone else's opens the anonymised `/r/<slug>` (P-12). The check never
   blocks posting: offline, on an error or after 3 seconds the request is posted as usual.
2. **`/r/<slug>` with only `duplicateWarning` on:** the anonymised card (group, component, bags, hospital or place,
   thana, needed-by, status, bags arranged) — no names, no numbers, no buttons yet; "I can help", the share preview and
   the report link come with `sharedLinks` (P7 #2). A request merged into another shows the one it was merged into.
   With both switches off the page is "not found". `publicView` returns the hospital and area names in both languages
   so the page can follow `?lang`.
3. **Merge suggestions (V06, rules only):** on SCR-V03, open requests with the same group, component and place (as 1)
   posted within S-31 hours of this one, newest first, at most 5. The AI hint (PRD §6 F-208 row) waits — rules only.
4. **What a merge does** (`requests.merge {fromId, intoId}`, volunteers and admins on their board): both open, same
   area, group, component and place, not the same request. Every donor answer on `from` moves to `into`; a donor who
   answered both keeps the stronger answer (confirmed > standby > accepted > declined, withdrew, not responding >
   opened > notified — a "no" outranks an alert never answered; a tie keeps the one on `into`; changed in the review,
   see below) and the other is removed — so nobody holds two places for one patient. Confirmed donors who move share contact details with `into`'s family exactly as after a "yes" (S-23 limit,
   paused while contact details are paused; NTF-04). `into` needs the larger number of bags and keeps its own
   needed-by; dengue if either was. Standby donors move up and the search goes on if places opened. Confirmed donors
   beyond the bags stay confirmed (they were promised the family's number). `from` closes as `merged` with
   `mergedIntoId`: no "no longer needed" alert (its donors moved), no "Did the donation happen?". Both families get
   NTF-19. Event `requests_merged`, audit `requests_merged`.
5. **New copy** (standard Bangla, member 3 reviews):

| Key | English | বাংলা |
|---|---|---|
| `time.justNow` | just now | এইমাত্র |
| `time.minutesAgo` | {{count}} min ago | {{count}} মিনিট আগে |
| `time.hoursAgo` | {{count}} h ago | {{count}} ঘণ্টা আগে |
| `publicRequest.title` | Blood request | রক্তের অনুরোধ |
| `request.closed.merged` | Joined with another request for the same patient. Donors who said yes now help there. | একই রোগীর আরেকটি অনুরোধের সঙ্গে যুক্ত করা হয়েছে। যে রক্তদাতারা রাজি হয়েছিলেন, তাঁরা এখন সেখানে সাহায্য করছেন। |
| `request.openMerged` | Open that request | সেই অনুরোধটি খুলুন |
| `volunteer.duplicates` | Possibly the same patient | সম্ভবত একই রোগী |
| `volunteer.postedAt` | Posted {{time}} | {{time}} পোস্ট হয়েছে |
| `volunteer.mergeHere` | Move its donors here and close it | এর রক্তদাতাদের এখানে এনে সেটি বন্ধ করুন |
| `volunteer.mergeTitle` | Merge these requests? | অনুরোধ দুটি একত্র করবেন? |
| `volunteer.mergeBody` | The other request closes. Its donors move to this request, and both families are told. | অন্য অনুরোধটি বন্ধ হবে। এর রক্তদাতারা এই অনুরোধে আসবেন, আর দুই পরিবারকেই জানানো হবে। |
| `volunteer.mergeConfirm` | Merge | একত্র করুন |
| `volunteer.merged` | Requests merged. | অনুরোধ একত্র করা হয়েছে। |
| `audit.requests_merged` | Requests merged | অনুরোধ একত্র করা হয়েছে |
| NTF-19 to `from`'s family, title | Your request was joined with another | আপনার অনুরোধটি আরেকটির সঙ্গে যুক্ত হয়েছে |
| NTF-19 to `from`'s family, body | A volunteer found another {{group}} request at {{hospital}} for the same patient. Donors are now gathered there. | একজন স্বেচ্ছাসেবক একই রোগীর জন্য {{hospital}}-এ {{group}} গ্রুপের আরেকটি অনুরোধ পেয়েছেন। রক্তদাতাদের এখন সেখানে একত্র করা হয়েছে। |
| NTF-19 to `into`'s family, title | Another request for your patient was joined to yours | আপনার রোগীর আরেকটি অনুরোধ আপনারটির সঙ্গে যুক্ত হয়েছে |
| NTF-19 to `into`'s family, body | Donors who answered it now help your {{group}} request at {{hospital}}. | সেখানে সাড়া দেওয়া রক্তদাতারা এখন {{hospital}}-এ আপনার {{group}} অনুরোধে সাহায্য করছেন। |

NTF-19 opens `/request/{id}` (each family its own request; the merged one shows `request.closed.merged` with
`request.openMerged`), channel `updates`; the same person posting both gets only the `into` message.
**Recommendation: all five as written.**
**Decision 2026-12-01 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

**Code review of PR #19 (2026-12-01) — what changed, applied under the same standing instruction:**
- **Blocks and frozen accounts in a merge.** A donor blocked either way with `into`'s family, whose account is not
  active, or who posted `into` does not move: the answer stays on the closed `from`, and the donor hears NTF-09 "No
  longer needed" (as when a family closes with "No longer needed", Q-023). Matching, accepting and standby already keep
  such people apart; a merge now does too.
- **NTF-19 place for `from`'s family:** the hospital, or without one only the thana — never the place the other family
  typed (as `checkDuplicate` and `/r/<slug>`).
- **Ranking:** a "no" (declined, withdrew, not responding) now outranks an alert never answered (opened, notified), so a
  donor who said no to one request for this patient is not shown as still deciding on the other.
- **`from`'s family keeps its donors in view.** A moved answer keeps `mergedFromId` (new optional field on `responses`;
  additive, production never deployed), and the merged request's page still lists the donors who said yes to it, with
  their numbers while the closed request's contact window lasts (the reveals were made for that request; nothing new is
  revealed).
- **Opening an old alert after a merge** still counts as opened from the push (the tapped notification moves with the
  redirect, and `markOpened` marks the tapped one).
- **No-hospital duplicates are looked up by thana** (new index `by_dup_area`), so the scan bound cannot hide a match.
- **Fixed numbers that are not rules (CLAUDE.md rule 9).** These are engineering bounds, not product rules, and stay in
  code with a comment: how many rows one duplicate lookup reads (50 per status), how many merge chains are followed (3),
  how many merge suggestions SCR-V03 lists (5, item 3 above) and how long SCR-M02 waits for the check before posting
  anyway (3 s, item 1 above). The product rule — the window — is S-31 in `settings`. Same treatment as Q-037's
  "last 7 days" (a named, documented constant).
- **Specs §6.9** now lists `requests_merged`.

### Q-077 · 2026-12-01 · P7 · Shared links and the appeal card (F-1002, F-1005): the "I can help" path, the card, missing copy
**Question.** Specs gives SCR-P02 ("I can help → consent → sign-in → donor setup (pre-filled group) → eligibility
check → accept"; report link), SCR-M05 (card, editable text, `share.addMyNumber`, Share / Copy link / Copy text),
`requests.shareCard {requestId, lang, includeMyNumber}` and `GET /r/:slug` (Open Graph tags + a meta refresh to the app
route), but not: how someone who was never alerted answers, what a link report is about, how the card is drawn, how the
owner's number gets into the text without the server returning it, the Bangla OG title, or copy for the share screen.
**Options and recommendation.**
1. **"I can help" from a link** (SCR-P02, shown while the request is live): opens `/help/<slug>`, an app route, so the
   usual gates run with `?next=` (consent → sign-in → onboarding). `responses.linkCheck {slug}` (member, read-only)
   says what happens next: my own request → it opens; closed → `publicRequest.closed`; blocked either way →
   `errors.ERR_BLOCKED`; not a donor → donor setup with the request's exact group pre-filled (`?group=`, never "Any" or
   "Not sure") and `?next=/help/<slug>`; already answered (alerted earlier, or said yes) → my alert `/alerts/<id>`; not
   eligible → the reason in `errors.ERR_NOT_ELIGIBLE` words (a profile that is not live shows the "not receiving
   requests" banner with its fix) and **Share request**; else the card with **I can help** → the same sheet as an alert
   (self-check, call mode). `responses.acceptFromLink {slug, clientId, selfCheck, callMode}` writes the answer only
   when the donor confirms — no row for someone who only looked, so an abandoned link never shrinks the next wave —
   and runs exactly `responses.accept`'s checks (closed, blocked, eligibility, slots, contact sharing). The answer is a
   `wave: 0` response with no volunteer; "asked by a volunteer" now reads `viaVolunteerId` (no schema change). Distance
   is not checked: the donor chose this request. Event `donor_accepted` with `{wave: 0, viaLink: true}`.
2. **Report link:** `/report/<slug>` (signed in) opens the usual report sheet about the person who posted it;
   `reports.createForLink {slug, reason, details?, block}` files it like `reports.create` but without the "met through
   the request" condition — and so without automatic freezes unless the reporter really did meet them on it (confirmed
   donor). My own request cannot be reported. Same 10-a-day limit.
3. **The card** (1200 × 630, also the link preview `og:image`): a signed Cloudinary URL — red band with the white
   logo, then group + component, bags, hospital (else the thana; never typed text, P-12), the area, "Needed by …"
   (absolute time) and the short link; Noto Sans Bengali Bold for both languages. No phone, ever. The base picture
   (`public/share-card-base.svg`) and the font are uploaded once, by the first share, with overwrite off; if Cloudinary
   is not set up or fails, the screen shows the text only (template-only fallback). Signed URLs only, so turning on
   Cloudinary's "strict transformations" stops anyone else using our quota.
4. **"Add my number"** (off by default): the app adds `share.myNumber` with the owner's own number (from their profile)
   to the text on the phone; `shareCard` never returns a number (CLAUDE.md rule 2), so its `includeMyNumber` argument
   is dropped. The text is editable; `requests.markShared {requestId, how, withNumber}` logs `request_shared` when the
   owner shares or copies.
5. **AI polish of the text** (F-1005, PRD §6) has no prompt in specs §6.10: it comes later with the FAQ assistant
   (P7 #6), which builds the same daily cap and fallback. Until then the fixed template is the text — the AC's "AI off"
   path. US-R11's AI criterion stays open.
6. **Link previews:** the Cloudflare Worker serves `/r/<slug>` itself: it fetches the app page and
   `GET <convex-site>/public/request/<slug>?lang=` (title, description, card URL; 404 while `sharedLinks` is off or the
   request is practice/hidden) and writes them into the page's `og:` and `twitter:` tags. No meta refresh: the page
   *is* the app route (a refresh to itself would loop). Any failure serves the page unchanged.
7. **Where the owner shares from:** **Share request** on SCR-M03 while the request is open, and step 2 of "No matching
   donor" (`request.noDonors.step2`), both only while `sharedLinks` is on. SCR-M05 moves the request route to
   `/request/[id]/index` + `/request/[id]/share`.
8. **Group words in shared text:** as alerts ("A−", `blood.any`); a "Not sure" request leaves the group out.
9. **New copy** (standard Bangla, member 3 reviews):

| Key | English | বাংলা |
|---|---|---|
| `publicRequest.ogTitle` | {{group}} {{component}} needed · {{hospital}} | {{group}} {{component}} প্রয়োজন · {{hospital}} |
| `share.myNumber` | Contact: {{phone}} | যোগাযোগ: {{phone}} |
| `share.cardAlt` | Picture of your request to share | শেয়ার করার জন্য আপনার অনুরোধের ছবি |
| `share.cardFailed` | The picture couldn't be made. You can still share the text and the link. | ছবিটি তৈরি করা যায়নি। আপনি তবুও লেখা ও লিংক শেয়ার করতে পারেন। |
| `share.textLabel` | Text to share | শেয়ার করার লেখা |
| `share.share` | Share | শেয়ার করুন |
| `share.copyLink` | Copy link | লিংক কপি করুন |
| `share.copyText` | Copy text | লেখা কপি করুন |

**Recommendation: all nine as written.**
**Decision 2026-12-01 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied
**Addendum 2026-12-01 (while building; small choices inside the decision above, no new rule or copy):**
- **Practice:** shared text and the card of a practice request start with "PRACTICE · " (`common.demo`), so a
  practice share can never pass for a real appeal (CLAUDE.md rule 6). The link preview (`GET /public/request/<slug>`)
  answers 404 for practice requests, so the Worker serves the page without `og:` tags.
- **"I can help" from a link** calls `responses.acceptFromLink` directly, not through the outbox (its kinds are the
  three core ones; the screen behind it needs the connection anyway). The sheet's one `clientId` keeps a retry from
  answering twice.
- **Donor setup from a link:** the request's group (`?group=`) is pre-selected before a practice account's group
  (Q-060); the person can change it. `?next=` goes through `safeNext` and back to `/help/<slug>` — also via
  "verify your number".
- **"Add my number"** shows only when the profile has a number; it is written as `01712-345678` (the contact card's
  form, Western digits even in Bangla text) so phone apps recognise it. Only `{how, withNumber}` reaches the server.
- **Share** uses the phone's share sheet (Web Share on the web); a browser without it copies the text instead, counted
  as `copyText`. A picture that fails to load in the app shows `share.cardFailed`, like a missing one.
- **The edited text** belongs to the language it was made in: switching the app's language starts from the new
  language's text.
- **Routes:** `/request/[id]` is now `app/(app)/request/[id]/index.tsx`, next to `share.tsx`; the URL is unchanged. A
  frozen account cannot open `/request/<id>/share` (G6 allows only `/request/<id>`), and the button is not shown to it.
**Review fixes 2026-12-01 (PR #20 code review; small choices inside the decision above, no new rule or copy):**
- **A report from a link** never freezes anyone by itself (`fromLink` in `rules/reports.ts`): a stranger who only saw
  the link did not meet the family. The usual automatic action stays for a reporter who really answered the request
  (a confirmed donor), as item 2 says. The team still reviews every report.
- **A merged link** (Q-076: the family's request was merged into another family's) reports the person who **posted**
  it; when both requests are the same family's, the one people answered. The family's own link — either request of a
  merge — shows **Your request** (`home.myRequest`, to My request) instead of "I can help" and "Report a problem";
  `/report/<slug>` opens My request, and the server refuses both (`ERR_FORBIDDEN` / `ERR_NOT_FOUND`).
- **"Not sure" requests** show no "I can help" (no donor can match until the family knows the group,
  `request.notSureNote`); the server answers "not eligible" with the group reason if someone opens `/help/<slug>`.
- **The share screen** shows the text and the link at once (`requests.shareInfo`, a query); the picture
  (`requests.shareCard`) follows when Cloudinary has drawn it.
- **All bags arranged** (`covered`): nothing left to ask for, so **Share request** is hidden, the share screen says
  `requestStatus.covered`, `shareCard` and `markShared` refuse (`ERR_REQUEST_CLOSED`), and the link preview's
  description is `requestStatus.covered` ("All bags arranged") with no picture — never "1 bag needed".
- **The link preview's picture** is included only after one quick check (≤ 1.5 s, no upload) that Cloudinary shows
  it: WhatsApp and Facebook keep the first preview they get, so a broken picture would stay. The picture exists once
  the family has opened the share screen in that language.
- **`viaLink`** on `donor_accepted` is set only for an answer that came from the link (no alert, or a link answer
  before); a donor who was alerted and then opened the link counts as their wave.

### Q-078 · 2026-12-01 · P7 · Campus QR codes and sign-ups per drive (F-708, US-V07): who makes drives, the QR screen, counting, missing copy
**Question.** Specs has the `campaigns` table (`{code, name, institution?, active}`, index `by_code`), the `?c=<code>`
capture (P1: kept on the profile only when it names an active campaign), the switch `features.campaignStats` and the
dashboard's 30-day "code · n" list. US-V07 asks for "a QR code / link with a campaign code" and sign-ups per
campaign. Not specified: who makes a campaign and where, the QR screen, how the QR code is drawn (ADRs name no
library), how sign-ups per drive are counted, the Practice area, validation and copy.
**Options and recommendation.**
1. **Who:** admins start a drive (code, name, institution), rename it, end it and reopen it. A drive is never deleted
   (profiles keep its code), and its code is fixed once made (posters are printed with it). Approved volunteers see the
   open drives and show or share the QR code at their stall. Every change writes audit `campaign_saved
   {code, change: created | renamed | ended | reopened}`.
2. **Screens:** SCR-V07 `/volunteer/drives` (the list; admins: **New drive**) and SCR-V08 `/volunteer/drives/[code]`
   (a large QR code of `<site>/?c=<CODE>`, the link, "{{n}} signed up" live, **Share link**, **Copy link**, and on the
   web **Download QR code**, an SVG for posters; admins: **Edit**, **End drive** / **Reopen drive**). An ended drive
   shows `admin.drives.ended` and no QR code. They are reached from the Volunteer screen's links (next to "Verify
   someone in person") and the dashboard's tools. Only while `campaignStats` is on; otherwise the links are hidden
   and the routes are "not found".
3. **The QR code is drawn by our own code** (`src/lib/qr.ts`: byte mode, error correction M, versions 1–9 — the
   longest link is 56 characters, version 4–5), one SVG path with `react-native-svg`, already in the app. No new
   dependency and no outside QR service (it would see every drive link). Tested against matrices from a reference
   encoder.
4. **Counting:** a new optional counter `campaigns.signups` goes up by one when a **real adult** finishes onboarding
   with an **open** drive's code. Not counted: under-18s (no code is kept), practice accounts (their code is not kept),
   ended drives. Codes are saved in capitals and matched in any case (`?c=cu-sci-dec` counts). The drive screen shows
   the total since the drive started; the dashboard's 30-day list stays as it is. An account deleted later still
   counts (the sign-up happened).
5. **Practice area:** drives are real (posters, real sign-ups), so a practice account sees no link and the functions
   answer "not found" (CLAUDE.md rule 6). Practice accounts are never admins (Q-060).
6. **Validation:** VAL-28 code — 3–32 letters, digits, `-` or `_`, saved in capitals, unique; VAL-29 name — 2–60
   characters; the institution follows VAL-22.
7. **Functions:** `campaigns.list` and `campaigns.get {code}` (volunteer; volunteers list the open drives, admins all
   of them, open first; `get` also shows an ended drive, with the banner), `campaigns.create {code, name,
   institution?}`, `campaigns.update {campaignId, name, institution?}`, `campaigns.setActive {campaignId, active}`
   (admin). Schema (additive): `signups` optional and index `by_active`.
8. **New copy** (standard Bangla, member 3 reviews; the admin and volunteer copy bundle, Q-071). "Drive" is
   "ক্যাম্পেইন", as in "রক্তদান ক্যাম্পেইন":

| Key | English | বাংলা |
|---|---|---|
| `admin.drives.title` | Campus drives | ক্যাম্পাস ক্যাম্পেইন |
| `admin.drives.body` | Show a drive's QR code at your stall. Everyone who signs up from it is counted for the drive. | আপনার স্টলে ক্যাম্পেইনের QR কোড দেখান। এটি থেকে যাঁরা নিবন্ধন করবেন, তাঁরা এই ক্যাম্পেইনে গণনা হবেন। |
| `admin.drives.empty` | No campus drive is open right now. | এই মুহূর্তে কোনো ক্যাম্পাস ক্যাম্পেইন চালু নেই। |
| `admin.drives.emptyAdmin` | Start a drive to get its QR code. | QR কোড পেতে একটি ক্যাম্পেইন শুরু করুন। |
| `admin.drives.signups` | {{n}} signed up | {{n}} জন নিবন্ধন করেছেন |
| `admin.drives.statusOpen` | Open | চালু |
| `admin.drives.statusEnded` | Ended | শেষ |
| `admin.drives.scanHint` | Scan with a phone camera to sign up as a blood donor. | রক্তদাতা হিসেবে নিবন্ধন করতে ফোনের ক্যামেরা দিয়ে স্ক্যান করুন। |
| `admin.drives.qrAlt` | QR code that opens {{link}} | {{link}} খোলার QR কোড |
| `admin.drives.shareText` | Become a blood donor with UDVASITO — {{name}}: {{link}} | উদ্ভাসিত-এর সাথে রক্তদাতা হোন — {{name}}: {{link}} |
| `admin.drives.shareLink` | Share link | লিংক শেয়ার করুন |
| `admin.drives.download` | Download QR code | QR কোড ডাউনলোড করুন |
| `admin.drives.ended` | This drive has ended. Sign-ups are no longer counted for it. | এই ক্যাম্পেইন শেষ হয়েছে। এর জন্য আর নিবন্ধন গণনা করা হয় না। |
| `admin.drives.new` | New drive | নতুন ক্যাম্পেইন |
| `admin.drives.edit` | Edit drive | ক্যাম্পেইন সম্পাদনা |
| `admin.drives.name` | Drive name | ক্যাম্পেইনের নাম |
| `admin.drives.nameHint` | For example: CU Science Faculty, December | যেমন: চবি বিজ্ঞান অনুষদ, ডিসেম্বর |
| `admin.drives.institution` | Institution (optional) | প্রতিষ্ঠান (ঐচ্ছিক) |
| `admin.drives.code` | Code in the link | লিংকের কোড |
| `admin.drives.codeHint` | Letters, digits, - or _, for example CU-SCI-DEC. It can't be changed later. | অক্ষর, সংখ্যা, - বা _, যেমন CU-SCI-DEC। পরে বদলানো যাবে না। |
| `admin.drives.start` | Start drive | ক্যাম্পেইন শুরু করুন |
| `admin.drives.end` | End drive | ক্যাম্পেইন শেষ করুন |
| `admin.drives.endConfirm` | End this drive? People who sign up from its QR code later are not counted for it. | এই ক্যাম্পেইন শেষ করবেন? পরে এর QR কোড থেকে নিবন্ধন করলে তা এই ক্যাম্পেইনে গণনা হবে না। |
| `admin.drives.reopen` | Reopen drive | ক্যাম্পেইন আবার চালু করুন |
| `admin.drives.saved` | Drive saved | ক্যাম্পেইন সংরক্ষিত হয়েছে |
| `audit.campaign_saved` | Campus drive saved | ক্যাম্পাস ক্যাম্পেইন সংরক্ষিত |

**Recommendation: all eight as written.**
**Decision 2026-12-01 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

**Addendum 2026-12-01 (building SCR-V08):** an ended drive shows only the banner and the count — no QR code, and so no Share link, Copy link or Download QR code either (a shared link would bring sign-ups that are not counted for it; the spec already hides the QR code). **Reopen drive** brings all of them back. The QR code is drawn at a whole number of dp per module, 240–270 dp, black on white in light and dark mode. Status: 🟦 applied (standing instruction "do the recommendations").

**Addendum 2026-12-01 (code review of PR #21):** (a) the sign-up is counted by a small job that runs just after onboarding (`campaigns.countSignup`), not inside it — many students finishing at one stall add to the same drive row, and a clash then retries only the count, never a sign-up. (b) Counting does not depend on the switch: `features.campaignStats` hides the drive screens, but an open drive keeps counting (as the dashboard's 30-day list always has); **End drive** stops counting. (c) The audit log names the drive and the change: `admin.target.drive` "Drive {{code}} · {{change}}" / "ক্যাম্পেইন {{code}} · {{change}}" with `admin.driveChange.created` "started" / "শুরু হয়েছে", `renamed` "renamed" / "নাম বদলানো হয়েছে", `ended` "ended" / "শেষ হয়েছে", `reopened` "reopened" / "আবার চালু হয়েছে" (added to the SCR-V07 copy table). Status: 🟦 applied


### Q-079 · 2026-12-01 · P7 · Live impact numbers on the landing page (F-1001, US-P01): what shows, when, missing copy
**Question.** SCR-P01 (4) says: "Live impact (from `/public/stats`, practice area excluded): donors by group, requests
helped, donations confirmed — 'Updated every 5 minutes'", shown with `features.impactNumbers`; the hero never waits
for it. `GET /public/stats` (P5) already returns `{donorsByGroup, donorsLive, requestsHelped, donationsConfirmed,
updatedAt}`, cached 5 minutes, and answers 503 before the stats job's first run. Not specified: the layout, what
shows before the first run or when the fetch fails, refreshing, and the copy (the section has no copy table).
**Options and recommendation.**
1. **Where and when:** web landing only (native has no landing). The numbers are fetched once the page shows and
   again every 5 minutes while it stays open — only while `features.impactNumbers` is on. The hero, the buttons and
   "How it works" never wait for them.
2. **No numbers, no block:** while loading, when the endpoint answers 503 (no run yet), offline, on an error or an
   answer of the wrong shape, the block is not shown at all — no spinner that never ends, no made-up numbers. Zero is
   a real number and is shown.
3. **Layout:** under "How it works": the title, three large numbers — **Active donors** (`donorsLive`: verified phone,
   consent, group known, not hidden), **Requests helped**, **Donations confirmed** — then **Donors by blood group**,
   the eight groups A+ … O− each with "{{n}} donors" under it (read out as "A+, 4 donors"), and the line "Updated every 5 minutes · last update {{time}}". Bangla
   digits in Bangla. Each number is read out with its label as one item.
4. **Copy:**

| Key | English | বাংলা |
|---|---|---|
| `landing.impactTitle` | Live impact | সরাসরি প্রভাব |
| `landing.impactDonors` | Active donors | সক্রিয় রক্তদাতা |
| `landing.impactHelped` | Requests helped | সাহায্য পাওয়া অনুরোধ |
| `landing.impactDonations` | Donations confirmed | নিশ্চিত রক্তদান |
| `landing.impactByGroup` | Donors by blood group | রক্তের গ্রুপ অনুযায়ী রক্তদাতা |
| `landing.impactCount_one` / `_other` | {{count}} donor / {{count}} donors | {{count}} জন রক্তদাতা |
| `landing.impactUpdated` | Updated every 5 minutes · last update {{time}} | প্রতি ৫ মিনিটে হালনাগাদ হয় · সর্বশেষ হালনাগাদ {{time}} |

**Recommendation: all four as written.**
**Decision 2026-12-01 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

**Addendum 2026-12-01 (code review of PR #22):** (a) "last update" is the time the stats job last checked the numbers. A 5-minute run with nothing new keeps the numbers and stamps the time, so the line never says more than 5 minutes ago while the job runs. (b) The page always asks the server (the 5-minute cache header is for shared caches only). It asks nothing while the tab is hidden and catches up once the tab is shown. (c) The count is a plural key (`landing.impactCount_one` / `_other`, "1 donor"), as in the table above. Status: 🟦 applied

### Q-080 · 2026-12-01 · P7 · A volunteer posts for a family from a public post, and the family takes it over (F-211, US-V04): who, limits, the takeover, missing copy
**Question.** SCR-V05 says: "Same intake + form as SCR-M02 with: required paste box, contact number taken from the
post (editable, VAL-03), label `volunteerPost.label` … and `volunteerPost.sourceNote` … Request created with
`source: "volunteer_paste"`, `createdByVolunteerId`, `contactPhoneVerified: false`." US-V04 adds: "The family can later
claim the request with their verified number." Not specified: which function posts it, the limits, who owns the
request until the family claims it, how the family finds and claims it, what happens to numbers already shared, where
the label shows, and most of the copy.
**Options and recommendation.**
1. **Posting:** `requests.create` with `source: "volunteer_paste"` — only an approved volunteer or an admin, only while
   `features.volunteerPost` is on (otherwise `ERR_FORBIDDEN`). Stored with `createdByVolunteerId` = the volunteer and
   `contactPhoneVerified: false` (the number is the family's, from the post). The volunteer is the requester until the
   family takes it over: they follow donors on SCR-M03 and can close it, as for their own request. The volunteer
   limits apply (`volunteerRequestsPerMonth`; open requests count until the family takes them over). The pasted text
   is not stored — only the fields the volunteer checked. Works the same in the Practice area, kept apart by `isDemo`.
2. **The screen (SCR-V05, `/volunteer/post`):** the SCR-M02 form with a title and a short intro; the paste box is
   always open (no voice), with `volunteerPost.sourceNote` under it; the contact field starts empty and is filled from
   the post (editable); **Post request** needs a "Fill the form for me" first (`admin.volunteerPost.pasteFirst`).
   Reached from the volunteer screen (SCR-V02, a row named like the screen) while the switch is on.
3. **The label:** `volunteerPost.label` with an info icon on every view of the request — the donor's alert, the
   requester's SCR-M03, the volunteer board and case, and the public `/r/<slug>` page — whenever the source is
   `volunteer_paste` (also after a takeover: the post's details were typed by a volunteer). Until the family takes it
   over, the donor's and the volunteer's contact card names "The family (from the post)" instead of the volunteer's
   first name, and the donor sees no track record — the number is the family's, not the volunteer's.
4. **The family takes it over:** a member whose **verified** number equals the request's contact number sees a card on
   Home — "A volunteer posted a request with your number" — with each such live or covered request (group, place) and
   **This is my request**. `requests.familyPosts` lists them (new index `by_contactPhone`); `requests.claimFamilyPost`
   checks again (switch on, same area, `volunteer_paste`, not yet taken over, not closed, the caller's own verified
   number — anything else is "not found") and makes the caller the requester with `contactPhoneVerified: true`. No
   limit check (the request already exists). Audit `family_post_claimed`; event `family_post_claimed`.
5. **Numbers already shared move with it** (PRD §3.3 stays true for the new owner): each confirmed donor who could see
   the family's number keeps it, now as a reveal of the family (same end time); the family is shown the numbers the
   donors shared with the volunteer, within the day's limit (S-23 — otherwise that donor calls them); the volunteer's
   own reveals on the request end. A hotline volunteer's number shown on it stays shown to the family. Volunteers who
   opened the case open it again if they need the number (one more audit row). No push to the volunteer.
6. **Copy:**

| Key | English | বাংলা |
|---|---|---|
| `admin.volunteerPost.title` | Post for a family | পরিবারের পক্ষে পোস্ট করুন |
| `admin.volunteerPost.body` | Paste a blood request that a family posted publicly, on Facebook or WhatsApp. Check every detail, then post it for them. | কোনো পরিবারের প্রকাশ্যে দেওয়া রক্তের অনুরোধ (ফেসবুক বা হোয়াটসঅ্যাপ থেকে) পেস্ট করুন। প্রতিটি তথ্য মিলিয়ে দেখে তাদের পক্ষে পোস্ট করুন। |
| `admin.volunteerPost.paste` | The family's public post | পরিবারের প্রকাশ্য পোস্ট |
| `admin.volunteerPost.pasteFirst` | Paste the family's post and tap "Fill the form for me" first. | আগে পরিবারের পোস্টটি পেস্ট করে "আমার হয়ে ফর্ম পূরণ করুন" চাপুন। |
| `admin.volunteerPost.contactHelp` | The family's number from the post. Donors who agree to help will call it. The family can take the request over once they verify this number in the app. | পোস্টে দেওয়া পরিবারের নম্বর। সাহায্য করতে রাজি রক্তদাতারা এই নম্বরে কল করবেন। পরিবার অ্যাপে এই নম্বর যাচাই করলে অনুরোধটি নিজের করে নিতে পারবে। |
| `volunteerPost.claimTitle` | A volunteer posted a request with your number | একজন স্বেচ্ছাসেবক আপনার নম্বর দিয়ে একটি অনুরোধ পোস্ট করেছেন |
| `volunteerPost.claimBody` | If it is your family's request, make it yours to follow the donors and close it yourself. | এটি আপনার পরিবারের অনুরোধ হলে, নিজে রক্তদাতাদের খোঁজ রাখতে ও বন্ধ করতে এটি নিজের করে নিন। |
| `volunteerPost.claim` | This is my request | এটি আমার অনুরোধ |
| `volunteerPost.claimed` | The request is yours now. | অনুরোধটি এখন আপনার। |
| `volunteerPost.family` | The family (from the post) | পরিবার (পোস্ট থেকে) |
| `audit.family_post_claimed` | Family took over a volunteer's post | পরিবার স্বেচ্ছাসেবকের পোস্টের দায়িত্ব নিয়েছে |

**Recommendation: all six as written.**
**Decision 2026-12-01 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

**Addendum 2026-12-01 (code review of PR #23; small choices inside the decision above, no new rule or copy):**
(a) While a volunteer holds the post, the person whose **verified** number is on it is the family: matching never
alerts them for it, as it never alerts any requester for their own request. (b) At the takeover, the family's own
answer to it ends (they may have been alerted before their number was verified) and so does the confirmed or standby
place of a donor either of them blocked (Q-035) — `withdrew`, event `donor_withdrew{from, own | blocked}`, standby
places first, and a confirmed place is filled like any drop-out; no number moves between them. (c) A volunteer who
deletes their account does not end a family's post they hold and nobody took over: it is the family's emergency and
the number on it is the family's, so it stays open, its donors keep that number and the family can still take it
over; the purge S-27 days later closes it and removes its personal fields, as for their own requests. (d) The merge
suggestions on SCR-V03 never name the volunteer as the family: no first name until the family takes the post over.
(e) A volunteer's retry with the same form after the takeover returns `handedOver: true` with the request, and the
app opens SCR-V03 for it instead of SCR-M03. Status: 🟦 applied

### Q-081 · 2026-12-01 · P7 · Hospital slip photos and slip checks (F-209, F-706, US-R13, US-V05): upload, who sees the photo, the check, deletion, missing copy

**Question:** specs name the slip pieces — `request.addSlip` on SCR-M03, VAL-12 for the photo, `slipStatus`,
`requests.generateSlipUploadUrl` / `requests.attachSlip`, SCR-V04 with a zoomable, watermarked photo, `slips.queue` /
`slips.review`, `GET /slip/:requestId`, S-26 deletion — but not where the family adds the photo, how big it is when
sent, who may open it and how, who may check it, what happens to files nobody kept, nor the family's waiting, refused
and failed lines, the camera and gallery buttons, the watermark text or the zoom buttons.

**Options:**
1. **Where the family adds it:** a panel on SCR-M03 after **No donors yet**, while the switch is on, the request is
   open and not frozen and the slip is not yet verified — not a field on the form (SCR-M02): a photo can't wait in the
   offline outbox and needs the request first. Waiting → `slips.pending` (no buttons); "Can't verify" →
   `slips.rejected` with the volunteer's reason and the buttons again; verified → the badge in the header, no panel.
2. **The photo:** checked before sending (VAL-12: JPEG, PNG, WebP, HEIC/HEIF, at most 10 MB), shrunk on the phone to
   1600 px on its longest side as a JPEG of quality 0.7 and checked again (at most 500 KB, JPEG/PNG/WebP), sent to a
   one-time upload address (`requests.generateSlipUploadUrl`, at most 10 a day per person — `slipUploadsPerDay`) and
   kept with `requests.attachSlip`, which checks the stored file again and replaces the photo before (deleted). The app
   offers **Take a photo** (camera; permission refused → the gallery opens) and **Choose a photo**; the web offers a
   file, which a phone's browser also offers from its camera. A slip already verified keeps its badge and the new
   upload is deleted.
3. **Who sees the photo:** only through `GET /slip/<requestId>` with the person's sign-in (Bearer token) — the family
   of that request, a volunteer who may work on it (its district, not their own), an admin; never a public link.
   401 not signed in, 403 frozen or suspended, 404 for everything else (no slip, someone else's, switch off) so the
   answer never tells whether a slip exists. `Cache-Control: no-store`; every view by a volunteer or admin is audited
   (`slip_viewed`), the family's own view is not. The app keeps the photo only in memory, fitted to the screen with
   **Zoom in** / **Fit to screen**, the watermark across it, and no download or share.
4. **The check:** `slips.queue` lists the requests on the volunteer's board (admins: all districts) whose slip waits,
   oldest photo first, without names or numbers; `slips.review` approves (→ `verifiedBadge`; donors who take verified
   requests only are asked from the next wave on) or rejects with a reason (VAL-18) the family sees; never on one's
   own request (also one a volunteer posted for a family — `ERR_SELF_VERIFICATION`), never on a closed request
   (`ERR_REQUEST_CLOSED`) or one hidden by a moderator; audit `slip_reviewed` (no text in the log), event
   `slip_reviewed{result}`. SCR-V04 opens the check under the row, one at a time; SCR-V02 shows the **Slip checks** row
   with the count; SCR-V03 item 5 loads the photo only for a volunteer who may check it; the board shows a "Slip to
   check" chip.
5. **Deletion:** the daily retention job deletes the photo S-26 days after the request closes
   (`slipDeleteMaxDaysAfterClose`, default 7, range 0–30) — also while the switch is off and in the practice area —
   keeping the badge; `slipStatus` → `none`. Uploads 1–7 days old that no request and no export keeps are deleted by
   the same job (`sweepUploads`), so a refused or abandoned upload never stays.
6. **The switch:** while `features.slips` is off the panel, the V02 row, the V03 section and the chip are hidden, and
   the queue is empty and every other slip function answers "not found".

**Copy (missing in specs):**

| Key | English | Bangla |
|---|---|---|
| `slips.pending` | Slip sent — a volunteer will check it. | স্লিপ পাঠানো হয়েছে — একজন স্বেচ্ছাসেবক যাচাই করবেন। |
| `slips.rejected` | A volunteer couldn't verify the slip: {{reason}} | একজন স্বেচ্ছাসেবক স্লিপটি যাচাই করতে পারেননি: {{reason}} |
| `slips.notSent` | The slip was not sent. Please try again. | স্লিপ পাঠানো যায়নি। আবার চেষ্টা করুন। |
| `slips.private` | Only volunteers see the photo. It is deleted after the request closes. | ছবিটি শুধু স্বেচ্ছাসেবকরা দেখেন। অনুরোধ বন্ধ হওয়ার পর এটি মুছে ফেলা হয়। |
| `slips.takePhoto` | Take a photo | ছবি তুলুন |
| `slips.choosePhoto` | Choose a photo | ছবি বেছে নিন |
| `admin.slips.watermark` | UDVASITO — for verification only | উদ্ভাসিত — শুধু যাচাইয়ের জন্য |
| `admin.slips.zoomIn` | Zoom in | বড় করুন |
| `admin.slips.fit` | Fit to screen | পর্দায় মানিয়ে দেখুন |
| `admin.slips.rejectNote` | The family sees this reason. | পরিবার এই কারণটি দেখবে। |
| `admin.slips.pendingChip` | Slip to check | স্লিপ যাচাই বাকি |
| `admin.slips.photoAlt` | Photo of the hospital slip | হাসপাতালের স্লিপের ছবি |

**Recommendation: all six as written, and the copy above.** The family's photo never leaves the signed-in path, the
volunteer sees only what the check needs, and nothing is kept longer than S-26.
**Decision 2026-12-01 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

**Review fixes (PR #24, 2026-12-01) — what the code review changed in the six answers above:**
1. **No new photo while a slip waits for a check:** `requests.generateSlipUploadUrl` answers `ERR_NOT_FOUND` and
   `requests.attachSlip` deletes the upload and changes nothing, so the photo a volunteer is looking at never changes
   under them. A new photo is taken only after "Can't verify" (it replaces the one before, which is deleted) — the
   panel shows no buttons while the slip waits (`canAttach: false`).
2. **The family's panel** is not shown at all on a closed request, for a frozen account (read-only) or once the slip is
   verified (the badge says so); it is shown while the slip is none, waiting or refused.
3. **`GET /slip/<requestId>`:** a frozen or suspended account gets `403` and a signed-in person who is neither the
   family nor a volunteer gets `404` **before** anything is looked up; a volunteer whose board does not hold the request
   gets `404` too — so no answer ever tells whether a request or a slip exists.
4. **A frozen volunteer** checks nothing: `slips.queue` is empty and `canReview` is false; also false on a request a
   moderator hid.
5. **An account deleted (S-27) with a slip:** the photo is deleted with the account's other data and `slipStatus` goes
   back to `none` (no reviewer, no reason kept).
6. **`retention.sweepUploads`** looks at every upload at least a day old, however old (a missed daily job never leaves
   one behind), 100 at a time, scheduling itself again for the next 100 — replacing "uploads 1–7 days old" in answer 5.
7. **The photo on the web** is built from the shrunk image's base64 (the site's security rules never let the app read a
   `blob:` address), and on a phone the photo is measured after it is turned the right way up (EXIF), so the 1600 px
   limit applies to its real longest side.

**Decision 2026-12-01 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-082 · 2026-12-01 · P7 · "Request again" (F-210, US-R15): which closed requests, what is copied, a hospital no longer listed, offline

**Question:** specs give SCR-M04 `requests.again` → `/request/new?repeat=<id>`, SCR-M03 "closed — read-only + reopen +
Request again" and SCR-M02 "`repeat=<requestId>` pre-fills from an old request", and US-R15 "copies its details; I only
adjust date and units" — but not which closed requests may be repeated, which details are copied, what happens when
the hospital has left the list, nor what the form does when the copy can't be read.

**Options:**
1. **Which requests:** any closed request the family posted themselves — fulfilled, not needed, expired or merged —
   however long ago; not one a moderator removed or hid, and not a volunteer's post the family has not taken over (its
   number is the family's: the volunteer posts again from SCR-V05). Not for a frozen account (read-only, G6), not
   across practice and real, nothing while `features.repeatRequest` is off (`canRepeat` on `requests.listMine` and
   `requests.getForOwner`; `rules/lifecycle.ts canRepeat`).
2. **What is copied** (`requests.repeatDraft`): blood group, component, the dengue chip, the number of bags, the
   hospital or the typed place (district, thana, place name), patient name, ward and note. **Never the contact
   number** — the form uses my own, as a new request always does (rule 2) — and **never "Needed by"**, which is chosen
   again (US-R15). **More details** opens when patient details were copied.
3. **A hospital no longer listed** (switched off or moved): the place opens as "My place isn't in the list" with the
   request's district and thana; the place name is typed again.
4. **When the copy can't be read** (someone else's request, a bad link, switched off): an empty form, as **Request
   blood** — no error on the emergency path. Offline: the empty form at once; a copy arriving later never replaces what
   was typed.
5. **Copy:** only `requests.again` "Request again" / "আবার অনুরোধ করুন" (specs SCR-M04), on SCR-M04 under each closed card
   that may be repeated and in SCR-M03's closed footer (under **Reopen request** while that is offered). No new strings.

**Recommendation:** 1–5 as written.

**Decision 2026-12-01 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

**Review fixes (PR #25, 2026-12-01) — what the code review changed in the five answers above:**
1. **Offline (answer 4):** the empty form shows at once; when the copy arrives it **replaces the empty form while the
   person has changed nothing yet**. Once they changed anything (by hand or with "Fill the form for me") their form
   stays and the copy is not applied — what they typed is never thrown away (`repeatFormShown` in
   `src/features/request/requestForm.ts`).
2. **Another address is another form:** `/request/new?repeat=<other id>` (or `?dengue=1`) opened on top of the same
   screen starts again with that request's copy.
3. **"Fill the form for me" keeps the copy:** the copied blood group, component (with the dengue chip), bags and place
   count as the person's own, so the intake never overwrites them; it still fills "Needed by" and may still suggest a
   contact number, as on an empty form (`REPEAT_KEPT`).
4. **Kept as written:** a hospital no longer listed is not typed in as the place name (answer 3) — it left the list for
   a reason (closed, merged, a duplicate), so the family types where the patient is now. Each "Request again" button
   sits under its own request card, which a screen reader reads first; no new strings (answer 5).

**Decision 2026-12-01 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-083 · 2026-12-01 · P7 · Donation history and milestones (F-506, US-D12): which donations, the date, place and group, badges, missing copy

**Question:** specs SCR-D06 give "List of donor-confirmed donations (date, hospital, group, component) · total · badges
(1, 5, 10, 25) · next eligible date" and only the empty text; `donors.history` returns `[{date, hospitalName, group,
component}]`. Not decided: which answers count, which date (the donor may say they gave a day or two before they
answered), the place of a request whose hospital is not in the list, the group of a request for "Any group", who may
read it, where the screen is reached from, and the words for the title, the total and the badges.

**Options:**
1. **Which donations:** every answer where the donor said **"Yes, I donated"** (`responses.outcomeDonor = donated`,
   SCR-D04 / NTF-08) — on any request, also one closed, merged or removed later. Changing the answer (inside the change
   window) takes it off the list. A donation before UDVASITO (the "last donation" in donor setup) is not listed — it was
   not confirmed through a request — but still counts for the next eligible date. Newest first.
2. **Date:** the day the donor said they gave (the date they chose, else the day they answered). It is kept from now on
   in a new optional field `responses.donatedOn` (YYYY-MM-DD, Dhaka; additive — no production data yet), set by
   `responses.recordOutcome` and removed when the answer changes; an older answer uses the day it was given.
3. **Hospital:** what donors saw on the request (`_lib/requestPlace.ts`): the listed hospital's name, else the place as
   typed (scrubbed, as everywhere), else the thana. Never the patient, ward or any number.
4. **Group:** the donor's own group — the blood they gave. While the donor's group is "I don't know", the request's
   group when it named one, else no group. **Component:** the request's.
5. **Badges:** 1, 5, 10 and 25 (PRD F-506) as a constant in `convex/rules/donationHistory.ts`. They are milestones, not
   a matching rule, limit or timer, so no new settings row. Each badge says **Earned** or how many donations are still
   to go, in words beside an icon — never colour alone.
6. **Next eligible date:** the same line as on the Donate tab (`donor.eligibleNow` / `donor.eligibleAgain`).
7. **Who:** only the donor themselves (a member with a donor profile); a frozen account can still read it (read-only,
   G6); practice and real never mix. `donors.history` returns `null` — the screen says "not found" — while
   `features.donorHistory` is off or for someone without a donor profile.
8. **Where:** a row **Donation history** in the Donate tab's list (SCR-D01 link list) while the switch is on; route
   `/donor/history`, loaded on demand.
9. **Copy** (new, in a table under SCR-D06): `donorHistory.title` "Donation history" / "রক্তদানের ইতিহাস";
   `donorHistory.total_one` / `_other` "{{count}} confirmed donation" / "{{count}} confirmed donations" /
   "{{count}}টি নিশ্চিত রক্তদান"; `donorHistory.badges` "Milestones" / "মাইলফলক"; `donorHistory.badge_one` / `_other`
   "First donation" / "{{count}} donations" / "প্রথম রক্তদান" / "{{count}}টি রক্তদান"; `donorHistory.earned` "Earned" /
   "অর্জিত"; `donorHistory.toGo_one` / `_other` "{{count}} more donation to go" / "{{count}} more donations to go" /
   "আর {{count}}টি রক্তদান বাকি". The empty text stays as in specs (`donorHistory.empty`).

**Recommendation:** 1–9 as written.

**Review fixes (PR #26, 2026-12-02) — what the code review changed in the nine answers above:**
1. **Deleting the account (answer 2):** the purge removes `donatedOn` from the person's answers; the answer itself stays
   as an anonymous count, as before (PRD §5.9, `convex/_lib/deletion.ts`).
2. **Merged requests (answer 1):** when a merge removes a donor's answer, their final answer ("Yes, I donated" and its
   day) moves to their answer that stays, when that one has none yet — the donation stays in their history
   (`convex/_lib/duplicates.ts`).
3. **A request a moderator hid (answer 3):** stays in the list (the donation happened), with its listed hospital or the
   thana — never the place typed on it (`historyPlace`).
4. **Kept as written:** the same answer again changes nothing (PRD §5.5); a donor who chose the wrong day changes the
   answer and gives it again with the right day within the change window (S-18) — the rest period keeps the later of
   the two days, the safer one. The badges 1, 5, 10 and 25 are milestones shown to the donor, not a rule number (they
   change nothing about who is asked, when or how often), so they stay a constant (answer 5); the team can ask for a
   settings row later.

**Decision 2026-12-01 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-084 · 2026-12-02 · P7 · Helpful reminders (F-505, US-D11): who gets NTF-11 and NTF-12, when, how often, and the one-tap answer

**Question:** PRD F-505 says "Eligible-again push; 'still available?' every S-28"; US-D11 asks for a push on the eligible
date and a one-tap "Still available?" prompt; specs have the texts NTF-11 / NTF-12, the setting S-28
(`availabilityNudgeDays`, 90) and the daily 03:00 job. Not decided: which donors get them, which day counts as
"eligible", when the 90 days start and restart, how often an unanswered question repeats, what the one tap does and
where it is, how a reminder respects the quiet hours, and practice donors.

**Options:**
1. **NTF-11 "You can donate again from today":** to a live donor who chose **Available**, on the Dhaka day of their
   `eligibleFrom` (the day the Donate tab names, `donor.eligibleAgain`) — whole blood, as everywhere in the matching; a
   donor who has never donated (`eligibleFrom` 0) gets none. Paused or "Not available" donors get none (a recent
   choice). Read with a new index `by_eligible` (one day's range).
2. **When the "Still available?" clock starts:** from the later of the last answer (`availabilityConfirmedAt`) and the
   day the rest after a donation ended (`eligibleFrom`) — the days a donor cannot give do not count. Due when that is
   S-28 whole Dhaka days ago (`rules/reminders.ts` `askStillAvailable`).
3. **NTF-12 "Still available to donate?":** to a live, Available donor when the question is due, then again every S-28
   days while there is no answer; the last nudge is kept in a new optional field `donorProfiles.availabilityNudgedAt`
   (additive — no production data yet) and **an answer clears it**. Read with a new index `by_nudge` (`live`,
   `availability`, `availabilityNudgedAt`, `availabilityConfirmedAt`), in two short lists: donors never asked whose
   answer is old, and donors asked S-28 days ago or more — never the whole table.
4. **What counts as an answer:** the one tap "Yes, still available" (`donors.confirmStillAvailable`, sets
   `availabilityConfirmedAt`, no event), choosing Available / Paused / Not available (`donors.setAvailability`, as
   before), and **the end of a pause** (`donors.endPauses` now sets `availabilityConfirmedAt` — the donor chose the
   pause and its end; otherwise a donor could get NTF-13 "available again" and NTF-12 the next day). The admin
   freshness % (SCR-A01) counts a pause end as a recent confirmation.
5. **Where the one tap is:** an info banner on the Donate tab's status card while the question is due (`donors.getMine`
   returns `askStillAvailable`): title and body, one button "Yes, still available"; choosing Paused or Not available
   above answers it too. The push opens `/donor`. New copy (EN / BN, a table under SCR-D01): `donor.stillAvailable.title`
   "Still available to donate?" / "এখনো রক্ত দিতে প্রস্তুত?"; `donor.stillAvailable.body` "If something has changed,
   choose “Paused” or “Not available” above." / "কিছু বদলে থাকলে ওপরে “বিরতি” বা “এখন পারব না” বেছে নিন।";
   `donor.stillAvailable.yes` "Yes, still available" / "হ্যাঁ, এখনো প্রস্তুত"; `donor.stillAvailable.done` "Thanks for
   confirming." / "নিশ্চিত করার জন্য ধন্যবাদ।".
6. **When they arrive:** the daily job (`reminders.daily`, 03:00 Dhaka) plans each reminder for the end of the quiet
   hours S-21 and then of the donor's own quiet hours, and checks again when it goes (switch still on; for NTF-11 the
   same `eligibleFrom` and still live and Available; for NTF-12 still due). Android channel `updates` (not the
   emergency channel). 100 donors per transaction, each part continues itself.
7. **Switch:** everything only while `features.reminders` is on (default off); while off,
   `donors.confirmStillAvailable` answers `ERR_NOT_FOUND`, `askStillAvailable` is false and the job sends nothing.
8. **Practice area:** practice donors get the same reminders, marked practice (`isDemo`) — real and practice never mix.

**Recommendation:** 1–8 as written.

**Review fixes (PR #27, 2026-12-02) — what the code review changed in the answers above:**
1. **Live (answers 1, 3, 5, 6):** the stored `live` flag can lag behind the rule (a suspension, a frozen account, a new
   consent version), so the whole live rule (`isLiveNow`, as in matching) runs again before a reminder is planned and
   when it goes; a donor it no longer lets in is not asked, not marked and not sent anything, and the Donate tab asks
   only when the profile is live.
2. **Quiet hours (answer 6):** a reminder goes at the first moment outside both the quiet hours S-21 and the donor's
   own — the end of one can fall inside the other. When the two together cover the whole day, it goes when S-21 ends.

**Decision 2026-12-02 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-085 · 2026-12-02 · P7 · Security fix without an SDK change: `ws` inside `convex` (npm audit high)
`npm audit --omit=dev --audit-level=high` (CI) started failing on 2026-12-02: GHSA-37g9-w4hg-h9qr (published after
the last green run) covers `ws` 8.0.0–8.22.2 (memory exhaustion through automatic pong replies). `convex` 1.51.0 pins
`ws` to exactly 8.21.0, and no `convex` release has a patched pin yet (npm's own fix would be a downgrade to
`convex@1.31.7`), so the lockfile alone cannot move it as it did for `cross-spawn`.

**Options:** 1. `package.json` `overrides` `convex → ws 8.23.1` (patched; the same version `@google/genai` already
uses here, so no new package) and the one lockfile entry; 2. wait for a `convex` release and leave CI red;
3. downgrade `convex`.

**Recommendation:** 1, as for `decode-uri-component` (Q-006 item 3). `ws` is plain JavaScript (no native code), and
Expo's fingerprint reads only `package.json` scripts and native modules, so no native build is needed (the fingerprint
compare before the next `eas update` checks it). Remove the override when `convex` pins a patched `ws`.

**Decision 2026-12-02 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-086 · 2026-12-02 · P7 · Edit profile (F-105, US-D13): what can change, a new number, the date of birth, missing copy
SCR-M06 lists "Profile (name, date of birth read-only after 24 h, mobile number → re-verify) · Phone verification
status"; specs §6.1 has `profiles.updateProfile {name?, phone?}` → `null` (member, `ERR_VALIDATION`, "Phone change →
`phoneVerified=false`, donor `live` recomputed"). Open points:

1. **Date of birth:** SCR-M06 says "read-only after 24 h" (so editable in the first day), but `updateProfile` takes no
   date of birth, and specs define nothing for a correction that makes someone under 18 (onboarding removes a child's
   name and number, and a donor or a request may already exist). **Options:** a) always read-only, as §6.1; b) add
   `dateOfBirth?` for the first 24 h with a new under-18 rule. **Recommendation:** a.
2. **A new number:** the same check as onboarding (VAL-03). A different number → not verified (`phoneVerified` false,
   `phoneVerifiedAt/Via/By` cleared), the donor's `live` recomputed (no requests until the new number is verified; the
   Donate tab shows `donor.notLive.phone` with "Verify"), an on-duty volunteer goes off duty (going on duty needs a
   verified number, Q-044 — cases they already took stay with them, as when they go off duty themselves), and every
   verification still in progress stops (an in-person code a volunteer already looked up showed the last 4 digits of
   the old number; a Telegram "Use this number?" answer was about the old one). The same number written another way
   (Bangla digits, without +88) changes nothing.
3. **One verified account per number:** checked when the new number is verified (`ERR_PHONE_IN_USE`, as after
   onboarding), never when it is typed — so the form never tells anyone whether a number is registered.
4. **People who already hold the number:** contact reveals keep reading the current number (PRD §3.3 unchanged); no
   new reveal is written.
5. **Who:** an active account with the current consent (`memberMutation`); a frozen, suspended or paused account
   cannot change it. Practice accounts alike (their own practice profile).
6. **Records:** no audit entry and no profile event (specs list none); the number never goes into logs. A volunteer
   taken off duty logs `volunteer_duty_changed`, as when they switch it off themselves.
7. **Switch:** the Profile section (name, date of birth, number, verification status — the account's own data, already
   in `profiles.me`) is a base SCR-M06 row and always shows; only "Edit profile" needs `features.editProfile`
   (default off). While off, `updateProfile` answers `ERR_NOT_FOUND`.
8. **Where:** inline on SCR-M06, no new route. "Verify" (when a method is on) opens SCR-O04 and comes back to Settings.
9. **Missing copy:** `settings.profile` "Profile" / "প্রোফাইল"; `settings.editProfile` "Edit profile" / "প্রোফাইল
   সম্পাদনা করুন"; `settings.phoneVerified` "Number verified" / "নম্বর যাচাই করা হয়েছে"; `settings.profileSaved`
   "Profile saved." / "প্রোফাইল সংরক্ষণ করা হয়েছে।". Reused: `onboarding.name` / `onboarding.dob` /
   `onboarding.phone`, `alert.unverified`, `home.verifyCta`, `common.save` / `common.cancel`,
   `settings.phoneChangeNote`.

**Recommendation:** 1 a, and 2–9 as written.

**Decision 2026-12-02 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied


### Q-087 · 2026-12-02 · P7 · Alert & privacy settings (SCR-D05, F-308 alert limits, US-D09): the missing screen
SCR-D05 `/donor/settings` was never built (project_state: "alert settings D05 / hide profile … later phases"), so a
donor cannot yet opt in to "Volunteers may call me directly" (V10) or hide their profile, and the P7 #9 alert limits
(F-308, switch `alertLimits`) have no screen. Matching already honours every stored field (`rules/ranking.ts`,
`rules/donorSearch.ts`); donor setup stores the defaults S-20 / S-21, `urgentOverride` and `verifiedRequestsOnly` off.
Open points:

1. **What the screen holds:** the core rows always — platelets (`donor.setup.platelets` with
   `donor.setup.plateletsInfo`), "I'll call them" (`donor.setup.callMode`), `donorSettings.volunteersMayCall` (off by
   default) and `donorSettings.hide`; with `features.alertLimits` on — `donorSettings.maxAlerts` (a stepper, the range
   of S-20, 1–10), `donorSettings.quietHours` (two clock fields, from / to), `donorSettings.urgentOverride`, and the
   rare-group tip `donorSettings.rareTip` for O−, A−, B−, AB−. "Edit area / travel range / gender / last donation"
   stays where it is: "Update my donor details" (`donor.edit`) opens SCR-D02, which already recomputes eligibility.
   **Recommendation:** as written; `donors.updateSettings` takes the settings fields only (`plateletOptIn, callMode,
   volunteersMayCall, verifiedRequestsOnly, alertCapPerDay, quietStart, quietEnd, urgentOverride, hidden`), the place
   and donation fields stay with `donors.upsert`.
2. **"Only verified requests":** a request is verified only by a slip check (`features.slips`). Shown while both
   `alertLimits` and `slips` are on. While `slips` is off no request can be verified, so the choice would silence the
   donor with no way to see or undo it — **Recommendation:** matching and donor search treat it as off while `slips`
   is off (the stored choice comes back when slips do).
3. **Switch off:** the limit fields answer `ERR_NOT_FOUND` from `donors.updateSettings` while `alertLimits` is off
   (the core fields always work); `verifiedRequestsOnly` also while `slips` is off. Stored limits keep working as now.
4. **Hide:** turning it on asks first — a dialog titled `donorSettings.hide` with `donorSettings.hideConfirm` and the
   buttons `donorSettings.hide` / `common.cancel`; turning it off shows the profile again at once. `live` is
   recomputed (the "not hidden" part of §5.4). Answers already given (confirmed, standby) stay, as with a pause. While
   hidden, the Donate tab shows an info banner `donorSettings.hideConfirm` with a button to this screen
   (`donorSettings.title`), and the switch shows the same text as its helper.
5. **Saving:** each change saves at once (optimistic, the specs' state line) with a toast; a failure moves it back
   and shows the error as a toast. **Missing copy:** `donorSettings.saved` "Saved." / "সংরক্ষণ করা হয়েছে।";
   `donorSettings.quietFrom` "From" / "থেকে"; `donorSettings.quietTo` "To" / "পর্যন্ত";
   `donorSettings.maxAlertsValue_one` / `_other` "{{count}} alert" / "{{count}} alerts" — "{{count}}টি অ্যালার্ট";
   `donorSettings.maxAlertsIncrease` "More alerts per day" / "দিনে আরও অ্যালার্ট";
   `donorSettings.maxAlertsDecrease` "Fewer alerts per day" / "দিনে কম অ্যালার্ট".
6. **Checks:** `alertCapPerDay` an integer in S-20's range, `quietStart` / `quietEnd` "HH:mm" (S-21's format), else
   `ERR_VALIDATION` naming the field (the screen cannot send other values). Same start and end = no quiet hours
   (`inQuietHours`). No audit entry and no event (specs list none).
7. **Where:** a row `donorSettings.title` on the Donate tab (SlidersHorizontal); the screen loads on demand on the web.

**Recommendation:** 1–7 as written.

**Decision 2026-12-02 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-088 · 2026-12-03 · P7 · Editing rule settings in the admin panel (F-904, US-A06, SCR-A10 if-time; switch `settingsEdit`)
SCR-A10 is read-only today (Q-070); changes go through `internal.admin.ops.setSetting` from the CLI. Specs give the
if-time part in one line ("inline edit with validation per §5.2 ranges, reason required, audit entry, Reset to
default") and the row `admin.settings.update {key, value, reason}` (admin). Open points:

1. **Which settings the screen changes.** US-A06 lists donation intervals, waves, radius, alert limits, expiry,
   escalation timing and the compatibility rule. **Recommendation:** every number with its §5.2 range, every yes/no,
   the groups of numbers (`waveIntervalMin`, `stillComingAfterMin`, `noShowPenalty`, `requestFarmingFlag`), the wave
   sizes (numbers separated by commas), the quiet hours (two clock times), `ai.features` and the feature switches
   (`features`) — so QA no longer needs the Convex dashboard. **Not on the screen** (`settingLock` = `cli`): the
   legal age `minAge`, `consentVersion` (everyone consents again — a legal step), the app-release values
   (`minimumAppVersion`, `latestAppVersion`, `apk*`), `fallbackContactPhone` and `verification` (phone numbers never
   pass through the screen, CLAUDE.md rule 2), `contactEmail`, `medicalReviewer`, `emailSignInEnabled` (ADR-015 not
   built), `moneyWords`, `pilotDistrictIds` (needs a place picker) and the providers' `ai.models`, `ai.limits`,
   `usage.limits`. `demoAreaEnabled` keeps its own switch on the Practice area screen (it signs practice accounts out;
   `practice`). The `settingsEdit` switch itself cannot be turned off from the screen (it would lock the screen; the CLI
   does it).
2. **Who.** Admins and super-admins; 🩺 values (age limit, weight, donation intervals, compatible groups in the final
   wave) only a super-admin (`medical`). A practice account only looks (`ERR_DEMO_ISOLATION`, as Q-068).
3. **Checks.** As the CLI: the §5.2 range (`ERR_VALIDATION`, VAL-19 "Value must be between {{min}} and {{max}}.") or
   format (`admin.settingsBadValue`), and the cross-checks (`crossCheck`: fewer wave sizes than waves; the usage
   warning not below the critical level) → `admin.settingsConflict` naming the other settings. Reason 5–200
   characters (VAL-18). While `settingsEdit` is off, `update` answers `ERR_NOT_FOUND`; a locked row `ERR_FORBIDDEN`.
4. **Reset to default:** `update` with the default value — the same checks and the same audit. Shown on a changed row.
5. **Audit:** `setting_changed`, actor the admin, target the key, the reason, meta `{key, via: 'app'}` plus, for the
   feature switches, each switch that changed (`alertLimits: true`). The value itself is not copied into the audit
   (the CLI does the same); the row keeps `updatedBy`.
6. **The screen:** with the switch on, each row the admin may change gets **Change** → a dialog with fields for its
   shape (number fields with the allowed range, switches, clock fields, the wave sizes as one field), the reason,
   **Save** / **Cancel**, and **Reset to default** on a changed row; toast `admin.settingsSaved`. The intro becomes
   `admin.settingsIntroEdit`. A row the admin may not change says why (`admin.settingsCliOnly`,
   `admin.settingsPracticeOnly`, `admin.settingsMedicalOnly`).
7. **Missing copy (admin file):** see the SCR-A10 "Copy (Q-088)" table in specs.

**Recommendation:** 1–7 as written.

**Decision 2026-12-03 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-089 · 2026-12-03 · P7 · Hospitals & blood banks screen (F-906, US-A08, SCR-A11; switch `directoryUi`)
SCR-A11 is one line in specs ("Table with search; add/edit form: name EN/BN (required), type, district, thana, address,
blood-bank phone (VAL-03 or landline format `0\d{6,10}`), latitude/longitude (or "pick on map"), active"); the
functions are `admin.directory.*` (admin, if-time) with no detail and no copy. The list is loaded today by
`import-hospitals` (DEP-01, `admin/seed:upsertHospitals`). Open points:

1. **Where:** `/admin/directory`, a row `admin.directory.title` in Admin tools while `features.directoryUi` is on,
   for real admins only — the practice hospital stays on SCR-A09; for a practice account the list answers nothing and
   a save is `ERR_DEMO_ISOLATION`.
2. **List:** one district at a time (the first pilot district first, a district picker for the others), active and
   inactive both (inactive ones carry a chip `admin.directory.inactive`), sorted by English name; a search box on
   names and short names (the `search_all` index, both active states). Each row: name EN / BN, type, thana, and the
   blood-bank number when there is one (an institution's public number — already shown to families, not a person's).
3. **Form (add / edit, one sheet):** English name and Bangla name (VAL-30: required, 2–120 characters, the Bangla
   one with Bangla letters), short names separated by `;` (VAL-31, as in the CSV: "CMCH; চমেক"; up to 20, each ≤ 40),
   type (hospital / blood bank / clinic), district and thana (VAL-35: the thana is in the district), address (VAL-34:
   optional, ≤ 200), blood-bank number (VAL-32: optional; a VAL-03 mobile, stored `+8801…`, or a landline `0` + an
   area code that is not `1`, 7–11 digits — the specs' `0\d{6,10}` without the mobile-shaped `01…`; Bangla digits
   read), latitude and longitude (VAL-33: decimals inside Bangladesh — "pick on map" waits for `pinMap`, so they are
   typed from a map app, as for the practice hospital), **Active**. `searchText` and the division follow the form.
4. **No delete:** **Active** off takes a hospital out of search and "Hospitals near you"; requests that name it keep
   it. **Recommendation:** as written.
5. **Checks and errors:** new rows VAL-30 – VAL-35 (specs §4), `ERR_VALIDATION` naming the field; the same English
   name twice in one district → `validation.VAL-30.taken` on `nameEn`, as the import refuses it. `ERR_NOT_FOUND` while
   the switch is off and for a practice hospital; an edit that changes nothing writes nothing.
6. **Audit:** `hospital_saved`, actor the admin, target the hospital, meta `{change: "created" | "edited",
   active}`; no reason asked (as `campaign_saved`). Action name `audit.hospital_saved` "Hospital list changed" /
   "হাসপাতালের তালিকা বদলানো হয়েছে".
7. **Missing copy:** see the SCR-A11 "Copy (Q-089)" table in specs.

**Recommendation:** 1–7 as written.

**Decision 2026-12-03 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-090 · 2026-12-03 · P7 · FAQ management (F-907, US-A09, SCR-A12; switch `faqUi`)
SCR-A12 is one line in specs ("List; editor: question EN/BN, answer EN/BN (VAL-24), tags; status Draft → Approved
(approver + date recorded). Only approved entries are used by the assistant."); the functions are `admin.faq.*`
(admin, if-time) with no detail and no copy. DEP-03 says the FAQ (≥ 30 entries) is reviewed by Member 3 **and the
medical reviewer**. The assistant (SCR-M08, F-604) is not built yet — this screen lets the team write and approve the
entries it will use. Open points:

1. **Where:** `/admin/faq`, a row `admin.faq.title` in Admin tools while `features.faqUi` is on, for real admins only.
   FAQ entries are shared content with no practice copy, so a practice account sees nothing here and cannot save
   (`ERR_DEMO_ISOLATION`).
2. **List:** two tabs, **Drafts** and **Approved**, newest first. Each row shows the question in the reader's language,
   the other language below it (or "No Bangla yet" / "No English yet"), the tags, and for an approved entry "Approved
   by {{name}} on {{date}}".
3. **Editor (one sheet, add and edit):** question EN and BN (≤ 200 each), answer EN and BN (≤ 1,000 each), tags
   separated by commas (VAL-37: up to 10, each ≤ 30 characters; used later by the assistant's search). A draft may
   hold one language only, but it needs a question in at least one (VAL-36). **Saving a change to an approved entry
   sends it back to Drafts** (approval cleared), so the assistant never uses text nobody approved; the editor says so.
4. **Approve:** **only a super-admin**, as for 🩺 settings (Q-088), because the answers are medical-adjacent and DEP-03
   asks for the medical reviewer — the button's note says "Approve only after the medical reviewer has read it." It
   needs all four texts (VAL-24, unchanged) and records the approver and the date. A super-admin can also move an
   approved entry **Back to drafts**. Admins write and edit; they see the note instead of the buttons.
5. **Delete:** a draft can be deleted after a confirm dialog; an approved entry first goes back to Drafts.
6. **Audit:** `faq_changed`, actor the admin, target the entry, meta `{change: "created" | "edited" | "approved" |
   "unapproved" | "deleted"}`; no reason asked (content, not people). Action name `audit.faq_changed` "FAQ changed" /
   "প্রশ্নোত্তর বদলানো হয়েছে".
7. **Errors:** `ERR_NOT_FOUND` while the switch is off and for an entry that is gone; `ERR_FORBIDDEN` for approving
   as an admin and for deleting an approved entry; `ERR_VALIDATION` naming the field (VAL-24, VAL-36, VAL-37). An
   edit that changes nothing writes nothing.
8. **Missing copy:** see the SCR-A12 "Copy (Q-090)" table in specs.

**Recommendation:** 1–8 as written.

**Decision 2026-12-03 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-091 · 2026-12-03 · P7 · Import / export (F-905, US-A07, SCR-A13; switch `dataImportExport`) — ⏳ needs the developer
SCR-A13 says: "Import donors (CSV) … → creates invitations only (no live donors) and a report of invalid rows.
Exports: anonymised stats CSV (all admins); personal-data CSV (super-admin only, rate-limited 3/day, … formula
injection)". US-A07: imported people are **invited** to verify their phone and consent before they become matchable.
Three points are not decided. Two of them touch phone numbers (CLAUDE.md rule 2), and one needs a new library, so
they are on the "stop and ask" list. **Nothing of F-905 is built yet;** its switch stays off and the screen does not
exist.

1. **How does an invitation reach the person?** UDVASITO sends no SMS (৳0), and e-mail waits for ADR-015 (F-307), so
   an imported row holds a phone number that nothing can deliver "verify your phone and give consent" to. Options:
   - **(a)** Nobody is contacted. An invitation is only used when the person signs up on their own with the same
     number: their blood group and last donation are filled in for them to confirm, and the invitation becomes
     `joined` (so a club can see how many of its list joined). Pending invitations are deleted after 90 days (a new
     setting), because they are other people's numbers.
   - **(b)** Volunteers get a list to call or WhatsApp. This is a new 📞 reveal (contactReveals + audit, specs §6
     change).
   - **(c)** Leave the import out of v1.

   **Recommendation: (a)** — no new way for a phone number to be seen, and less data kept.
2. **Personal-data export (super-admin).** Phone numbers would leave the system in a file. That is a new 📞 path, and
   nobody has asked for it yet. **Recommendation:** leave it out of v1; the anonymised export covers the team's
   reports.
3. **Downloading a file on Android** needs `expo-sharing` / `expo-file-system`, which is not in the ADRs and costs a
   native build. **Recommendation:** exports only in the web admin panel (a browser download, no new library). The
   Android app says "Open the admin panel on a computer to download."

**Recommendation:** 1 (a), 2 leave out, 3 web only. Then the anonymised stats CSV (last 30 days of the dashboard's
day summaries; formula-safe) and the import with its invalid-row report can be built behind `dataImportExport`.

Status: ⏳ open — asked in the session report of 2026-12-03.

### Q-092 · 2026-12-03 · P7 · Weekly summary (F-908, US-A10; switch `weeklySummary`)
US-A10: "an automatic weekly summary in plain language … Built from aggregated numbers only (no personal data);
delivered in the admin panel." PRD §6.1: the AI writes paragraphs from aggregated numbers; without AI, numbers only;
lowest AI priority. specs §6.6 has the cron ("Monday 09:00 Asia/Dhaka — Weekly AI summary from aggregates") but no
screen, function, storage or copy. Open points:

1. **When and what:** every Monday 09:00 Dhaka, for the 7 finished days Monday–Sunday, next to the 7 days before.
   The numbers are the dashboard's own, from the day summaries it already keeps (real data only): requests posted,
   requests where a donor said "I can help", donations confirmed by donors, requests closed as fulfilled, median time
   to the first "I can help", new members, new donors, campus-drive sign-ups.
2. **Stored** as one `dailyRollups` row per week (`metric: "weekly_summary"`, `day` = that Monday), the last 12 weeks
   kept; no new table (no schema change).
3. **AI:** only while `ai.features.summary` is on and the day's Flash-Lite use is under 80 % (PRD §6.3: the summary
   is the lowest priority). The input is the numbers alone (a small JSON, still passed through `redact()` — rule 4);
   the output is two or three short paragraphs in English and in Bangla. Logged in `aiCalls` (feature `summary`) and
   counted on SCR-A07, which gains its "Weekly summary" row while the switch is on. When the AI is off, out of quota
   or fails, the card shows the numbers alone — never an error.
4. **Where:** a card at the top of the Admin dashboard (SCR-A01), real admins only: `admin.weekly.title` with the
   week's dates, the AI text under the label `admin.weekly.aiNote` (it is a suggestion to check, PRD §6), then the
   numbers with last week's value next to each. Before the first Monday: `admin.weekly.none`.
5. **Run now:** the developer can make one at once from the Convex dashboard (`weekly:run`, internal) for QA; it
   replaces that week's row.

**Recommendation:** 1–5 as written; copy in the SCR-A01 "Weekly summary (Q-092)" table in specs.

**Decision 2026-12-03 (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied

### Q-093 · 2026-12-03 · P7 · E-mail copy of alerts (F-307; switch `emailAlerts`) — ⏳ needs the developer
ADR-015 is accepted: e-mail goes through **Gmail SMTP** from a team Gmail account with an **App Password**, sent by a
Convex Node action with **Nodemailer**. Two things only the developer can do block it, so nothing of F-307 is built
and its switch stays off:

1. **Adding `nodemailer`** to package.json needs an `npm install` on the development PC. That is on the
   stop-and-ask list (a new dependency) and, on this PC, `npm install` has to be run by the developer (Smart App
   Control). It is a server-only package, so no new APK is needed.
2. **A Gmail App Password** for the team Gmail account (Google Account → Security → 2-Step Verification → App
   passwords), stored only as a Convex environment variable on staging (and later production). Claude never sees it.

Points to settle together with them (recommendations):
- **Who gets e-mail:** only donors who switch on "Also send alerts by e-mail" in Alert settings (SCR-D05), to their
  Google sign-in address; off by default.
- **What it says:** the same words as the push alert (NTF-01/02 — no phone number, no name, no exact place) plus a
  link to the request and an "unsubscribe" link that switches the option off.
- **Limits:** Gmail allows about 500 messages a day from a personal account, so e-mail is only a copy of alerts that
  already went out by push, within the donor's daily alert cap (`donorAlertCapPerDay`, S-20), never on the emergency
  path's critical step; if Gmail refuses, the switch turns itself off and the admin sees a warning (ADR-015).

**Recommendation:** do points 1 and 2 when there is time after QA of the other P7 features; then F-307 is built as
above behind `emailAlerts`.

Status: ⏳ open — asked in the session report of 2026-12-03.

### Q-094 · 2026-12-03 · P7 · Install prompts (F-1006, US-X07; switch `installPrompts`)
The `/download` page (SCR-P08) already has the Android, iPhone and Computer guides, but the *prompts* of F-1006 /
US-X07 ("install the web app to my home screen … where my device allows") have no screen, copy or rule in specs.
Options: (a) one small card on Home (web only) that offers the single install that fits the device, with "Not now";
(b) a banner on every screen; (c) leave it to the browser's own install bar (Chrome only, no Bangla, no iPhone).

**Recommendation (a)** — SCR-M01 item 7a, last on Home so it never pushes "Need blood?" down:
- Only on the web, only while `features.installPrompts` is on, never inside the installed web app (standalone).
- **iPhone / iPad browser** → `alertGuide.ios` (alerts there need "Add to Home Screen"; the steps are in the text).
- **Android browser while `settings.apkUrl` is set** → `install.apkWhy` + `download.apk` → `/download` (its guide and
  checksum).
- **A browser that offers installing** (Chrome, Edge) → `install.webWhy` + `download.install` (the browser's own
  install dialog).
- Anything else → no card.
- **"Not now"** (`install.notNow`) hides it on that device for good (kept in the browser only); `/download` and the
  alert guide stay. No new rule number, nothing sent to the server, no events (Home has none).

**Decision (developer's standing instruction "do the recommendations"): as recommended.** Status: 🟦 applied.

### Q-095 · 2026-12-10 · P7 · "My requests" — the Active tab's empty text — ⏳ needs the developer
Found in the Chrome QA pass on staging: someone whose requests are all closed opens **My requests** → **Active** and
reads `requests.empty` "You haven't requested blood. We hope you never need to." That is not true for them. They have
requests, all on the **Closed** tab. SCR-M04 defines only this one empty text, so the screen follows specs.
Options:
- (a) Keep it as specced.
- (b) Add `requests.emptyActive` "No active requests." / "কোনো চলমান অনুরোধ নেই।". Show it on **Active** when the
  person has closed requests. Keep `requests.empty` for someone with no requests at all and for an empty **Closed**
  tab. This costs one small extra read: does a closed request exist?
- (c) Show nothing but the **Request blood** button on an empty **Active** tab.

**Recommendation (b).** It is a new copy string (EN + BN), so it waits for the developer's yes. Nothing is changed
until then.

### Q-096 · 2026-12-11 · P7 · Map view: donors near the patient, the patient's place for the donor (switches `mapView`, `liveTrip`)
Asked by the developer: an "Uber-like" map. The requester sees the nearest donors around the patient's area; the donor
sees where the patient is and finds the way easily.

**What the documents say today:** ADR-012 already chose MapLibre + OpenFreeMap (৳0, no key), and the web's security
headers already allow it. PRD §3.3 stores no person's GPS position and shows a donor's first name and area to the
requester only after that donor confirms. PRD §8 item 9 puts live tracking out of scope. So the donor's side breaks no
rule (the hospital is already visible to an alerted donor); what the **requester** sees of donors is a visibility
decision.

**The donor's map (the same in every option):** the hospital as an exact pin, or a shaded circle when the request only
has an area; "you are here" read once on the phone and never sent; the distance; the **Directions** button.

**The requester's map — options:**
- (a) The hospital pin and one circle per thana with the number of matching donors who are ready today. When a donor
  says yes, their first name appears on their thana. Never a home or a live position. Needs a new aggregated number in
  PRD §3.3 and nothing else.
- (b) As (a), and a donor who said yes may tap "Share my trip": the requester sees them moving until they arrive, then
  the position is deleted. Changes PRD §3.3 and §8, the privacy notice and the consent version (everyone agrees again).
- (c) Every donor's own position before they say yes. Anyone who posts a request could then learn where a stranger
  lives or is right now. Not recommended in any form.

**Recommendation (a)** now; (b) can be added later on top of it without redoing anything. In both, the map opens from a
button, loads only then, and a list with the same facts stays next to it (slow phones, screen readers, map server down).

**Decision (developer, 2026-12-11): (b)** — areas and counts, names after the yes, plus the optional live trip. On
Android the trip must keep running when the app is in the background, so the phone does not close it: a location
foreground service with its own ongoing notification, started by the donor's tap and stopped by arrival, "Stop sharing",
the end of the request or a time limit. Nothing runs in the background at any other time; alerts already arrive by push
with the app closed.

Still needed before it is switched on: the wording of the privacy notice with a new consent version, and an Android
build (new native modules).

**Details settled while building (in specs SCR-M11 / SCR-D08, S-38 – S-42):** a trip lasts 120 minutes at most; the phone
sends a position every 15 seconds at most, rounded to about 100 m; nothing is sent within 500 m of where the donor
started (often their home) unless the hospital is that near; within 200 m of a listed hospital the trip ends by itself
and only the time of arrival is kept; a thana with fewer than 3 ready donors shows "fewer than 3". Donors who already
answered are not counted as ready. The first trip needs its own agreement. Positions reach nobody but the requester.

The privacy texts are drafted in `docs/privacy-changes.md` for the law teacher.

Status: 🟦 server, both screens and the web trip built (switches off); the map picture and the Android background service
wait for the new packages and one Android build.

### Q-097 · 2026-12-11 · Legal · Has the data-protection law changed its name and its duties? — ⏳ for the law teacher
Our texts name the **Personal Data Protection Ordinance 2025**. The Daily Star (7 July 2026) writes that it became the
**Personal Data Protection Act on 15 April 2026**. Two articles describe the duty after a leak differently: one quotes
section 20(1) (tell the authority when significant damage is likely, time limit left to regulations), the other says there is
no mandatory notice at all. The official text was not read, so nothing is changed yet.

**For the law teacher:** (1) the present name to use in the privacy notice, the PRD and the app; (2) whom to tell after a
leak, and how fast (`docs/breach-plan.md` §4); (3) whether health data and a donor's optional live trip (Q-096) need a
separate consent; (4) whether data may be kept on servers outside Bangladesh; (5) the four questions and the new lines in
`docs/privacy-changes.md` (map and shared trip).

**Recommendation:** keep the present wording until the teacher answers, then change every place in one step together with
the new consent version that Q-096 needs, so people are asked to agree only once.

### Q-098 · 2026-12-11 · Data · Hospitals in Dhaka, Rajshahi and Khulna city
The app has no city thanas outside Chattogram (the pilot area), so hospitals in those three cities can't be given an
area and stay in `data/hospitals-to-check.csv`.

**Recommendation:** leave them out for the pilot; add each city's thanas and hospitals when that city opens (vision §7). A
family there can still post with "My place isn't in the list". Status: 🟦 applied.

### Q-099 · 2026-12-11 · P7 #5 · Learn and dengue pages: what shows before a doctor has read them?
The pages (SCR-P03/P04) and the FAQ are written, but no doctor has read them yet. Three things were open.

**Options for the unread pages:** (a) keep the files out of the app until the review; (b) put them in the app, with a rule
that production never shows them before all four files name their reviewer and the day; (c) rely on the switch alone.

**Recommendation (applied, reversible): (b).** The test website can show the real pages for the review and the developer's
check, and a switch turned on by mistake can't bring unread health information to real people.

**Also settled while building:**
1. *Links to the pages:* the dengue strip on the landing page, Home's footer, More, and under the component choice of the
   request form while **Platelets** is chosen. All of them appear only together with the pages.
2. *Words:* the two buttons and the "Reviewed by" line from the spec, in standard Bangla, and one new line for the landing
   strip: "Dengue patient? Read when platelets help" / "ডেঙ্গু রোগী? কখন প্লাটিলেট লাগে, পড়ুন".
3. *No hospital is named* as a place for platelet donation: no source confirms which Chattogram hospitals have a working
   machine today. The page says to call the blood bank first.

**For the doctor:** the pages `src/content/en/learn.md`, `dengue.md` (and `bn/`), and `data/faq.csv`. Sources used: WHO
"Who can give blood"; WHO fact sheet "Dengue" (21 August 2025) and the 2025 WHO guideline on arboviral diseases; CDC
"Clinical care of dengue"; NIH Blood Bank (aspirin, two days); the Safe Blood Transfusion Act 2002 (five tests).

Status: 🟦 applied; the pages stay off until the review.

### Q-100 · 2026-12-11 · Judging · Can a judge simply say "the practice hospital"?
While writing the walkthrough (DEP-07) the sentence for the judges was tested with the app's own parser. It found the place only
when the hospital's full name was said, "উদ্ভাসিত অনুশীলন হাসপাতাল". And a sentence with every detail in it never shows the mark
"AI suggested", because the rules read it all and AI isn't asked (that is how it should be).

**Options:** (a) make judges say the full name; (b) give the practice hospital four short names, as real hospitals have.

**Recommendation (applied): (b).** "Practice Hospital", "অনুশীলন হাসপাতাল", "প্র্যাকটিস হাসপাতাল", "প্র্যাক্টিস হাসপাতাল". They belong to the
practice row only, so real requests are untouched. An existing practice hospital gets them at the next change on the
Practice area page (switch on, new account, move to the venue). The script's sentence leaves only the time open, so AI has
something to suggest; without AI the app asks for it.
Status: ✅

### Q-101 · 2026-12-12 · P7 #6 · "Can I donate?": how much may AI do, and what happens without it?
PRD §6.1 lets AI choose **and rephrase** FAQ entries. Six points were open while building SCR-M08.

1. **Who writes the answer?** (a) AI picks an entry and rewrites it; (b) AI only picks, and the approved text is shown word for
   word. **Applied: (b).** A rewritten health answer could say something the doctor never approved, and nobody would see it
   before the reader does. The prompt in specs §6.10 changed accordingly.
2. **Illness in the question.** The redaction list (PRD §6.2) already knows the words. When it finds one, the fixed "ask a doctor or
   the blood bank" reply comes at once and nothing is sent to AI. **Applied.**
3. **Without AI** (switch off, daily cut-off, no answer, no network) the screen searches the FAQ on the phone itself; the question
   never leaves it. **Applied.**
4. **The limit S-29** counts only questions that reach AI. Opening the listed questions is never limited. **Applied.**
5. **The privacy notice doesn't name this use.** Its AI section speaks only of request text. So `ai.features.assistant` now
   starts **off**: the assistant goes out as a plain FAQ search. The line for the notice is in `docs/privacy-changes.md`, for
   the law teacher; after the new version is in force the AI half may be switched on (Admin → AI controls). **Applied.**
6. **Getting `data/faq.csv` into the app.** No script may run against production except the three in CLAUDE.md rule 17. So the
   FAQ screen (SCR-A12) has a button that adds the prepared questions as drafts; a super-admin approves each one after the doctor
   has read it. **Applied.**

"Common answers are cached" (PRD §6.3) is met without a cache: the FAQ's own questions and the listed ones are answered
without AI. Practice accounts may use the assistant (the FAQ holds no personal data); their AI log rows are marked practice.
Status: 🟦 applied, reversible; point 5 waits for the law teacher.

### Q-102 · 2026-12-12 · P7 · The map drawn: how it looks and moves
The developer asked for an app and website that are interactive and smooth, with custom icons, and said the web size limit
no longer counts ("we will modify it later"). Choices made while drawing the map (Q-096 (b)):

1. **Layout.** (a) The map scrolls with the page and needs two fingers; (b) the map stays at the top and the rows slide over it,
   like ride apps; side by side from 1024 px. **Applied: (b).** One finger moves the map, nothing fights the page's scroll. In
   a very low window (landscape phone) the map scrolls with the rows so they stay reachable.
2. **Marks.** Our own pictures (hospital pin with a cross, thana circle, green count bubble sized by the number, red drop for a
   donor who said yes, navy scooter for one on the way with a dotted curve — not streets, which we don't know — and a blue dot
   for "You are here"). The rows use the same pictures, and tapping a row moves the map to its mark. **Applied.**
3. **Base-map names on Android.** MapLibre Native can't join Bangla letters, so Android shows street and place names in English;
   our marks and rows are in the reader's language. The web map shows Bangla names with our own font. **Applied.**
4. **Motion.** Marks pop in, a picked one grows, donors on the way glide to a new position, the map flies to a picked row. All of
   it stops with "reduce motion". **Applied.**
5. **Web size.** The 600 KB first-load limit (specs §7.1) is dropped; the check reports the size and still fails on any phone
   number. The map's code (about 300 KB gzip) loads only when a map opens. The first screen ≤ 3 s stays the goal. **Applied.**

Status: 🟦 applied, reversible.

### Q-103 · 2026-12-12 · P7 · Own icons and motion across the app
The developer asked for the app and website to be interactive and smooth, with custom icons ("we will modify it later").

1. **Icons.** (a) Keep lucide everywhere; (b) our own set where people look first, lucide for the rest; (c) replace every
   icon. **Applied: (b).** Tab bar (Home, My requests, Donate, Volunteer, Admin, More), Home's "Need blood" button, alerts
   row and donor card, and the landing page's two main buttons. One family: 24 grid, round 2 px lines, a blood drop in each;
   the picked tab fills in and its line gets heavier (not colour alone). Drawn in code (`react-native-svg`, already used).
2. **Motion.** The picked tab's soft pill grows and its icon hops (a spring); tabs slide briefly when switched; buttons press
   in to 97 %; on the web a page's content rises 10 px into place in 240 ms (no fade, so text never shows half-drawn).
   Android pages keep their own slide. All of it is off with "reduce motion", and the web reads that setting at once.
   **Applied.**

Status: 🟦 applied, reversible; shapes and timings can change later without touching product rules.

### Q-104 · 2026-12-21 · P7 · Go-live to udvasito.com
The developer: the map and trip passed on the phones (for_me 44, 45); the law teacher read the privacy notice and terms
and asked for **no changes**; "go live now" with one release Android app.

1. **Legal version.** (a) Rename the version from `2026-11-28-pilot`; (b) keep it. **Applied: (b).** The text the teacher
   read is that version, word for word; a new id would make everyone agree again to the same text (and the welcome screen's
   offline copy must equal `settings.consentVersion`). The next text change (docs/privacy-changes.md: live trip, assistant
   AI) gets a new version and a new agreement anyway. DEP-02a ✅ 2026-12-21.
2. **Production switches.** Only features that passed the developer's QA go on in production. `mapView` passed; `liveTrip`
   passed too but stays **off** in production until the privacy notice names it (privacy-changes.md). Every other switch
   stays off until its for_me check passes. **Applied.**
3. **How production is deployed.** ADR-024 had `npx convex deploy` run inside the production Worker build with a
   `CONVEX_DEPLOY_KEY` build secret in Cloudflare. (a) Keep that (the developer creates and pastes a secret key);
   (b) deploy the production Convex functions from the developer's PC like staging (`CONVEX_DEPLOYMENT=dev:silent-elk-966
   npx convex deploy`), and let the production Worker build only the website (`npm run build:web`) with the three public
   `EXPO_PUBLIC_*` values as plain variables, as staging does. **Applied: (b)** — no secret leaves Convex, one fewer step
   for the developer. Order on every release: Convex first, then merge to `main`.
4. **Release build and Sentry.** The production build profile still uploaded source maps to Sentry, which needs a
   `SENTRY_AUTH_TOKEN` we don't have; the build would fail. **Applied:** `SENTRY_DISABLE_AUTO_UPLOAD=true` as in the
   test profiles. Crash reports still arrive (scrubbed); their stack traces are less readable until a token is added.

Status: 🟦 applied.

### Q-105 · 2026-12-22 · P7 · CI "Dependency audit" red since a new `plist` advisory
`npm audit --omit=dev --audit-level=high` fails on every branch since GHSA-rwwr-mcmf-whxp (plist < 5.0.1, uncontrolled
recursion in the binary plist parser), reached through `expo` → `@expo/config-plugins` → `xcode` → `simple-plist` →
`plist`. That code edits iPhone (Xcode) projects at build time; it is not in the Android app or the website and never
reads input from users. Options: (a) wait for Expo's patched release (Dependabot's expo-sdk group PR) and leave the step
red meanwhile; (b) an npm `overrides` to plist 5 (a major version under Expo's build tools, untested, changes the lock
and the native fingerprint); (c) let the audit skip this one advisory (needs an allow-list script).
**Recommendation: (a)** — no user-facing risk, and (b) could break builds right at go-live. Status: ⏳ waiting for Expo.
