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

_Last updated: Wed 2 Dec 2026._

> 🔒 **Golden rules**
> 1. **Never enter a credit/debit card** on any website for this project. If a site asks for a card, stop and tell Claude.
> 2. **Never paste a password, key or token into the chat.** Claude tells you where to paste it instead (a website's
>    "secrets" or "environment variables" page). The code is public on GitHub — anything pasted into code is public.
> 3. Use the team Gmail **udvasitobd@gmail.com** for every new account.

---

## 👉 Do now

### 👉 16. Check P6 yourself — the public website pages (about 15 minutes, no Claude in Chrome needed)
Claude in Chrome is paused, so Claude checked P6 with automatic tests (13 website tests in a real Chrome, 2170 unit
tests, Lighthouse). These steps let **you** see it with your own eyes. Claude tells you in the chat when P6 is merged;
until then, use the preview link Claude gives you instead of `staging.udvasito.com`.

**A. The pages (phone, on mobile data is best — that's how most people will open it)**
1. Open **https://staging.udvasito.com** in Chrome.
   ✔ The red UDVASITO drop shows on white **at once**, then **"One request. The right donor. Minutes, not hours."**
   ✔ A moment later the letters change shape slightly — that is the Noto font arriving. Expected.
2. Tap **বাংলা** (the language switch). ✔ Everything is in Bangla. Tap **English** to go back.
3. Scroll down → **"Read all 7 commitments"**. ✔ The About page: the team's roles (no personal numbers), the 7
   Responsible-AI commitments, data credits. Tap **"View the code on GitHub"** ✔ GitHub opens. Come back → **Back**.
4. **"Download app"** ✔ "Get the UDVASITO app" with the iPhone steps ("Open udvasito.com in Safari.") and the computer
   steps. The Android download button appears only after an admin sets the APK link (with the next release, Q-073).
5. **Back** → **"Need blood"** ✔ the Welcome screen (terms and privacy to accept) — the same gate as the app.
6. At the bottom of the landing page: **Privacy** ✔ the privacy notice opens; **Terms** ✔ the terms open.

**B. Install it like an app (computer, Chrome)** — at the right end of the address bar, click the small
**install icon** (a screen with a down arrow) → **Install**. ✔ UDVASITO opens in its own window with the red drop icon.
(On an Android phone: Chrome menu **⋮** → **Add to Home screen** → **Install**.)

**C. The speed and accessibility score (computer, Chrome, about 5 minutes)**
1. Chrome menu **⋮** → **New Incognito window** (add-ons change the score), open **https://staging.udvasito.com**.
2. Press **F12** → at the top of the panel that opens, click **»** → **Lighthouse**.
3. **Mode:** Navigation · **Device:** Mobile · tick **Performance**, **Accessibility**, **Best practices** →
   **Analyze page load**. Wait about 30 seconds.
4. What you should see: **Accessibility 100**, **Best practices 90+**, **Performance about 60–75**,
   **Largest Contentful Paint about 4–5 s**. The documents ask for 3 s; a website built the way ours is can't reach
   that on Lighthouse's slow phone network — Claude explains why and what to do in **Q-075** (`docs/questions.md`).
   Run it twice: the numbers move by ±10 each time. Write both results in the chat if you like.

**D. GitHub's automatic checks (any browser)** — open **https://github.com/udvasitobd/udvasito-main** → **Actions**
tab → the newest **CI** run. ✔ A green tick. Click it → **Check**: every step is green, including **"Secrets audit"**
(it searches the whole history of the code for leaked passwords or keys).

### 👉 17. Let GitHub test "post → match → accept" by itself (one time, about 20 minutes — after 👉 8 A1)
**Why:** before the real website goes live, GitHub signs in as two practice accounts on the test website, posts a
practice request, the practice donor says **"I can help"**, and it checks that both sides see each other — every time,
without a person. Practice requests never reach real donors.
**You need:** the iQOO signed in with the team Gmail as **super-admin** (👉 8, step A1) and one more phone (the POCO).

**A. Make two practice accounts (iQOO)**
1. **Admin** tab → **Practice area** → switch **"Practice area enabled"** on.
2. **"Create practice account"** → Name: `Smoke requester` → Role: **Member** → Donor group: **None** → create.
   A card shows **Practice ID** (like `P-01`) and a **6-digit PIN**. Write both on paper → **"I have written it down"**.
3. **"Create practice account"** again → Name: `Smoke donor` → Role: **Member** → Donor group: **B+** → create →
   write down its ID and PIN.

**B. Set up both accounts once (POCO, in Chrome — not the app)**
1. Open **https://staging.udvasito.com/sign-in** → **"Practice sign-in (for judges and training)"** → the requester's
   ID and PIN → accept the terms → fill in the profile with the POCO's number → sign out (**More** → **Sign out**).
2. Sign in the same way with the **donor's** ID and PIN → profile with the POCO's number → **Home** →
   **"Become a donor — it takes 2 minutes"** → District **Chattogram** → any area → tick the boxes → **"Start receiving
   requests"**.
3. Check the donor's number in person, like 👉 8 B3: **Home** → **Verify** → **"Verify in person (at a campus drive or
   with a volunteer)"** shows a 6-character code → on the iQOO: **More** → **"Verify someone in person"** → type the
   code → the POCO calls the iQOO → reject the call, check the last 4 digits → **"It matches"**.
   (The POCO's number can be verified once as a real account and once as a practice account — they never meet.)

**C. Give GitHub the IDs and PINs (they are secrets — never in the chat)**
1. **https://github.com/udvasitobd/udvasito-main** → **Settings** (top right of the repository) → left menu
   **Secrets and variables** → **Actions** → green **"New repository secret"**.
2. Make these four, one at a time (Name exactly as written, Secret = what you wrote on paper) → **Add secret**:
   `E2E_PRACTICE_REQUESTER_ID` · `E2E_PRACTICE_REQUESTER_PIN` · `E2E_PRACTICE_DONOR_ID` · `E2E_PRACTICE_DONOR_PIN`

**D. Run it** (between 7 am and midnight) — **Actions** tab → left list **Practice smoke** → **Run workflow** →
**Run workflow** (green). ✔ After about 3 minutes, a green tick. Between midnight and 7 am alerts are quiet, so it
skips the test and still shows green — that run proves nothing; run it again in the day.
If it's red, tell Claude — the log shows which step failed, never a number. It also runs by itself on every pull
request into the real website.
**Until C is done**, that check on a pull request into the real website is **red on purpose**, with the note
"Practice smoke not run" — it reminds us the test has never really run. It is not a fault in the code.

### ⏳ 18. Phone checks for P6 (member 3, about 30 minutes — after the release app, build #5)
From the QA checklist (specs §7.9), on the POCO M2:
1. **TalkBack** (the screen reader): **Settings** → **Accessibility** → **TalkBack** → on. Post a request and, on a
   second phone, accept it — using only TalkBack (swipe right to move, double-tap to press). ✔ Every button says what
   it does; nothing is skipped. Turn TalkBack off: hold both volume keys for 3 seconds.
2. **Text at 200 %:** **Settings** → **Display** → **Font size** → largest, and **Display size** → largest. Open
   **Home**, **Request blood now** and an alert. ✔ No button is cut off; every word can be read.
3. **The usability test** (5 first-timers, a stopwatch): everything is in `docs/usability-test.md` — the script, the
   task card and the results table.

### 👉 19. Check P7 feature 1 — "This may already be posted" and merging (about 20 minutes — ready now: merged into the test website on 1 Dec)
**What it is:** when a family posts a blood request and an open request with the **same blood group at the same
hospital** was posted in the last 24 hours, the app asks first: _"This may already be posted"_. Volunteers can also
**merge** two requests for the same patient, so donors gather on one request instead of two.
Every P7 feature is **switched off** until member 3 checks it, so you first switch it on — on the **test** server only.
You need: a computer (Chrome) and your iQOO phone (or a second Chrome profile). Both signed in with Google on the
**test website** `staging.udvasito.com` (or the test app).

**A. Switch the feature on (test server only, 2 minutes)**
1. Open **https://dashboard.convex.dev** → project **udvasito-staging** → deployment menu at the top → **Production**
   (`outstanding-grasshopper-711`, the **test** database).
2. **Functions** (left) → **admin/ops** → **setFeature** → **Run function** (top right). Replace the box with:
   ```
   {"feature": "duplicateWarning", "enabled": true, "reason": "QA on the test website"}
   ```
   → **Run**. ✔ The answer is the list of all switches with `"duplicateWarning": true` (all the others stay `false`).

**B. The warning before posting (computer)**
1. On **staging.udvasito.com**, signed in → **Need blood** → fill a request: group **B+**, a hospital (for example
   _Chattogram Medical College Hospital_), 1 bag → **Post request**. ✔ It is posted as usual.
2. Go back to Home → **Need blood** again → the **same group (B+)** and the **same hospital** → **Post request**.
   ✔ Before anything is sent, a box opens: **"This may already be posted"** — _"A B+ request at Chattogram Medical
   College Hospital was posted 1 min ago. Is it the same patient?"_ (or "just now")
3. Tap **"Yes, open that request"** ✔ the first request opens; nothing new was posted.
4. Repeat step 2 and tap **"No, post mine"** ✔ your second request is posted (the box does not come back for that
   request). You now have **two** B+ requests at the same hospital — good, step C needs them.
5. Try a **different group** (e.g. O+) at the same hospital ✔ no box: only the same group counts.
6. Switch to **বাংলা** and repeat step 2 ✔ the box is in Bangla.

**C. The same warning for a second person, and the public page `/r/…`** (a second Google account — a helper's, or a
second Chrome profile; it must be on Google's test-user list, see 👉 8 A2)
1. Sign in with the second account → **Need blood** → the same **B+** at the same hospital → **Post request**.
   ✔ The box opens → tap **"Yes, open that request"**. Because it is someone else's request, the **public page** opens
   (the address ends in `/r/` and a short code): group, bags, the hospital, "needed by" — **no names, no phone numbers**.
2. Copy that address into an **Incognito window** (signed out) ✔ the same page.
3. Change the last letters of the address → **Enter** ✔ "Page not found".

**D. Merging two requests (the team account = super-admin, which can do what volunteers do)**
1. On the iQOO (team Gmail) → **Volunteer** tab → **Open requests** → tap one of the two B+ requests.
2. ✔ A section **"Possibly the same patient"** shows the other B+ request: _"Posted 3 min ago"_, the family's first
   name and how many bags are arranged.
   (Without a hospital, two requests count as "possibly the same" only in the **same thana**.)
3. Tap **"Move its donors here and close it"** → ✔ a box **"Merge these requests?"** → **Merge**.
   ✔ A short message **"Requests merged."** and the section disappears.
4. On the computer: **Requests** tab → open the request that was **closed**.
   ✔ A note: **"Joined with another request for the same patient. Donors who said yes now help there."** with a button
   **"Open that request"** that opens the one that stayed open. If a donor had said **yes** to the closed request,
   ✔ that donor is still listed there, with the number you were shown, until the usual time runs out.
5. ✔ The account that posted the requests gets a notification: **"Another request for your patient was joined to
   yours"** (if both requests were posted by the same account, only this one).
6. On the iQOO: **Admin** tab → **Audit log** ✔ a row **"Requests merged"** with who did it and when.

**E. Switch it off again (until member 3's full check)** — same as A2, with `"enabled": false` and the reason
`"QA finished"`. Then tell Claude in the chat: **"duplicate check done"** — or what looked wrong (a photo helps; never
a photo that shows someone's phone number).

### 👉 20. Check P7 feature 2 — sharing a request and "I can help" from a link (about 30 minutes — ready now: merged into the test website on 1 Dec)
**What it is:** a family can **share** their request (WhatsApp, Facebook, Messenger…) as a picture plus a short text
with a link. Anyone who opens the link sees the request (no names, no phone numbers) and can tap **"I can help"** — even
someone the app never alerted. They can also **report** a link that looks fake.
Like every P7 feature it is **switched off** until member 3 checks it, so you switch it on — on the **test** server only.
You need: a computer (Chrome), your iQOO phone, and a second Google account (a helper's, or a second Chrome profile —
it must be on Google's test-user list, see 👉 8 A2).

**A. Two switches (5 minutes, once)**
1. **Cloudinary safety switch** (stops strangers from using our free picture credits):
   open **https://console.cloudinary.com** → sign in with **Google** (team Gmail) → the **gear ⚙ Settings** (bottom
   left) → **Security** → find **"Strict transformations"** → switch it **on** (Enabled) → **Save** at the bottom.
   (If a name is slightly different, look for "Strict transformations" on the Security page. Change nothing else.)
2. **The feature switch** — open **https://dashboard.convex.dev** → project **udvasito-staging** → deployment menu at
   the top → **Production** (`outstanding-grasshopper-711`, the **test** database) → **Functions** → **admin/ops** →
   **setFeature** → **Run function**. Replace the box with:
   ```
   {"feature": "sharedLinks", "enabled": true, "reason": "QA on the test website"}
   ```
   → **Run**. ✔ The answer lists all switches with `"sharedLinks": true`.

**B. Share your request (computer, signed in on staging.udvasito.com)**
1. **Need blood** → post a request (any group, a hospital, 1 bag) → it opens (**Your request**).
   ✔ Under "All bags arranged — close request" there is a new button **"Share request"**.
2. Tap it → **"Share your request"** opens.
   ✔ The text and the link are there at once; after a few seconds a **picture** appears: a red band with the logo,
   the blood group, the bags, the hospital, "Needed by …" and a short link — **no name, no phone number**.
   (If instead you see "The picture couldn't be made…", tell Claude — the text and link must still work.)
3. ✔ The box **"Text to share"** reads like _"URGENT: 1 bag B+ Whole blood needed at …, … by …. If you can donate, tap:
   https://staging.udvasito.com/r/…"_. You can type in it.
4. Switch **"Add my number to the shared text"** on ✔ a line _"Contact: 01…"_ appears under it (your own number). Off
   again ✔ it goes away.
5. **Copy link** ✔ "Copied". **Copy text** ✔ "Copied" — paste into Notepad to see it. **Share** ✔ the Windows share box
   opens (or "Copied" on a browser without one).
6. Switch to **বাংলা** ✔ the text and the picture are in Bangla.

**C. The link, as other people see it**
1. Paste the copied link into **WhatsApp or Messenger** (a chat with yourself) ✔ after a moment a **preview** shows the
   picture and a title like _"B+ Whole blood needed · Chattogram Medical College Hospital"_. (WhatsApp remembers previews, so
   if you pasted the link before switching the feature on — or before the picture appeared in B2 — try a new request.)
   **Without Chrome or a phone:** in PowerShell, `curl.exe -s https://staging.udvasito.com/r/<the code after /r/> |
   findstr "og:"` ✔ prints lines with `og:title`, `og:description` and `og:image`.
2. Open the link in an **Incognito window** (signed out) ✔ the request page with **"I can help"** and **"Report a
   problem"**. Tap **"I can help"** ✔ the welcome / sign-in pages come first (that is right).

**D. "I can help" from a link (second account)**
1. Sign in with the second account → open the link → **"I can help"**.
   - If that account is **not a donor yet**: ✔ "Become a donor" opens with the request's **blood group already
     chosen** → finish the steps → ✔ you come back to the "I can help" page by yourself.
2. ✔ The request card and the button **"I can help"** → tap it → the same box as an alert: tick the self-check, choose
   how to call → **Confirm** ✔ the request opens (as under **Requests for you**), as if you had been alerted.
3. On the computer (the family's account) → **Your request** ✔ the helper is listed under **"Help is on the way"**.
4. Open the link again with the second account → **"I can help"** ✔ it goes straight to the same request (no second
   answer). Open the link with the **family's own** account ✔ the link page shows a **"Your request"** button instead
   of "I can help" and "Report a problem" (nobody helps or reports their own request).
5. A request posted with blood group **"Not sure"** ✔ its link page has **no "I can help"** (no donor can match until
   the family knows the group) — "Report a problem" is still there.

**E. "Report a problem" from a link (second account)**
1. On the link page → **"Report a problem"** → pick **"Fake request"** → **Send** ✔ "Thank you. Our team will review this quickly."
   and you are back on the link page.
2. On the iQOO (team account) → **Admin** → **Moderation** ✔ the report is there.

**F. "No matching donor" (computer)** — post a request for a group nobody has on the test server (for example
**AB−**) ✔ the box **"No matching donor is available yet"** now has a step **"Share your request on Facebook and
WhatsApp"** with a **Share request** button.

**G. All bags arranged, then close it** → when the helper's bag is confirmed and all bags are arranged ✔ the **Share
request** button disappears (nothing left to ask for), and a new link preview says **"All bags arranged"** without a
picture. Then tap **"No longer needed"** (or close the request) ✔ the link page says the request is closed (no "I can
help").

**H. On the phone (after Claude sends the app update — Claude will say when)** — repeat B2–B5 in the app ✔ **Share**
opens Android's share list (WhatsApp, Messenger…).

**I. Switch it off again** — same as A2, with `"enabled": false` and the reason `"QA finished"`. (Leave the Cloudinary
switch on.) Then tell Claude in the chat: **"sharing check done"** — or what looked wrong (a photo helps; never a photo
that shows someone's phone number).

### 👉 21. Check P7 feature 3 — campus drives with a QR code (about 25 minutes — ready now: merged into the test website on 1 Dec)
**What it is:** at a university stall, a volunteer shows a **QR code**. Students scan it with their phone camera, sign
up as donors, and every sign-up is **counted for that drive**. Admins start a drive (name, institution, a short code
like `CU-SCI-DEC`), print or show its QR code, and end it afterwards. Volunteers see the open drives.
Like every P7 feature it is **switched off** until member 3 checks it — switch it on on the **test** server only.
You need: the computer (Chrome, signed in with the **team** account, which is an admin), your iQOO phone, and **one
Google account that has never signed up on the test website** (a helper's — it must be on Google's test-user list, see
👉 8 A2). Only brand-new sign-ups are counted, so an account that already finished sign-up will not change the number.

**A. The feature switch (2 minutes)** — **https://dashboard.convex.dev** → project **udvasito-staging** → deployment
menu at the top → **Production** (`outstanding-grasshopper-711`, the **test** database) → **Functions** →
**admin/ops** → **setFeature** → **Run function**. Replace the box with:
```
{"feature": "campaignStats", "enabled": true, "reason": "QA on the test website"}
```
→ **Run**. ✔ The answer lists all switches with `"campaignStats": true`.

**B. Start a drive (computer, staging.udvasito.com, team account)**
1. **Admin** tab → scroll to the **Admin tools** card ✔ a new row **"Campus drives"** (with a small QR icon) → tap it.
2. ✔ The page **"Campus drives"**: a short explanation, a **New drive** button, and _"No campus drive is open right
   now."_ + _"Start a drive to get its QR code."_
3. **New drive** → a panel opens. Type the name **Test drive December**, institution **Chittagong University**, and in
   **"Code in the link"** type `test-dec` ✔ it turns into capitals **TEST-DEC** while you type.
4. Try a wrong code first: clear it and type `ab` → **Start drive** ✔ a red message under the code (too short). Type
   `TEST-DEC` again → **Start drive** ✔ "Drive saved" and the drive's page opens.

**C. The drive's page (computer)**
1. ✔ The name, "Chittagong University", a green **Open** label, a large **QR code** (black on white), _"Scan with a
   phone camera to sign up as a blood donor."_, the link **https://staging.udvasito.com/?c=TEST-DEC**, and
   **"0 signed up"**.
2. **Copy link** ✔ "Copied" (paste in Notepad to see it). **Share link** ✔ the Windows share box (or "Copied").
3. **Download QR code** ✔ a file **udvasito-test-dec.svg** is saved → open it (double-click; it opens in Chrome or
   Edge) ✔ the same QR code, big and sharp — this is the file to print on posters.
4. Go back → **New drive** again with code `test-dec` ✔ the code is **already taken** (red message). Close the panel.
5. Switch to **বাংলা** ✔ the drive pages are in Bangla ("ক্যাম্পাস ক্যাম্পেইন").

**D. Scan and sign up (the helper's phone + the computer side by side)**
1. Keep the drive's page open on the computer. On the helper's phone, open the **camera** (or Google Lens) and point it
   at the QR code on the screen ✔ a link **staging.udvasito.com/?c=TEST-DEC** appears → tap it.
2. On the phone: sign in with the **new** Google account → finish the sign-up (18+ date of birth, consent, profile).
3. On the computer ✔ **"1 signed up"** appears by itself, without reloading (it can take a few seconds).
4. Sign out on the phone and sign in again ✔ still **1** (one person counts once).

**E. Edit, end and reopen (computer)**
1. **Edit drive** → change the name to **Test drive Dec 2026** → **Save** ✔ "Drive saved", the new name shows. (The code
   cannot be changed — the panel does not show it.)
2. **End drive** → a box asks _"End this drive? …"_ → **End drive** ✔ "Drive saved", a grey **Ended** label, the
   message _"This drive has ended…"_, and **no QR code** (and no share or download buttons).
3. **Reopen drive** ✔ the QR code and the buttons come back.
4. **Admin** tab → **Audit log** ✔ rows **"Campus drive saved"**, each with **"Drive TEST-DEC · started"**,
   **"· renamed"**, **"· ended"** and **"· reopened"** in the "About" column.

**F. As a volunteer (optional, if a volunteer account is handy)** → the **Volunteer** tab ✔ a row **"Campus drives"**
under "Verify someone in person" → only the **open** drives, without "New drive", "Edit drive" or "End drive".

**G. Without Chrome or a phone (quick check that the website is up to date)** — in PowerShell:
`curl.exe -s -o NUL -w "%{http_code}" "https://staging.udvasito.com/volunteer/drives"` ✔ prints `200` (the page
itself needs sign-in, so the real check is B–E).

**H. End the test drive, then switch it off again** — first **End drive** on TEST-DEC (an open drive keeps counting
sign-ups even while the switch is off). Then the same as A, with `"enabled": false` and the reason `"QA finished"`
✔ the "Campus drives" rows disappear. Then tell Claude: **"drives check done"** — or what looked wrong (a photo helps).

### 👉 22. Check P7 feature 4 — live numbers on the home page (about 10 minutes — ready now: merged into the test website on 1 Dec)
**What it is:** the public home page of the website shows a **"Live impact"** block: how many donors are active, how
many requests were helped, how many donations were confirmed, and the donors for each blood group. The numbers never
include the Practice area and are refreshed every 5 minutes. Website only — the phone app has no visitor home page.
Like every P7 feature it is **switched off** until member 3 checks it — switch it on on the **test** server only.
You need: the computer and Chrome. No sign-in is needed.
_On the test website the numbers include made-up test donors — that is expected. The real website will count only real
people._

**A. The feature switch (2 minutes)** — the same as 👉 21 A (**dashboard.convex.dev** → **udvasito-staging** →
**Production** → **Functions** → **admin/ops** → **setFeature** → **Run function**), with:
```
{"feature": "impactNumbers", "enabled": true, "reason": "QA on the test website"}
```
→ **Run**. ✔ The answer lists all switches with `"impactNumbers": true`.

**B. The numbers themselves, without Chrome (1 minute)** — in PowerShell:
`curl.exe -s "https://outstanding-grasshopper-711.eu-west-1.convex.site/public/stats"`
✔ one line like `{"donorsByGroup":{"A+":…,"O-":…},"donorsLive":…,"requestsHelped":…,"donationsConfirmed":…,"updatedAt":…}`.
Write down **donorsLive**, **requestsHelped** and **donationsConfirmed**. (It prints `{"error":"ERR_NOT_FOUND"}` only
in the first 5 minutes of a brand-new server — then wait 5 minutes and try again.)

**C. The home page (computer)**
1. Open a **private window** (**Ctrl + Shift + N**) → **https://staging.udvasito.com**.
2. ✔ The top of the page (the big sentence and the **Need blood** / **Become a donor** buttons) shows at once, as before.
3. Scroll down to **"How it works"**. A moment later, under it ✔ a block **"Live impact"** with three large red
   numbers — **Active donors**, **Requests helped**, **Donations confirmed** — the same numbers as in B (if they differ
   by a little, the server updated in between: reload and compare again).
4. ✔ Under them **"Donors by blood group"**: eight boxes **A+, A−, B+, B−, AB+, AB−, O+, O−**, each with **"… donors"**.
5. ✔ At the bottom of the block, in small grey text: **"Updated every 5 minutes · last update 7:35 am"** (a time from
   the last 5 minutes, Bangladesh time). A group with exactly one donor says **"1 donor"**, not "1 donors".
6. Switch to **বাংলা** (top right) ✔ **"সরাসরি প্রভাব"**, the numbers in Bangla digits (১২৩), **"… জন রক্তদাতা"**.

**D. Phone size (computer, 1 minute)** — press **F12**, then **Ctrl + Shift + M** (phone view), choose a phone such as
**Pixel 7** at the top ✔ the three numbers are one under another, the blood-group boxes four in a row, nothing is cut
off. Press **F12** again to close.

**E. Switch it off again** — the same as A, with `"enabled": false` and the reason `"QA finished"` → reload the page ✔
the **"Live impact"** block is gone and everything else looks the same. Then tell Claude: **"impact check done"** — or
what looked wrong (a photo helps).

### 👉 23. Check P7 feature 7 — a volunteer posts for a family (about 25 minutes — ready now: merged into the test website on 1 Dec)
**What it is:** many families ask for blood in a public Facebook or WhatsApp post and never open the app. A volunteer
can now copy that post into **"Post for a family"**: the form fills itself, the volunteer checks it and posts it, and
donors are alerted as usual. Donors who agree to help call the **family's** number from the post. Every view of the
request says **"Posted by a volunteer from a public post"**. When the family later verifies that number in the app,
their Home page offers **"This is my request"**, and the request becomes theirs.
Like every P7 feature it is **switched off** until member 3 checks it — switch it on on the **test** server only.
You need: the computer (Chrome, **team** account — an admin, so it has the **Volunteer** tab) and the **POCO** (a
helper's account whose phone number is **already checked** — 👉 8 B3; if not, do 8 B3 first). Ask the helper before
you use their number; it stays on the test server.

**A. The feature switch (2 minutes)** — the same as 👉 21 A (**dashboard.convex.dev** → **udvasito-staging** →
**Production** → **Functions** → **admin/ops** → **setFeature** → **Run function**), with:
```
{"feature": "volunteerPost", "enabled": true, "reason": "QA on the test website"}
```
→ **Run**. ✔ The answer lists all switches with `"volunteerPost": true`.

**B. Post for a family (computer, staging.udvasito.com, team account)**
1. **Volunteer** tab ✔ a new row **"Post for a family"** (a clipboard icon), between "Verify someone in person" and
   "Campus drives" → tap it.
2. ✔ The page **"Post for a family"**: one sentence about pasting a family's public post, one large box **"The family's
   public post"** with _"Only use posts the family made public."_ under it, and **no microphone** button.
3. Scroll down and tap **"Post request"** straight away ✔ a red message: _Paste the family's post and tap "Fill the
   form for me" first._ Nothing is posted.
4. Click in the box and type (or paste) a made-up post with the **POCO helper's number** in it, for example:
   `Urgent! O+ blood needed, 1 bag, Chattogram Medical College Hospital, Panchlaish, today evening. Call 01…`
   (the helper's 11 digits at the end) → **"Fill the form for me"**.
5. ✔ The form below fills in: **O+**, **1** bag, the place, the time. ✔ The **Contact number** box has the helper's
   number, and under it: _"The family's number from the post. Donors who agree to help will call it. …"_. If something
   was not filled in, fill it by hand — that is normal for a short post.
6. **"Post request"** (if _"This may already be posted"_ appears, tap **"No, post mine"**) ✔ the request page opens and,
   under the blood group, a small grey line with an ⓘ icon: **"Posted by a volunteer from a public post"**.
7. **Volunteer** tab → the board ✔ the O+ request has the same grey line.
8. Switch to **বাংলা** ✔ the page title is **"পরিবারের পক্ষে পোস্ট করুন"** and the line is
   **"স্বেচ্ছাসেবক কর্তৃক একটি প্রকাশ্য পোস্ট থেকে প্রকাশিত"**. Switch back to English.

**C. The family takes it over (the POCO, the helper's account)**
1. Open the test app (or **staging.udvasito.com** in the phone's Chrome) → **Home** ✔ a card **"A volunteer posted a
   request with your number"**, with _"If it is your family's request, make it yours …"_, a line with **O+** and the
   hospital's name, and a button **"This is my request"**.
2. Tap **"This is my request"** ✔ the message **"The request is yours now."** and the request's page opens — now as
   the helper's own request, still with the grey line "Posted by a volunteer from a public post".
3. Go back to **Home** ✔ the card is gone (a request is taken over once).
4. **Requests** tab ✔ the O+ request is in the helper's own list.

**D. Who must NOT see the card (1 minute)** — on the computer (team account) → **Home** ✔ no "A volunteer posted …"
card (the post has the helper's number, not the team's). A phone whose number is not checked never sees it either.

**E. The share link (computer, 2 minutes)** — this needs the **sharedLinks** switch from 👉 20 A2 (switch it on the
same way if it is off). On the POCO, on the request page → **Share** → copy the link → send it to
yourself (WhatsApp or email) → open it on the computer in a **private window** (**Ctrl + Shift + N**) ✔ the public
request page also shows **"Posted by a volunteer from a public post"**, and **no phone number**.

**F. The record (computer)** — **Admin** tab → **Audit log** ✔ a row **"Family took over a volunteer's post"**.

**G. Optional, with a donor phone (the Redmi, an O+ donor from 👉 8)** — the Redmi gets the alert → open it ✔ the grey
line on the alert. Tap **"I can help"** before step C ✔ the contact card says **"The family (from the post)"** and the
number is the helper's; after step C the card shows the helper's first name instead.

**H. Without Chrome or a phone (quick check that the website is up to date)** — in PowerShell:
`curl.exe -s -o NUL -w "%{http_code}" "https://staging.udvasito.com/volunteer/post"` ✔ prints `200` (the page itself
needs sign-in, so the real check is B–F).

**I. Tidy up and switch it off** — on the POCO, close the test request (**"No longer needed"** → **Confirm**). Then the
same as A, with `"enabled": false` and the reason `"QA finished"` ✔ the **"Post for a family"** row disappears from
the Volunteer tab (and `sharedLinks` off too, if you switched it on for E). Then tell Claude: **"family post check done"** — or what looked wrong (a photo helps; cover any
phone number).

### 👉 24. Check P7 feature 8 — hospital slip photos and "Slip checks" (about 25 minutes — ready now: merged into the test website on 1 Dec)
**What it is:** a family can add a photo of the hospital's blood request slip to their request. A volunteer looks at
the photo inside the app (never as a link anyone could open) and taps **"Looks genuine — verify"** — the request then
shows a **"Hospital slip verified"** badge, and donors trust it more. If the photo is not clear, the volunteer taps
**"Can't verify"** and writes why; the family sees the reason and can send a new photo. The photo is deleted a few
days after the request closes.
Like every P7 feature it is **switched off** until member 3 checks it — switch it on on the **test** server only.
You need: the computer (Chrome, **team** account — an admin, so it has the **Volunteer** tab) and the **POCO** (a
helper's account, as in 👉 23). **Never use a real patient's slip.** Write on a sheet of paper:
`TEST SLIP — UDVASITO — O+ 1 bag` and use a photo of that.

**A. The feature switch (2 minutes)** — the same as 👉 21 A (**dashboard.convex.dev** → **udvasito-staging** →
**Production** → **Functions** → **admin/ops** → **setFeature** → **Run function**), with:
```
{"feature": "slips", "enabled": true, "reason": "QA on the test website"}
```
→ **Run**. ✔ The answer lists all switches with `"slips": true`.

**B. The family adds the photo (the POCO's Chrome, staging.udvasito.com, the helper's account)** — the installed test
app gets this screen with the next app update (Claude will say when; then also do G).
1. Post a test request (any blood group, 1 bag) from the **Requests** tab, or use an open one of the helper's.
2. On the request's page, under **"No donors yet"** (if it shows) ✔ a box **"Attach hospital slip (gets a "verified"
   badge)"** with _"Only volunteers see the photo. It is deleted after the request closes."_ and one button
   **"Choose a photo"** (on the website; the app also has **"Take a photo"**).
3. **"Choose a photo"** ✔ Chrome offers **Camera** or **Files** → **Camera** → photograph the TEST SLIP paper → ✔.
4. ✔ After a few seconds the box says **"Slip sent — a volunteer will check it."** and the buttons are gone.
   (No internet? ✔ _"The slip was not sent. Please try again."_ — try it with the phone in flight mode if you like.)

**C. The volunteer checks it (computer, staging.udvasito.com, team account)**
1. **Volunteer** tab ✔ on the board, the request has a small chip **"Slip to check"**, and below the board a row
   **"Slip checks"** with the number **1** on it → tap it.
2. ✔ The list shows the request: blood group, component, bags, the hospital, when it is needed and **when the photo
   came** — no name and no phone number. Tap it ✔ it opens below: a grey box first, then the photo with the words
   **"UDVASITO — for verification only"** written across it, and a button **"Zoom in"**.
3. **"Zoom in"** ✔ the photo gets twice as big and you can scroll it sideways; the button now says **"Fit to
   screen"**. ✔ There is no download or share button, and the page address does not change — the photo is never a
   link.
4. Tap **"Can't verify"** ✔ a sheet asks for a reason, with _"The family sees this reason."_ Type
   `Test: the hospital stamp is not visible` → confirm ✔ the message **"Slip checked"** and the list is empty:
   **"No slips waiting."**
5. On the POCO ✔ the box now says **"A volunteer couldn't verify the slip: Test: the hospital stamp is not
   visible"**, with the two buttons again. Send the photo again (**"Choose a photo"** this time).
6. Computer → **Slip checks** ✔ the request is back → open it → **"Looks genuine — verify"** ✔ **"Slip checked"**.
7. On the POCO ✔ the slip box is gone and the request shows the badge **"Hospital slip verified"**.
8. Switch to **বাংলা** ✔ the row says **"স্লিপ যাচাই"** and the watermark **"উদ্ভাসিত — শুধু যাচাইয়ের জন্য"**.
   Switch back to English.

**D. Who must NOT see the photo (2 minutes, no phone needed)** — in PowerShell, ask the server for a slip without
signing in:
`curl.exe -s -o NUL -w "%{http_code}" "https://outstanding-grasshopper-711.eu-west-1.convex.site/slip/anything"`
✔ prints `401` (not signed in → no photo). A signed-in person who is not the family, a volunteer for that area or an
admin gets `404` — the server never even says whether a slip exists.

**E. The record (computer)** — **Admin** tab → **Audit log** ✔ rows **"Slip photo viewed"** (each time you opened
the photo) and **"Slip checked"** (twice).

**F. Without Chrome or a phone (quick check that the website is up to date)** — in PowerShell:
`curl.exe -s -o NUL -w "%{http_code}" "https://staging.udvasito.com/volunteer/slips"` ✔ prints `200` (the page itself
needs sign-in, so the real check is B–E).

**G. Later, in the test app (after the next app update, 3 minutes)** — on the POCO's test app, a new test request →
**"Take a photo"** → the first time Android asks for the camera: tap **"Don't allow"** ✔ the gallery opens instead
(nothing breaks) → pick any photo of the TEST SLIP paper ✔ **"Slip sent — a volunteer will check it."**

**H. Tidy up and switch it off** — on the POCO, close the test request (**"No longer needed"** → **Confirm**); its
photo is deleted automatically within 7 days. Then the same as A, with `"enabled": false` and the reason
`"QA finished"` ✔ the **"Slip checks"** row disappears from the Volunteer tab and the slip box from the request page.
Then tell Claude: **"slip check done"** — or what looked wrong (a photo helps; cover any phone number).

### 👉 25. Check P7 feature 9 — "Request again" (about 15 minutes — ready now: merged into the test website on 1 Dec)
**What it is:** a family whose patient needs blood again (thalassaemia, dialysis, a second operation) does not have to
type everything again. On a **closed** request of their own there is a button **"Request again"**: it opens
**"Request blood"** already filled with the same blood group, type, bags, hospital and patient details. The contact is
always their own number now, and **"When is it needed?"** is empty — they choose it again.
Like every P7 feature it is **switched off** until member 3 checks it — switch it on on the **test** server only.
You need: the computer (Chrome, **team** account) and the **POCO** (a helper's account, as in 👉 23).

**A. The feature switch (2 minutes)** — the same as 👉 21 A (**dashboard.convex.dev** → **udvasito-staging** →
**Production** → **Functions** → **admin/ops** → **setFeature** → **Run function**), with:
```
{"feature": "repeatRequest", "enabled": true, "reason": "QA on the test website"}
```
→ **Run**. ✔ The answer lists all switches with `"repeatRequest": true`.

**B. A request to copy (the POCO's Chrome, staging.udvasito.com, the helper's account)** — the installed test app gets
the button with the next app update (Claude will say when).
1. **Requests** tab → **"Request blood"** → blood group **O−**, **2** bags, pick a hospital, **"When is it needed?"**
   any time, open **"More details (optional)"** and type the patient name `Test Patient` → post it.
2. On the request's page ✔ there is **no** "Request again" button yet (the request is still open).
3. Close it: **"No longer needed"** → **Confirm** ✔ the page says the request is closed.

**C. Request again from the request's page**
1. ✔ At the bottom of the page there is a button **"Request again"** → tap it.
2. ✔ **"Request blood"** opens with **O−**, **2** bags, the same hospital, and **"More details (optional)"** already
   open with `Test Patient`. ✔ **"When is it needed?"** has nothing chosen. ✔ The contact number is the helper's own
   number.
3. Choose **"When is it needed?"** and post it ✔ a new request appears. Close it again (as in B3).

**D. Request again from the list** — **Requests** tab → **"Closed"** ✔ each of the helper's closed requests has a
**"Request again"** button. Tap one ✔ the same filled form as in C2. Go back without posting.

**E. "Fill the form for me" keeps the copy** — on the filled form from D, type into the paste box at the top
`Need A+ blood 3 bags at Chevron today` → **"Fill the form for me"** ✔ the blood group stays **O−**, the bags stay
**2** and the hospital stays the same; only **"When is it needed?"** gets filled. Go back without posting.

**F. Someone else gets an empty form (computer, staging.udvasito.com, team account)** — copy the address of the
helper's form from the POCO (it ends with `/request/new?repeat=` and a code) and open it on the computer ✔ **"Request
blood"** opens **empty** — the team account cannot copy someone else's request. Go back without posting.

**G. Bangla** — on the POCO switch to **বাংলা** ✔ the button says **"আবার অনুরোধ করুন"**. Switch back to English.

**H. Without Chrome or a phone (quick check that the website is up to date)** — in PowerShell:
`curl.exe -s -o NUL -w "%{http_code}" "https://staging.udvasito.com/request/new?repeat=test"` ✔ prints `200` (the
page itself needs sign-in, so the real check is B–G).

**I. Tidy up and switch it off** — the same as A, with `"enabled": false` and the reason `"QA finished"` ✔ the
**"Request again"** buttons disappear. Then tell Claude: **"request again check done"** — or what looked wrong (a
photo helps; cover any phone number).

### 👉 26. Check P7 feature 9 — "Donation history" (about 15 minutes — ready now: merged into the test website on 2 Dec)
**What it is:** a donor can see every donation they confirmed in the app — the day, the hospital, the blood group and
type — with the total, four milestone badges (1st, 5th, 10th and 25th donation: **"Earned"**, or how many are still to
go) and the date they can donate again. It is in the **Donate** tab → **"Donation history"**. A donation counts when the
donor answered **"Yes, donated"** on **"Did the donation happen?"**.
Like every P7 feature it is **switched off** until member 3 checks it — switch it on on the **test** server only.
You need: the computer (Chrome, **team** account) and the **POCO** (a helper's account that is a **donor** — it
finished **"Become a donor"**). ⚠ Do this check **after** the other checks that need the helper as a donor: answering
"Yes, donated" puts the helper's **test-server** account on rest (no alerts) for some months, exactly as after a real
donation. Nothing changes in real life or on the real website.

**A. The feature switch (2 minutes)** — the same as 👉 21 A (**dashboard.convex.dev** → **udvasito-staging** →
**Production** → **Functions** → **admin/ops** → **setFeature** → **Run function**), with:
```
{"feature": "donorHistory", "enabled": true, "reason": "QA on the test website"}
```
→ **Run**. ✔ The answer lists all switches with `"donorHistory": true`.

**B. Before any donation (the POCO's Chrome, staging.udvasito.com, the helper's account)** — the installed test app
gets this screen with the next app update (Claude will say when).
1. **Donate** tab ✔ a new row **"Donation history"** (with a clock-and-arrow icon) → tap it.
2. ✔ **"Milestones"** with four rows — **"First donation"**, **"5 donations"**, **"10 donations"**, **"25
   donations"** — each with a clock icon and **"1 more donation to go"** / **"5 more donations to go"** … in words.
3. ✔ The text **"Your confirmed donations will appear here."** and the line **"You can donate now"** (or **"You can
   donate again from …"**).

**C. A donation to confirm**
1. Computer (team account): **Requests** tab → **"Request blood"** → the helper's blood group, **1** bag, a hospital
   in the helper's thana, **"When is it needed?"** today → post it.
2. POCO: ✔ the alert arrives (a notification, or **"Requests for you"** in the **Donate** tab — wait up to a minute)
   → open it → **"I can help"** → tick **"I feel well today, weigh at least 50 kg…"** → **"Confirm"** ✔
   **"You're confirmed. Please contact the family now."**
3. POCO: look at the address bar — it ends with `/alerts/` and a long code. Change `alerts` to `confirm` (keep the
   code) and press Enter ✔ **"Did the donation happen?"** → tap **"Yes, donated"** ✔ **"Thank you — you've helped save
   a life."** _(Normally this question comes by itself a day later — the address trick only saves the wait.)_

**D. The history now (POCO)** — **Donate** tab → **"Donation history"**
1. ✔ **"1 confirmed donation"** at the top, with **"You can donate again from …"** (a date some months away).
2. ✔ **"First donation"** now has a green tick icon and the word **"Earned"**; **"5 donations"** says **"4 more
   donations to go"**.
3. ✔ One donation: **today's date**, the **hospital** from C1, a red chip with the **blood group** and a chip
   **"Whole blood"** (or the type you chose). ✔ No patient name and no phone number anywhere on the page.

**E. Bangla** — switch to **বাংলা** ✔ the title says **"রক্তদানের ইতিহাস"**, the badge says **"অর্জিত"**, and the
numbers are Bangla digits (১, ৫ …). Switch back to English.

**F. Without Chrome or a phone (quick check that the website is up to date)** — in PowerShell:
`curl.exe -s -o NUL -w "%{http_code}" "https://staging.udvasito.com/donor/history"` ✔ prints `200` (the page itself
needs sign-in, so the real check is B–E).

**G. Tidy up and switch it off** — computer: close the test request (**"No longer needed"** → **Confirm**). Then the
same as A, with `"enabled": false` and the reason `"QA finished"` ✔ the **"Donation history"** row disappears from
the Donate tab. Tell Claude: **"donation history check done"** — or what looked wrong (a photo helps; cover any phone
number).

### 👉 27. Check P7 feature 9 — "Helpful reminders" (5 minutes now; the full check in about 30 days)
**What it is:** a donor who chose **"Available"** gets two kinds of reminder: **"You can donate again from today"** on
the day their rest after a donation ends, and **"Still available to donate?"** when they have not touched their status
for **90 days** (setting S-28; then again every 90 days until they answer). The **Donate** tab asks the same question
with one button, **"Yes, still available"**. Reminders are sent by the daily 03:00 job and never arrive during the
quiet hours (night) or the donor's own quiet hours.
**Why the full check waits:** nobody on the test server has a 90-day-old answer yet (the shortest allowed is 30 days),
and nobody's rest after a donation ends before March. The automated tests check every rule (they run on GitHub after
each change and passed). What you can check today is that switching it on breaks nothing.

**A. Today — switch it on and run the job by hand (5 minutes, computer, Chrome, team account)**
1. The same as 👉 21 A (**dashboard.convex.dev** → **udvasito-staging** → **Production** → **Functions** →
   **admin/ops** → **setFeature** → **Run function**), with:
   ```
   {"feature": "reminders", "enabled": true, "reason": "QA on the test website"}
   ```
   → **Run**. ✔ The answer lists all switches with `"reminders": true`.
2. In the same **Functions** list open **reminders** → **daily** → **Run function** → leave `{}` → **Run**. ✔ The answer
   is `null` and no red error appears in **Logs** (left menu). Nobody is due yet, so no phone gets anything.
3. POCO (the helper's donor account, staging.udvasito.com or the test app) → **Donate** tab ✔ **no** "Still available
   to donate?" box yet (it is too early) and everything else looks as before.
4. Leave the switch **on** if you want to do part B later; otherwise switch it off (the same as step 1 with
   `"enabled": false` and the reason `"QA finished"`).

**B. In about 30 days — the real reminder (10 minutes)** ⚠ For this, the helper must **not** change their status
(Available / Paused / Not available) in between: every change restarts the clock.
1. Make the wait 30 days instead of 90: dashboard → **Functions** → **admin/ops** → **setSetting** → **Run function**:
   ```
   {"key": "availabilityNudgeDays", "value": 30, "reason": "QA of reminders"}
   ```
   (you can do this today; it only changes the test server).
2. 30 days after the helper became a donor or last chose a status (for the POCO helper: about **28–30 Dec**), the
   POCO's **Donate** tab ✔ shows a box **"Still available to donate?"** with the text **"If something has changed,
   choose “Paused” or “Not available” above."** and a button **"Yes, still available"**.
3. The same day, once the night quiet hours are over (the morning) ✔ the POCO gets the notification **"Still available to donate?"** — **"Tap to confirm in one second."** → tap it ✔ the
   **Donate** tab opens.
4. Tap **"Yes, still available"** ✔ the message **"Thanks for confirming."** and the box disappears.
5. Bangla: before step 4, switch to **বাংলা** ✔ the box says **"এখনো রক্ত দিতে প্রস্তুত?"** and the button
   **"হ্যাঁ, এখনো প্রস্তুত"**.
6. Tidy up: **setSetting** again with `"value": 90` and the reason `"QA finished"`; switch `reminders` off (A1 with
   `"enabled": false`).

Tell Claude: **"reminders check A done"** (and later **"reminders check B done"**) — or what looked wrong (a photo
helps; cover any phone number).

### 👉 28. Check P7 feature 9 — "Edit profile" (about 10 minutes — ready now: merged into the test website on 2 Dec)
**What it is:** **Settings** now has a **Profile** box with your name, date of birth, mobile number and whether the
number is verified. With the switch on, an **"Edit profile"** button lets you change the name and the number. A new
number has to be verified again; the date of birth can never be changed.
**Use a helper's test account, not your own:** changing the number makes it "not verified", and verifying again needs
the Telegram bot (👉 3) or a volunteer's in-person check.

**A. Switch it on (2 minutes, computer, team account)**
1. The same as 👉 21 A (**dashboard.convex.dev** → **udvasito-staging** → **Production** → **Functions** →
   **admin/ops** → **setFeature** → **Run function**), with:
   ```
   {"feature": "editProfile", "enabled": true, "reason": "QA on the test website"}
   ```
   → **Run**. ✔ The answer lists all switches with `"editProfile": true`.

**B. Look and change the name (5 minutes, the POCO helper's account — website or test app)**
1. Open **staging.udvasito.com** (or the test app) → **Settings** (the gear). ✔ A **Profile** box shows the
   **Full name**, the **Date of birth**, the **Mobile number** and a green **"Number verified"** (or a yellow
   **"Phone not yet verified"** with a **Verify** button).
2. Tap **"Edit profile"** ✔ two boxes appear: **Full name** and **Mobile number** (with +88 in front), and under the
   number the line **"Changing your number needs a new verification."**
3. Add a letter to the name → **Save** ✔ the message **"Profile saved."**, the box closes and the new name shows.
4. Edit again, clear the name → **Save** ✔ a red message under the name and nothing is saved. **Cancel** closes it.
5. Change the name back (step 3 again).
6. Bangla: switch to **বাংলা** at the top of Settings ✔ the box title **"প্রোফাইল"** and the button
   **"প্রোফাইল সম্পাদনা করুন"**.

**C. A new number (3 minutes — only with a helper who agrees to verify again)**
1. **Edit profile** → change the **Mobile number** to the helper's second SIM (or any number they own) → **Save**
   ✔ **"Profile saved."** and now **"Phone not yet verified"** with **Verify**.
2. If the helper is a donor: **Donate** tab ✔ a box says **"Verify your number to start receiving requests."**
3. Tap **Verify** and verify the number the usual way (Telegram or in person) ✔ back in Settings it shows
   **"Number verified"** again. Or change it back to the old number and verify that one.

**D. Switch it off again** — the same as A with `"enabled": false` and the reason `"QA finished"` ✔ the **"Edit
profile"** button is gone; the Profile box itself stays.

Tell Claude: **"edit profile check done"** — or what looked wrong (a photo helps; cover any phone number).

### 👉 35. Get release 6 on your phone (about 3 minutes, phone — ready now)
**What it is:** the test app on your phone gets all the P7 work by an update over the internet — no new APK to
install. You will see nothing new yet: every new feature stays switched off until it is checked (👉 21 – 34).
1. Open the **UDVASITO** test app, then close it completely (swipe it away from the recent-apps screen) and open it
   again. ✔ A bar **"New version available"** appears at the top. (No bar? Close and open it once more — the phone
   downloads the update on one start and offers it on the next.)
2. Press **"What's new"** ✔ one line: **"Behind the scenes: new features for donors, volunteers and the team are
   ready. Each one appears after the team has tested it."** (in Bangla if the app is in Bangla).
3. Press **"Update now"** ✔ the app restarts in a second or two and the bar is gone.

Tell Claude: **"release 6 is on the phone"** — or what you saw instead (a photo helps).

### 👉 34. Check P7 feature 10 — "Get the app" card (about 10 minutes, computer + phone — on the test website now)
**What it is:** at the bottom of **Home** on the **website** (not in the Android app), a small card **"Get the UDVASITO
app"** suggests the one install that fits the browser:
- **iPhone / iPad:** "On iPhone, alerts work only after you add UDVASITO to your Home Screen (Share → Add to Home
  Screen)."
- **Android phone (Chrome), once the APK link is set:** "Blood-request alerts reach you most reliably in the Android
  app." with **Download for Android** (opens the download page).
- **Computer (Chrome or Edge):** "Install UDVASITO to open it in one tap, like an app." with **Install the web app**.
- Anything else, or inside the installed app: no card. **Not now** hides it in that browser for good.

**A. Switch it on (2 minutes)** — the same as 👉 21 A, with:
```
{"feature": "installPrompts", "enabled": true, "reason": "QA on the test website"}
```

**B. Computer (3 minutes)** — open **staging.udvasito.com** in **Chrome**, sign in, stay on **Home** and scroll to the
bottom ✔ the card with **Install the web app**. Press it ✔ Chrome's own install box opens — press **Cancel** (or
**Install** if you want it; then open the installed window ✔ no card there). (No card at all? Chrome only offers this
when UDVASITO is not installed yet in that Chrome profile — that is correct.)

**C. Android phone (3 minutes)** — open **staging.udvasito.com** in **Chrome** on the phone (not the UDVASITO app),
sign in, **Home** → bottom ✔ if the APK link is set: the Android-app card with **Download for Android** → it opens the
download page; if the link is not set: the "Install UDVASITO …" card (or no card). The **UDVASITO app** itself ✔ never
shows this card.

**D. iPhone (if someone in the team has one, 2 minutes)** — Safari → staging.udvasito.com → sign in → **Home** →
bottom ✔ the "Add to Home Screen" card.

**E. "Not now" (1 minute)** — on any of them press **Not now** ✔ the card goes; reload the page ✔ it stays gone.

**F. Switch it off again** — step A with `"enabled": false` and the reason `"QA finished"`.

Tell Claude: **"install card check done"** — or what looked wrong (a photo helps).

### 👉 33. Check P7 feature 10 — "Weekly summary" (about 8 minutes, computer — on the test website now)
**What it is:** every Monday at 9 in the morning the admin dashboard gets a **Weekly summary** card: last week's
numbers next to the week before. If the AI is on, it also writes two or three short paragraphs in English and Bangla
(marked **"Written by AI from the numbers below — check them before you share it."**). Only the numbers go to the AI —
no names, phone numbers or places. **Use the team account on staging.udvasito.com.**

**A. Switch it on (2 minutes)** — the same as 👉 21 A (**dashboard.convex.dev** → **udvasito-staging** →
**Production** → **Functions** → **admin/ops** → **setFeature** → **Run function**), with:
```
{"feature": "weeklySummary", "enabled": true, "reason": "QA on the test website"}
```
→ **Run**. ✔ The answer lists all switches with `"weeklySummary": true`.

**B. Before Monday (1 minute)** — **Admin** tab ✔ at the top a card **"Weekly summary"** that says **"The first
weekly summary comes on Monday morning."**

**C. Make one now instead of waiting for Monday (3 minutes)**
1. In the Convex dashboard, still in **Functions**: switch on **"Show internal functions"** if you see that switch,
   then open **ai/weekly** → **run** → **Run function** with `{}` → **Run**. ✔ It finishes with `null` (it can take
   up to 10 seconds).
2. Back on the test website, **Admin** tab ✔ the card now shows last week's dates (Monday to Sunday) and a list of
   numbers, each with **"Week before: …"** under it. If the AI is on, a box above the numbers holds the short
   report, in the language the app is in — switch the language in **Settings** and it changes too.
3. **Admin** → **AI controls** ✔ the features list now has **"Weekly summary — puts the week's numbers into words"** with
   **1** call today (or 0 if the AI was off or out of its daily limit — then the card has numbers only, which is
   fine).

**D. Switch it off again** — step A with `"enabled": false` and the reason `"QA finished"` ✔ the card is gone.

Tell Claude: **"weekly summary check done"** — or what looked wrong (a photo helps).

### 👉 32. Check P7 feature 10 — "FAQ" (about 10 minutes, computer — on the test website now)
**What it is:** a place in the admin panel to write the questions and answers for the future "Can I donate?"
assistant, in English and Bangla. Anyone on the admin team can write; **only a super-admin approves** (after the
medical reviewer has read the answer), and the app records who approved and when. If an approved answer is changed,
it goes back to **Drafts** until it is approved again. **Use the team account (super-admin) on
staging.udvasito.com.**

**A. Switch it on (2 minutes)** — the same as 👉 21 A (**dashboard.convex.dev** → **udvasito-staging** →
**Production** → **Functions** → **admin/ops** → **setFeature** → **Run function**), with:
```
{"feature": "faqUi", "enabled": true, "reason": "QA on the test website"}
```
→ **Run**. ✔ The answer lists all switches with `"faqUi": true`.

**B. Write a draft (3 minutes)** — **Admin** tab → **Admin tools** ✔ a new row **"FAQ"** (speech-bubble icon) → tap
it ✔ a short intro, two tabs **Drafts** / **Approved**, and **Add question**.
1. **Add question** → fill only **Question in English**: **QA: How often can I donate?** and **Answer in English**:
   **QA test answer.** → tags **qa, interval** → **Save** ✔ **"FAQ saved."** and the card is in **Drafts** with
   **"No Bangla yet"** under the question and two tag labels.
2. Tap the card ✔ instead of an **Approve** button it says **"Both English and Bangla are required before
   approval."**
3. Fill **Question in Bangla**: **কিউএ: কত দিন পর পর রক্ত দেওয়া যায়?** and **Answer in Bangla**: **কিউএ পরীক্ষা।**
   → **Save**. Tap the card again ✔ now there is **Approve** with the note **"Approve only after the medical reviewer
   has read it."**

**C. Approve, change, delete (4 minutes)**
1. **Approve** ✔ **"Entry approved."**; the card moves to the **Approved** tab with **"Approved by <your name> on
   <today>"**.
2. On the **Approved** tab tap it ✔ a note **"Saving a change sends this entry back to Drafts…"** → change the
   English answer to **QA test answer 2.** → **Save** ✔ the card is back in **Drafts** (no "Approved by" line).
3. Tap it → **Delete draft** ✔ the box asks **"Delete this draft? This cannot be undone."** → **Delete draft** ✔
   **"Draft deleted."** and the card is gone.
4. **Admin** → **Audit log** ✔ five rows **"FAQ changed"** with your name.

**D. Switch it off again** — step A with `"enabled": false` and the reason `"QA finished"` ✔ the **FAQ** row is gone.

Tell Claude: **"FAQ check done"** — or what looked wrong (a photo helps). (Member 3 and the medical reviewer can start
writing the real ≥ 30 entries here once you switch it on for them — tell Claude first.)

### 👉 31. Check P7 feature 10 — "Hospitals & blood banks" (about 10 minutes, computer — on the test website now)
**What it is:** a new admin screen to keep the hospital list up to date without the developer: add a hospital, fix a
name or a number, or hide one that closed. Hidden hospitals stop showing up when families search. Nothing is ever
deleted, and every change is written in the **Audit log**. **Use the team account on staging.udvasito.com.** (This
is the test website — the hospital you add here never reaches the real one.)

**A. Switch it on (2 minutes)** — the same as 👉 21 A (**dashboard.convex.dev** → **udvasito-staging** →
**Production** → **Functions** → **admin/ops** → **setFeature** → **Run function**), with:
```
{"feature": "directoryUi", "enabled": true, "reason": "QA on the test website"}
```
→ **Run**. ✔ The answer lists all switches with `"directoryUi": true`.

**B. Look (2 minutes)** — **Admin** tab → **Admin tools** ✔ a new row **"Hospitals & blood banks"** (with a small
hospital icon) → tap it ✔ a **Search by name or short name** box, an **Add hospital** button, and the hospitals of
Chattogram sorted by English name — each card shows the English and Bangla names, a type label (**Hospital**,
**Blood bank** or **Clinic**), the thana and, if there is one, the blood-bank number. (If no hospitals were loaded on
the test website yet, it says **"No hospitals in this district yet."** — that is fine.)

**C. Add, find, change, hide (5 minutes)**
1. **Add hospital** ✔ a form opens. Fill in: English name **QA Test Hospital**, Bangla name **কিউএ পরীক্ষা হাসপাতাল**,
   short names **QATH; কিউএ**, thana **any**, blood-bank number **031-619400**, latitude **22.3592**, longitude
   **91.8317** → **Save** ✔ **"Hospital list saved."** and the card appears in the list.
2. Type **qath** in the search box ✔ only **QA Test Hospital** is left. Clear the box.
3. Wrong values are caught: tap the card → change the Bangla name to **QA** → **Save** ✔ red text **"Write this name
   in Bangla."**; put the Bangla name back, change the number to **12345** → **Save** ✔ **"Enter a mobile number or
   a landline number with its area code."**; put **031-619400** back, swap the two map numbers (latitude **91.8317**,
   longitude **22.3592**) → **Save** ✔ **"Enter the latitude and longitude of a place in Bangladesh (from a map
   app)."** Put them back.
4. In the same form switch **Shown to families** off → **Save** ✔ the card now has a label **"Not shown to
   families"**.
5. Open a new **Request blood** form (you don't have to send it) → in the hospital box type **QATH** ✔ **QA Test
   Hospital is not offered** (it is hidden). Leave the form.
6. **Admin** → **Audit log** ✔ two rows **"Hospital list changed"** with your name.

**D. Switch it off again** — step A with `"enabled": false` and the reason `"QA finished"` ✔ the **Hospitals & blood
banks** row is gone from **Admin tools**. (The QA hospital stays hidden on the test website; that is fine.)

Tell Claude: **"hospital list check done"** — or what looked wrong (a photo helps).

### 👉 30. Check P7 feature 10 — "Edit rule settings" (about 10 minutes, computer — on the test website now)
**What it is:** **Admin** → **Rule settings** used to be read-only. With the switch `settingsEdit` on, each setting an
admin may change gets a **Change** button: you type the new value, give a reason, and it is saved and written in the
**Audit log**. Medical (🩺) values only change for a super-admin (the team account is one). Some settings — the
consent version, app versions, phone numbers, pilot districts — stay with the developer's tool, and their rows say so.
**Use the team account (super-admin) on staging.udvasito.com.**

**A. Switch it on (2 minutes)** — the same as 👉 21 A (**dashboard.convex.dev** → **udvasito-staging** →
**Production** → **Functions** → **admin/ops** → **setFeature** → **Run function**), with:
```
{"feature": "settingsEdit", "enabled": true, "reason": "QA on the test website"}
```
→ **Run**. ✔ The answer lists all switches with `"settingsEdit": true`.

**B. Look (2 minutes)** — **Admin** tab → **Admin tools** → **Rule settings** ✔ the text at the top now ends with
"…Each change needs a reason and is kept in the audit log…"; most rows have a **Change** button; the row
**"Consent version"** says **"Changed only with the developer's audit-logged tool."**; **"Practice area"** says
**"Changed on the Practice area screen."**

**C. Change one and put it back (4 minutes)**
1. Row **"Alerts per donor per day"** → **Change** ✔ a box with the number **3**, "Allowed 1–10", a **Reason** box
   and **Save**.
2. Type **4**, reason **QA test**, → **Save** ✔ **"Setting saved."**, the row shows **4** and a **Changed** label.
3. **Change** again → **Reset to default** ✔ the number goes back to **3** → reason **QA test done** → **Save** ✔
   the **Changed** label is gone.
4. A wrong value: row **"Usage warning from"** → **Change** → type **95** → reason **QA test** → **Save** ✔ a red
   box: **"This value does not fit with: usageCriticalPct."** and nothing is saved. **Cancel** (or close the box).
5. **Admin** → **Audit log** ✔ two rows **"Setting changed"** with your name and the reasons.

**D. Switch it off again** — step A with `"enabled": false` and the reason `"QA finished"` ✔ the **Change** buttons
are gone and the top text says "Read-only here…". (This switch can only be turned off from the dashboard — on
purpose, so the screen cannot lock itself out.)

Tell Claude: **"rule settings check done"** — or what looked wrong (a photo helps).

### 👉 29. Check P7 feature 9 — "Alert & privacy settings" (about 10 minutes — on the test website now; in the test app after the next app update)
**What it is:** the **Donate** tab has a new row, **"Alert & privacy settings"**. Four choices are always there:
platelets, "I'll call families myself", **"Volunteers may call me directly in an emergency"** and **"Hide my donor
profile"**. With the switch `alertLimits` on, three more appear: **"Maximum alerts per day"**, **"Quiet hours"** and
**"Urgent requests may still reach me during quiet hours"**.
**Use the POCO helper's donor test account** (any account that has finished donor setup).

**A. The four choices that are always there (3 minutes, website)**
1. Open **staging.udvasito.com** → **Donate** tab → **"Alert & privacy settings"** ✔ the title **"Alert & privacy
   settings"**, four switches and the row **"Update my donor details"** at the bottom.
2. Tap **"Volunteers may call me directly in an emergency"** ✔ the switch moves at once and a short message
   **"Saved."** appears at the bottom. Tap it again to turn it back off ✔ **"Saved."** again.

**B. Hide the profile (2 minutes)**
1. Tap **"Hide my donor profile"** ✔ a box opens: **"You won't receive any requests until you show it again."** with
   the buttons **"Hide my donor profile"** and **"Cancel"**.
2. Tap **Cancel** ✔ the box closes and the switch stays off.
3. Tap the switch again → **"Hide my donor profile"** ✔ **"Saved."**, and the same sentence now shows under the switch.
4. Go back to the **Donate** tab ✔ a blue box near the top says the same sentence, with a button **"Alert & privacy
   settings"**. Tap it ✔ you are back on the settings page.
5. Tap **"Hide my donor profile"** once more to show the profile again ✔ **"Saved."**; on the Donate tab the blue box
   is gone.

**C. The alert limits (4 minutes, computer, team account)**
1. Switch it on — the same as 👉 21 A (**dashboard.convex.dev** → **udvasito-staging** → **Production** →
   **Functions** → **admin/ops** → **setFeature** → **Run function**), with:
   ```
   {"feature": "alertLimits", "enabled": true, "reason": "QA on the test website"}
   ```
   → **Run**. ✔ The answer lists all switches with `"alertLimits": true`.
2. Reload the settings page ✔ **"Maximum alerts per day"** with **−**, **"3 alerts"** and **+**; **"Quiet hours"**
   with **From** and **To** (12:00 AM and 07:00 AM, shown the way the browser shows times); the switch **"Urgent
   requests may still reach me during quiet hours"**.
3. Tap **+** ✔ **"4 alerts"** and **"Saved."** Tap **−** ✔ back to **"3 alerts"**.
4. Change **From** to **10:00 PM** ✔ **"Saved."** Change it back to **12:00 AM** ✔ **"Saved."**
5. Only if the helper's blood group is O−, A−, B− or AB−: ✔ a blue tip **"Rare group? Limits help you stay active for
   longer without burning out."**
6. Bangla: switch to **বাংলা** in Settings, come back ✔ the title **"অ্যালার্ট ও গোপনীয়তা সেটিংস"** and **"৩টি অ্যালার্ট"**.
7. Switch it off again — step 1 with `"enabled": false` and the reason `"QA finished"` ✔ on reload the limit rows
   are gone; the four switches stay.

"Only alert me for verified requests" appears only while **both** `alertLimits` and `slips` (slip checks) are on —
you can skip it today.

Tell Claude: **"alert settings check done"** — or what looked wrong (a photo helps; cover any phone number).

### ✅ 15. Test tool decision (30 Nov) — tests now run on GitHub
You ran the command, thank you. Windows still can't run that test tool on your PC, so GitHub runs every test after
each push instead (about 2 minutes). Nothing else is needed from you. Please keep Smart App Control on.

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

### ✅ 14. Gemini model set (29 Nov) — the AI works
Claude tested it: the AI now reads the "Tell us quickly" messages. (It also found and fixed one more problem in the
code: a time limit Google didn't accept. That fix is in pull request #16.)

### ✅ 12. Gemini AI key made (29 Nov) — on the test server and the developer server

### ⏳ 13. P4 phone tests (after pull request #16 is merged; Claude sends the exact steps)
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
