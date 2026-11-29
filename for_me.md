# for_me.md — your checklist

This file lists **only the things a human has to do**. Claude Code (the AI) does everything else.
**It is a live checklist:** Claude updates it every time you finish something, so you always see what is
finished and what to do next.

| Sign | Meaning |
|---|---|
| 👉 | **Do this now** (in the order shown) |
| ✅ | Finished — thank you! |
| ⏳ | Later — Claude will tell you when |
| 👥 | A job for another team member |

_Last updated: Sun 29 Nov 2026._

> 🔒 **Golden rules**
> 1. **Never enter a credit/debit card** on any website for this project. If a site asks for a card, stop and tell Claude.
> 2. **Never paste a password, key or token into the chat.** Claude tells you where to paste it instead (a website's
>    "secrets" or "environment variables" page). The code is public on GitHub — anything pasted into code is public.
> 3. Use the team Gmail **udvasitobd@gmail.com** for every new account.

---

## 👉 Do now

### ✅ 1. Cloudflare connected to GitHub (28 Nov) — the test website is live
You said yes and typed GitHub's email code. **https://staging.udvasito.com** now builds itself every time the
`staging` code changes. You can open it and sign in with Google to look around (it is the test copy: nothing there is
real, and real people should not use it yet).

### ✅ 6. New screens on your phone (28 Nov) — consent and profile work
You reopened the app, accepted the terms and filled in your profile. **From now on you never need the close-and-open
trick:** when a new version is ready, a dark-blue bar at the top says **"New version available"**. Tap **What's new**
to read what changed, then **Update now** — the app restarts by itself in a few seconds. Tap **✕** if you are busy;
the bar comes back the next time you open the app. The website (staging.udvasito.com) shows the same bar.

### ✅ 5. Test app installed on your iQOO phone (28 Nov) — Google sign-in worked
The first phone version of UDVASITO is ready (a test copy: it talks to the test server, not the real one).
1. On your **phone**, open **Chrome** and go to the build page:
   **https://expo.dev/accounts/udvasitos-team/projects/udvasito/builds/2c7bb228-48f2-4e3e-a348-e2e6d675ec05**
   If Expo asks you to log in, tap **Continue with Google** and pick the team Gmail.
2. Tap **Install** (or the download button). Chrome downloads a file ending in **.apk**. If Chrome warns
   "this type of file can harm your device", tap **Download anyway**: it is our own app.
3. Open the downloaded file (tap the notification, or Chrome menu ⋮ → **Downloads**).
4. Android asks to **allow Chrome to install unknown apps** → tap **Settings** → switch on **Allow from this source** →
   press back.
5. Tap **Install**. The iQOO phone may show a security check or say the app is "not from an app store": choose
   **Continue installing** / **Install anyway**. If **Google Play Protect** says "unsafe app blocked", tap
   **More details** → **Install anyway**. (This happens to every app that isn't in the Play Store yet.)
6. Open **UDVASITO**. When it asks to **send notifications**, tap **Allow** — that is how blood requests reach you.
7. Sign in with Google and pick the **team Gmail** (while we test, Google only lets that account in).
8. Look around. Then write in the chat: **"app installed"** and anything that looked wrong or confusing. A screenshot
   is fine — just cover any phone number on it.

### ✅ 7. P2 merged (28 Nov) — the complete matching rules are on the test server
You said "merge". The test server has the new rules, and your iQOO gets them through the bar at the top:
**"New version available"** → **Update now**.

### 👉 8. Three-phone test of P2 (about 45 minutes, with two helpers)
**Why:** the computer tests prove the rules; this proves them on real phones: alerts arrive, numbers show, and a
backup donor moves up by itself.
**Phones:** **iQOO** = the family (posts the request, team Gmail) · **POCO M2** = donor A · **Redmi Note 12** = donor B.
Each phone needs its **own SIM** (own number) and its **own Google account**.

**A. Once, before the test (about 15 minutes)**
1. **Make the team account the test server's boss (super-admin)**, so the iQOO can check the donors' numbers in person.
   Claude's safety system doesn't let it do this itself (it decides who controls the server), so you click it:
   **https://dashboard.convex.dev** → project **udvasito-staging** → deployment menu at the top → **Production**
   (`outstanding-grasshopper-711`, the **test** database) → **Functions** (left) → **admin/bootstrap** →
   **bootstrapSuperAdmin** → **Run function** → replace the box with
   ```
   {"email": "udvasitobd@gmail.com"}
   ```
   → **Run**. An answer with `"role": "superadmin"` = done. On the iQOO, the **More** tab now shows
   **"Verify someone in person"** (close and reopen the app if it doesn't).
2. **Let the helpers' Google accounts in** (Google only lets listed accounts sign in while we test):
   **https://console.cloud.google.com** → project **UDVASITO** → **Google Auth Platform** → **Audience** →
   **Test users** → **+ Add users** → type the two Gmail addresses that will sign in on the POCO and the Redmi → **Save**.
3. **Install UDVASITO on the POCO and the Redmi:** the same taps as step 5 below (same link).
4. **Xiaomi phones stop apps in the background unless you tell them not to.** On both phones: press and hold the
   UDVASITO icon → **App info** → **Battery saver** → **No restrictions**; turn on **Autostart**; **Notifications** →
   allow. Then open UDVASITO; if the bar says **"New version available"**, tap **Update now**.

**B. Make the two donors (about 10 minutes, on the POCO and on the Redmi)**
1. Sign in with the helper's Gmail, accept the terms, fill in the profile (age 18 or more).
2. **Home** → **"Become a donor — it takes 2 minutes"** → blood group **O+** on both phones → District **Chattogram**
   → Area **Panchlaish** → tick the three boxes → **"Start receiving requests"**.
3. Check the number: **Home** → **Verify** → **"Verify in person (at a campus drive or with a volunteer)"**. The donor
   phone shows **"Your code: ……"** (valid for 10 minutes).
   On the **iQOO**: **More** → **"Verify someone in person"** → type that code → the iQOO says *"Ask … to call your
   phone now"* → call the iQOO from the donor phone → reject the call → check the last 4 digits → **"It matches"**.

**C. The test (about 20 minutes): write down the time of each ✔**
1. **iQOO:** **Home** → **"Request blood now"** → **O+**, **1** bag, where: **Chattogram → Panchlaish**, when: today,
   a few hours from now → **"Post request"**.
   ✔ Within about a minute **both** donor phones get an alert, also with the screen locked.
2. **POCO:** open the alert → **"I can help"** → **Confirm**.
   ✔ The iQOO shows the POCO donor's name and a **Call** button; the POCO shows the family's number. Call once: it rings.
3. **Redmi:** open the alert → **"I can help"** → **Confirm**.
   ✔ The Redmi says *"… You're on standby — we'll tell you right away if you're needed."*
4. **POCO:** open the request → **"I can't make it anymore"** → **Confirm**.
   ✔ The Redmi gets an alert that it is now confirmed; the iQOO now shows the Redmi donor.
5. **iQOO:** open the request → **"All bags arranged — close request"** → **Confirm**.
   ✔ The donor phones show the request as closed.
6. **Pause test:** **Redmi** → **Donate** tab → **Pause requests** → **1 week** → **Pause**. **iQOO** posts a second
   request (same as step 1). ✔ Only the **POCO** gets the alert. Then close it like step 5, and on the Redmi turn
   requests back on.
7. **Tomorrow:** the Redmi gets **"Did the donation happen?"**. Tap **No** (nobody really donated, so no rest period
   starts).
8. Write in the chat: **"three-phone test done"**, with the times and anything that didn't work. A screenshot is fine:
   cover any phone number on it.

### 👉 10. The 30-second volunteer test (about 15 minutes, after step 8 — same phones)
**Why:** P3's promise: when no donor says yes within 30 seconds, the family sees a real volunteer's number.
**Phones:** **iQOO** = the family and the admin (team Gmail) · **POCO M2** = the volunteer (its number must already be
checked — step 8 B3).
1. **POCO:** **More** → **"Apply to volunteer"** → Areas: **Chattogram** → **Whole district** → write one line in
   *"Why do you want to volunteer?"* → tick the box → **"Send application"**.
   ✔ The POCO says *"Application received. An admin will review it soon."*; the iQOO gets an alert about it.
2. **iQOO:** **Admin** tab → **"Volunteer applications"** → the POCO helper → **"Approve"**.
3. **POCO:** close and reopen the app → a **Volunteer** tab appears → turn on **"I'm on duty"**.
4. **iQOO:** **Home** → request blood → group **AB-** (no donor in the test has it), **1** bag, **Chattogram →
   Panchlaish**, today → **"Post request"**. Start a stopwatch.
   ✔ At once the POCO gets **"New request in …: AB- …"** (volunteers on duty hear of every request in their areas).
   ✔ About **30 seconds** later the iQOO shows **"A volunteer can help you now"** with the POCO helper's first name and
   a **Call** button. ✔ The POCO gets **"Your number was shared with a family"**.
5. **POCO:** **Volunteer** tab → the AB- request is on the board → open it → **"I'm on it"**.
6. **iQOO:** close the request (**"No longer needed"** → **Confirm**). **POCO:** turn **"I'm on duty"** off.
7. Write in the chat: **"volunteer test done"**, with the seconds you measured in step 4 and anything that didn't
   work (cover any phone number on a screenshot).

### 👉 12. Make the Gemini AI key (about 5 minutes)
**Why:** P4 is built (the "Tell us quickly" box, voice, website alerts, the alert guide, posting without signal). The
box fills the form by itself from a typed or pasted message; when it can't find something, it asks Google's free
Gemini AI, which only ever sees the message with names and numbers removed. Without the key the box still works,
just without the AI. The key is a secret: 🔒 never paste it into the chat.
1. Open **https://aistudio.google.com/apikey**. If it asks you to sign in, sign in yourself with the team Gmail
   **udvasitobd@gmail.com**. If it shows terms, tick the box and click **Continue**.
2. Click **Create API key** (top right). If it asks for a Google Cloud project, choose **UDVASITO**
   (`udvasito-516006`). That project has no billing, so the key stays free. Click **Create key**.
   🔒 If you see **"Set up billing"** or **"Upgrade"** anywhere, don't click it.
3. Click the copy icon next to the new key (a long line starting with `AIza…`).
4. Open **https://dashboard.convex.dev** → project **udvasito-staging** → deployment menu at the top → **Production**
   (`outstanding-grasshopper-711`, the **test website's** database) → **Settings** (left) → **Environment
   Variables** → **+ Add**. **Name:** `GEMINI_API_KEY` · **Value:** paste (Ctrl + V) → **Save**.
5. Deployment menu at the top again → choose the **Development** one (`wry-tern-774`) → **Settings** →
   **Environment Variables** → **+ Add** → the same name `GEMINI_API_KEY` and the same key → **Save**.
6. Write in the chat: **"gemini done"**.

### ⏳ 13. P4 phone tests (after P4 is merged; Claude sends the exact steps)
About 20 minutes on the test phones: post a request in **airplane mode**, then switch it off; the request must arrive
exactly once. Website alerts in Chrome on an Android phone and on a computer. **"Send me a test alert"** on each phone
with the screen locked.

### ✅ 9. P3 merged (29 Nov) — on the test server and sent to the phones
P3 (volunteers, "a human within 30 seconds", and "Privacy & my data") passed the careful review (9 problems found,
all fixed, 1146 automatic tests). GitHub's size check then found the website 12 KB too heavy; Claude made the admin
and volunteer screens load only when someone opens them, and it passed. Pull request #13 is merged, the test server
and https://staging.udvasito.com have it, and the phones get it through the bar at the top (**"Update now"**). Next
for you: step 8, then step 10.

### ⏳ 11. Optional, 1 minute: add the 4 new settings rows to the test server
Claude's safety system stopped Claude from running this one (the word `--prod` in it looks like the real server, but
here it means the **test** server). Nothing breaks without it — the app uses the same values by default; the rows
only matter later, when admins change settings on a screen. If you want it now, type this in the Claude chat box
(the `!` runs it on your computer):
```
! npm run seed:settings -- --prod
```

### 👉 2. Share the team to-do doc with members 2–5
Open **https://claude.ai/artifact/PJT9GL12qaHMyQ63Tw2L6v** → **Share** → add the four members (or copy the link and send it in your team group). The most
urgent jobs in it: **member 4 books the law teacher** to read the privacy notice + terms Claude wrote, **the hospital
list** (members 2 + 4). (The test phones are found: POCO M2 and Redmi Note 12.) Nobody else can open the link until you share it.

### 👉 3. Make the **test** Telegram bot (about 5 minutes)
**Why:** people verify their phone number by tapping a button that opens this bot in Telegram. The code is ready; it
only needs its own bot. This one is for the test website (staging) — the real one comes later.
1. On the computer open **https://web.telegram.org** → it shows a QR code. On your phone open **Telegram** →
   **Settings** → **Devices** → **Link Desktop Device** → point the phone at the QR code.
2. In Telegram on the computer, search **@BotFather** (the one with the blue tick ✔) → open it → click **Start**.
3. Send this message: `/newbot`
4. It asks for a name. Send: `UDVASITO test`
5. It asks for a username (it must end in "bot"). Send: `udvasito_test_bot`
   If it says the name is taken, try `udvasito_staging_bot`, then `udvasito_test1_bot`.
6. BotFather answers **"Done! Congratulations…"**. Under **"Use this token to access the HTTP API:"** there is a long
   line like `123456789:AAH…`. That is a **secret password for the bot** — 🔒 never paste it into the chat. Click it
   once (Telegram copies it).
7. Open **https://dashboard.convex.dev** → click the project **udvasito-staging** → at the top, open the deployment
   menu and choose **Production** (its name is `outstanding-grasshopper-711` — this is our **test website's**
   database, not the real one) → **Settings** (left) → **Environment Variables** → **+ Add**.
   - **Name:** `TELEGRAM_BOT_TOKEN`
   - **Value:** paste (Ctrl + V) → **Save**.
8. Write in the chat: **"test bot done, it is @…"** with the username from step 5 (the username is not secret).
   Claude does the rest (a second secret, connecting the bot, switching the button on).

### 👉 4. Put the helpline number in (about 3 minutes)
**Why:** when nobody says "yes" to a blood request within 30 seconds, or no donor matches at all, the app shows a
**"Call the UDVASITO helpline"** button. The plan says this is the super-admin's phone (yours), on loud at night. The
button stays hidden until a number is set. The number is never in the website's code: the app asks for it only when
someone taps the button. You type it yourself because it is your personal number.
1. Open **https://dashboard.convex.dev** → project **udvasito-staging** → deployment menu at the top → **Production**
   (`outstanding-grasshopper-711`, the **test website's** database).
2. Click **Functions** (left) → open **admin/ops** → click **setSetting**.
3. Click **Run function** (top right). In the box that opens, replace everything with this, putting your number
   after `+880` (11 digits starting with 01 → drop the first 0, e.g. 01712345678 → `+8801712345678`):
   ```
   {"key": "fallbackContactPhone", "value": "+8801XXXXXXXXX", "reason": "helpline for the test website"}
   ```
4. Click **Run**. It answers `null` = done. An error saying "wrong format" means a digit is missing: check the number.
5. Write in the chat: **"helpline done"** (don't write the number).

---

## ✅ Done

| | What you did | When |
|---|---|---|
| ✅ | Created the team Gmail, the GitHub account + repository, the Convex and Expo accounts | before 27 Nov |
| ✅ | Bought the domain **udvasito.com** (Namecheap) | 26 Nov |
| ✅ | **Step 1** — Chrome signed in as the team Gmail, Claude extension connected | 27 Nov |
| ✅ | Answered **Q-001** (dates), **Q-002** (use udvasito.com everywhere), **Q-003** (Claude decides) | 27 Nov |
| ✅ | **Step 2** — logged in to Convex and Expo on this PC (Claude checked) | 27 Nov |
| ✅ | Said yes: download the places files; Google Cloud + Firebase + AI Studio terms | 27 Nov |
| ✅ | **Step 3b** — Google sign-in secrets into Convex (Claude tested: sign-in works) | 27 Nov |
| ✅ | Said yes: merge pull request #1 after its review | 27 Nov |
| ✅ | Said yes: set up Sentry (error reports), Cloudinary (share pictures), Firebase (phone alerts) | 27 Nov |
| ✅ | **Step 3c** — Cloudinary keys into all three Convex servers (Claude checked) | 27 Nov |
| ✅ | **Step 6** — Firebase file, push key and the app's signing key on Expo (Claude checked) | 27 Nov |
| ✅ | Said yes: delete the two secret files (Claude deleted them for good) | 27 Nov |
| ✅ | Decided: **Cloudflare instead of Vercel** for the website (written down as ADR-024) | 27 Nov |
| ✅ | **Signed in to Namecheap** → Claude switched udvasito.com to Cloudflare (nameservers `jen` + `marvin`; the internet already sees it; email records kept) | 27 Nov |
| ✅ | ~~Step 4 — Vercel account~~ → not needed any more (replaced by Cloudflare) | 27 Nov |
| ✅ | **Step 5** — Expo robot `github-actions` + its key saved on GitHub as `EXPO_TOKEN` (Claude checked the name) | 27 Nov |
| ✅ | **Namecheap contact email verified** (the domain can't be suspended for that any more) | 27 Nov |
| ✅ | **Checked the promo videos:** they show **www.udvasito.com** — fine: Claude set Cloudflare to forward www.udvasito.com to udvasito.com and tested it | 27 Nov |
| ✅ | Cloudflare confirmed: **"Your domain is now protected by Cloudflare"** (udvasito.com is active there) | 27 Nov |
| ✅ | Said **merge** for pull request #2 after its review + fixes (Claude merged it once GitHub's checks passed) | 27 Nov |
| ✅ | Told Claude your test phone: **iQOO Z10 Turbo Pro** | 27 Nov |
| ✅ | Said **"do the recommendations"** → questions Q-004, Q-006, Q-007, Q-008, Q-009 settled | 27 Nov |
| ✅ | Said **start the next phase** → P1 (the first real version) has started | 27 Nov |
| ✅ | Said **merge** for pull request #3 (P1, after its review + 6 fixes) and **yes** to Cloudflare ↔ GitHub; typed GitHub's email code | 28 Nov |
| ✅ | Answered **Q-022 … Q-026** ("your recommendation") | 28 Nov |
| ✅ | Said **"yes build"** → the first phone app was built (the first try stopped on a setting; Claude fixed it and used the spare build) | 28 Nov |
| ✅ | **Step 5** — installed the test app on the iQOO phone; Google sign-in worked; sent the screenshot of the "accept the terms" screen | 28 Nov |
| ✅ | Decided: **Claude writes the privacy notice and terms** (English + Bangla); a law teacher reads them before the real website goes live | 28 Nov |
| ✅ | **Step 6** — got the update on the phone, accepted the terms, filled in your profile ("profile done") | 28 Nov |
| ✅ | Asked for the **"New version available" bar** with what's new — built and sent to the phone | 28 Nov |
| ✅ | Said **continue with the next phases** → P2 (complete matching rules) has started | 28 Nov |
| ✅ | Said **merge** for P2 and gave the two other test phones (**POCO M2**, **Redmi Note 12**); said **ok** to the P3 plan | 28 Nov |

> 💡 Namecheap **auto-renew is off** — the domain is paid until **26 Nov 2027**. Turning it on is your choice (it uses
> the card saved at Namecheap — the project's one yearly payment). Claude will remind you in October 2027.

---

## ⏳ Later (Claude will tell you when)
- ⏳ **One key for the real website:** you copy a "deploy key" from Convex and paste it into Cloudflare (Claude shows
  you exactly where). Before the real website **udvasito.com** goes live, Claude asks you first.
- ⏳ **The real Telegram bot** (same taps as 👉 3, name `UDVASITO`, username `udvasito_bot` or similar) — just
  before the real website goes live; its token goes into the **udvasito-prod** project instead.
- ⏳ **Optional tidy-up:** Claude made a stray file by mistake at `E:\GIT\Git\check.log` and wasn't allowed to
  delete it. You can: open File Explorer → go to `E:\GIT\Git` → right-click **check.log** → **Delete**.
- ⏳ **Law teacher's read** of the privacy notice and terms (member 4 arranges it): before the real website goes live,
  the teacher reads them at **https://staging.udvasito.com/privacy** and **/terms** (both languages) and sends notes;
  Claude puts the fixes in. Nothing goes to the real website before this.

---

## 👥 Jobs for the team (pass these on)
Every job for members 2–5 is now in one shared doc: **UDVASITO team to-do** → https://claude.ai/artifact/PJT9GL12qaHMyQ63Tw2L6v
- It has a table of the **11 jobs that must be finished before the first campus drive** (with a Status column the
  team changes themselves), then one checklist per member with plain step-by-step instructions, and a second tab
  **Bangla to check** where member 3 types fixes next to each Bangla line Claude wrote.
- 🔒 Only you can open the link until you share it: open it → **Share** (top right) → add the members, or copy the link.
- When someone sends you their work (the hospital sheet, the legal text, Bangla fixes…), give it to Claude in the chat;
  Claude puts it into the app and ticks the job in the doc.
- Team numbers: **member 1 = you (developer)**, member 2 = recruitment, member 3 = Bangla, FAQ and testing,
  member 4 = operations and data protection, member 5 = presentation. (Claude wrote "member 1" for the Bangla
  review by mistake earlier; it is member 3.)

## ❓ Questions waiting for you / the team
See `docs/questions.md` — Claude writes each question with a recommended answer. You said "do the recommendations",
so Claude follows them unless you say otherwise. Still waiting on people: **Q-005** (member 3's texts), **Q-009**
(the law teacher's read of the draft Claude wrote — member 4 arranges it).
- ✅ **Q-010** — the test phones: iQOO Z10 Turbo Pro, POCO M2, Redmi Note 12. **Q-038** — no 2 GB phone (your
  decision, 28 Nov): the POCO M2 is the low-end test phone.
- ✅ Q-011, Q-012, Q-013, Q-014 — you answered (recommended options; "default Bangla translation everywhere").
- 🟦 **Q-015** (one verified account per phone number), **Q-017** (what the Telegram bot says), **Q-018** (donor
  form words; the health-data consent follows the main consent version) and **Q-019** (request form words; a request
  shows "verified" only when its contact number is your own verified number) — Claude used the
  recommendation; just read them and say if you want something different.
- 🟦 **Q-020, Q-021** — words Claude chose for push alerts and answering a request. Claude used the recommendation;
  read them if you like.
- ✅ **Q-022 … Q-026** — you said "your recommendation" (28 Nov): copy-number button on Android (arrives with the next
  app build), "No longer needed" message to donors who already said yes, and Q-024/025/026 kept as built.
- 🟦 **Q-029 … Q-036** — small rules Claude had to fill in while building P2 (waves, "still coming?", pausing,
  reports, daily limits). Claude used the recommendation each time (you said "do the recommendations"); read them if
  you like.
- 🟦 **Q-039 … Q-050** — the same for P3: volunteers, the hotline, the board, finding donors, "Privacy & my data"
  (what deleting an account removes and when) and the automatic flags (the list of money words like "bKash" and
  "টাকা" that put a request in front of an admin). Read them if you like; say if you want something different.
- ❓ **Q-027** — how long the daily backups are kept (the privacy notice needs it). Not urgent: no backups exist yet.
- ❓ **Q-016** — when a volunteer says "It doesn't match", should the person see a short message? Claude suggests yes
  (option A, the text is in the file). Until you answer, the screen simply shows the button again.

---

## Good to know
- **How to run a command:** in VS Code (or Windows Terminal) open the folder `E:\ROUGH CODING\Udvasito new`, type the
  command and press **Enter**. Inside Claude Code you can type `!` and then the command (for example
  `! npx convex login`) — then Claude sees the output too.
- **Google sign-in "Testing" mode:** only listed test accounts can sign in for now (udvasitobd@gmail.com). To test
  with your own Gmail: Google Cloud → **Audience** → **Test users** → **+ Add users** → type it → **Save**. Before the
  real launch Claude asks you to switch it to **In production**.
- **Google security checks** ("Is it you?", phone codes) are always yours — Claude is not allowed to do them.

## Glossary (short)
- **Convex** = our database + server (free).
- **Cloudflare** = puts the website online at udvasito.com and runs its "address book" (DNS) (free).
- **Namecheap** = where the name udvasito.com is registered (the only thing we pay for, once a year).
- **Nameservers / DNS** = the internet's address book that says where udvasito.com lives. Ours now points to Cloudflare.
- **Expo / EAS** = builds the Android app file (APK) (free, 15 builds a month).
- **Staging** = our private test copy (staging.udvasito.com). **Production** = the real app people use (udvasito.com).
- **PR (pull request)** = a proposed change to the code. Claude never merges one before it has been reviewed and fixed.
