# for_me.md — your checklist

This file lists **only the things a human still has to do**. Claude Code (the AI) does everything else, and it
deletes each step here once it is done.

| Sign | Meaning |
|---|---|
| 👉 | **Do this now** (in the order shown) |
| ⏳ | Later — Claude will tell you when |

_Last updated: Sat 12 Dec 2026._

## 🗺 Your order (start at the top)

| Order | What | Where | Time |
|---|---|---|---|
| 1 | Load the hospital list into the test website | 👉 39 | 2 min |
| 2 | Send the message to the **law teacher** and to the **doctor** (the answers take days, so send them today) | [Jobs with people](https://claude.ai/artifact/PJT9GL12qaHMyQ63Tw2L6v) 1 and 2 | 20 min |
| 3 | New Gemini key, helpline number, test Telegram bot | 👉 37, 4, 3 | 15 min |
| 4 | Sign in again, volunteer approval, the **new test app** on the three phones | 👉 36, 38, 44 | 40 min |
| 5 | Five Chattogram hospitals Claude couldn't find on a map | 👉 40 | 15 min |
| 6 | Three-phone test with two helpers, then the volunteer test | 👉 8, 10 | 1 hour |
| 7 | The extra features, one at a time (the map: 👉 45) | 👉 19 – 28, 34, 41, 43, 45 | 10–40 min each |
| 8 | Website install, speed score, GitHub's own test | 👉 16, 17 | 30 min |
| 9 | Volunteers, the first campus drive, social pages | [Jobs with people](https://claude.ai/artifact/PJT9GL12qaHMyQ63Tw2L6v) 5 – 8 | spread over days |
| 10 | Usability test | [Jobs with people](https://claude.ai/artifact/PJT9GL12qaHMyQ63Tw2L6v) 9 and 10 | before judging |
| 11 | Rehearse for the judges, print the cards | 👉 42 | half a day |

**Jobs with people** is your private page with the messages ready to copy (law teacher, doctor, helpers, volunteers, blood
club, launch post). Only you can open it. Change the Status there as you go.

**Ready for you (private pages, only you can open them):** the [slides for the judges](https://claude.ai/artifact/Hk1a5RTss8yD4bxcnhmzng) and the
[campus poster and practice cards](https://claude.ai/artifact/KCjsxLhBn8en1gA8JAWRZq).

**Next for Claude:** the map, the new test app and the new look (own icons, smooth movement) are done; Claude waits for your answers from 👉 44 and 45.

> 🔒 **Golden rules**
> 1. **Never enter a credit/debit card** on any website for this project. If a site asks for a card, stop and tell Claude.
> 2. **Never paste a password, key or token into the chat.** Claude tells you where to paste it instead (a website's
>    "secrets" or "environment variables" page). The code is public on GitHub — anything pasted into code is public.
> 3. Use the team Gmail **udvasitobd@gmail.com** for every new account.

> 🔀 **Every P7 feature is switched OFF on the test server** (Claude switched them all off after its checks on
> 10 Dec). Each check below starts with switching its feature on ("A") and ends with switching it off again. How to
> switch a feature, once: **https://dashboard.convex.dev** → project **udvasito-staging** → deployment menu at the
> top → **Production** (`outstanding-grasshopper-711`, the **test** database) → **Functions** → **admin/ops** →
> **setFeature** → **Run function** → replace the box with the text the step gives → **Run**.

---

## 👉 Do now

### 👉 44. Put the new test app on your phones (about 10 minutes per phone — ready now)
**What it is:** the map and "keep sharing my trip with the screen off" need new parts inside the app, and an update over
the internet can't add those. So this time you install a new app file (APK) **over** the old test app. Your sign-in and
settings stay. The old test app gets **no more updates** after today, so do this on all three test phones (iQOO Z10
Turbo Pro, POCO M2, Redmi Note 12).
1. On the **phone**, open **Chrome** and go to the build page:
   **https://expo.dev/accounts/udvasitos-team/projects/udvasito/builds/9a3b5d35-33c3-4fb1-b8f8-850cdd23adfe**
   If Expo asks you to log in, tap **Continue with Google** and pick the team Gmail.
2. Tap **Install** (or the download button). Chrome downloads a file ending in **.apk**. If Chrome warns "this type of
   file can harm your device", tap **Download anyway**: it is our own app.
3. Open the downloaded file (tap the notification, or Chrome menu ⋮ → **Downloads**).
4. Android asks **"Do you want to install an update to this existing app?"** → **Install** (or **Update**). If it asks to
   allow Chrome to install unknown apps: **Settings** → switch on **Allow from this source** → back. If **Google Play
   Protect** says "unsafe app blocked": **More details** → **Install anyway**.
5. Open **UDVASITO** ✔ you are still signed in.
6. **The new look (release 7, already sent):** close the app completely (swipe it away from the recent-apps screen),
   open it, close it, open it again ✔ the bar **"New version available"** → **What's new** ✔ one
   line: **"A fresh look: the app's own icons, and smoother movement when you switch tabs and press buttons. …"** →
   **Update now** ✔ the tab bar has the new icons (a drop in each); tapping a tab makes its icon hop with a soft pink pill
   behind it; buttons press in a little.
7. Optional: phone **Settings** → **Accessibility** → **Remove animations** (the name differs a little per phone) on →
   open the app ✔ nothing hops, slides or presses in. Switch it off again.

Tell Claude: **"new app installed"** (and on which phones) — or what you saw instead (a photo helps; never one that
shows a phone number).

### 👉 45. Check the map and the trip (about 40 minutes — two phones with the new app from 👉 44, best with a helper)
**What it is:** a family sees, on a map, the areas where donors are ready (numbers only, never who), and later the donors
who said yes. A donor sees where the hospital is. A donor on the way can share their trip; it keeps going with the
screen off. You need: **phone 1** (the person asking for blood) and **phone 2** (a donor account: donor profile set up,
number verified, **available**, same blood group as the request). Both signed in on the **test** app.

**A. Switch the two features on (test server only, 3 minutes)** — as in 👉 19 A, run **setFeature** twice:
```
{"feature": "mapView", "enabled": true, "reason": "QA on the test website"}
```
```
{"feature": "liveTrip", "enabled": true, "reason": "QA on the test website"}
```
✔ Each answer lists all switches with that one `true`.

**B. The family's map (phone 1)**
1. **Request blood now** → phone 2's blood group → a hospital in Chattogram → **Post request**.
2. On the request page, under the search progress: **See the map** ✔ a map at the top with the hospital pin (a cross) and
   circles for the thanas with numbers ("Fewer than … donors" when there are only a few); the list slides up over the map.
3. Move the map with **one finger** ✔ it moves, the page doesn't. Tap **+**, **−** and **Show everything** ✔ each works.
4. Tap a row in the list ✔ the map flies there. Move the map away, tap the same row again ✔ it flies back.
5. Street names on the map are in **English** on Android (expected — Android maps can't join Bangla letters); our own
   marks and the list follow the app's language.

**C. The donor's map (phone 2)**
1. The blood-request alert arrives → open it → **See the map** ✔ **Where to go** with the hospital.
2. **Show where I am** → allow location **While using the app** ✔ a blue dot **You are here**.

**D. The trip (phone 2, then phone 1)**
1. Phone 2: **I can help** → **Share my trip** → ✔ a sheet **"Share your trip with the family?"** with five points → tick
   **"I agree to share my position during this trip."** → **Start sharing** ✔ a notification **"Sharing your trip"**.
2. Phone 2: go more than **500 metres** from where you started (walk, rickshaw or bike — nothing is sent closer than that,
   so the family never learns where the donor lives). On the way, **turn the screen off** for two minutes, and once
   **swipe the app away** from the recent-apps screen ✔ the notification stays.
3. Phone 1: open the map again ✔ a navy scooter mark on a dotted curve towards the hospital, and a row **"… is on the
   way"** with **"… km from the hospital"**; it moves to a new place every so often.
4. Phone 2: open UDVASITO → **Stop sharing** ✔ **"Sharing has ended. Your position is deleted."** Phone 1 ✔ the scooter
   is gone.

**E. Finish:** phone 1 → the request → **No longer needed**. Then switch both features off again (as A, with
`"enabled": false` and the reason `"QA finished"`).

Tell Claude: **"map checked"** and what you saw on each phone — especially D2 (did the trip keep going with the screen off
and after swiping the app away?) and any text cut off inside a map mark.

### 👉 39. Load the hospital list into the test website (2 minutes, computer)
**What it is:** the list is ready: 114 hospitals and blood banks, 44 of them in Chattogram, every map pin checked. The test
website still has the old, almost empty list. Claude isn't allowed to run commands with `--prod` in them. Here that word
means the **test** server (`udvasito-staging`), not the real one, which has never been opened.
1. In the Claude chat box type this and press **Enter** (the `!` runs it on your computer):
   ```
   ! npm run seed:places -- --prod
   ```
   ✔ The last line says places were added or updated (1 added: Akbar Shah).
2. Then this:
   ```
   ! npm run import:hospitals -- --prod
   ```
   ✔ "114 good, 0 rejected" and "114 added".
3. **https://staging.udvasito.com** → sign in → **Request blood now** → the hospital box → type `parkview` ✔ Parkview
   Hospital appears. Go back without posting.

### 👉 40. Five Chattogram hospitals Claude couldn't place (about 15 minutes)
Claude leaves a hospital out when no map confirms where it is: a wrong pin would send a donor to the wrong place.

| Hospital | What to find out |
|---|---|
| Boalkhali Upazila Health Complex | its pin (no map shows it) |
| Mount Hospital | does it exist, and its pin |
| Modern Blood Bank & Transfusion Centre | does it exist, and its pin |
| Chattogram Infectious Disease Hospital (next to BITID, Faujdarhat) | its pin |
| Divisional Police Hospital (Dampara) | is it in **Khulshi** or **Kotwali** thana? (the pin is known) |

**To get a pin:** Google Maps on the computer → find the building → **right-click** it → click the two numbers at the top
(they are copied) → paste them in the chat with the hospital's name. A hospital you don't know: ask someone who lives
nearby, or skip it. The other 38 places still waiting are outside Chattogram (`data/hospitals-to-check.csv`) and not urgent.
**Later, one call each:** the blood-bank phone number of the big hospitals. Only a number the hospital itself publishes,
never a person's own. Until then the app shows no number for them.

### 👉 36. Sign in again, then check one fix (2 minutes, computer)
Claude signed the team account out on 10 Dec to see the pages a visitor sees. Signing in on Google's own page is always
yours, so Claude stopped there.
1. **https://staging.udvasito.com** → **Sign in** → **Continue with Google** → the team Gmail ✔ Home opens.
2. Click the address bar, type `staging.udvasito.com/requests` → **Enter** ✔ **"My requests"** opens and the address
   still ends with **/requests**. (Before the fix of 10 Dec it showed Home with **/admin** in the address.)
3. Press **F5** (reload) ✔ still **"My requests"**. Do the same with `staging.udvasito.com/donor` ✔ the **Donate** tab.
Tell Claude **"tab links OK"** — or what you saw.

### 👉 37. Make a new Gemini AI key (about 5 minutes, computer) — the AI has been off since 4 Dec
**What Claude found:** every AI call on the test server fails. Claude added a log line on 10 Dec and ran one call:
Google answers **HTTP 403** ("permission denied") to our key. The key is refused itself: Google may have blocked it
(for example as "leaked"), it may have been deleted or restricted, or its project lost access. A new key fixes all of
these. Until then, everything still works without AI ("Fill the form for me" simply does nothing, and the weekly
summary has numbers only).
1. Open **https://aistudio.google.com/apikey** → sign in with the team Gmail (**udvasitobd@gmail.com**).
   Look at the key list: a warning next to the old key (for example "leaked" or "blocked") explains the 403.
2. **Create API key** → choose the existing **UDVASITO** project (or the one the old key is in) → **Create** → **Copy**.
   ⚠ Never paste it into the chat or into any file.
3. **https://dashboard.convex.dev** → project **udvasito-staging** → deployment menu at the top → **Production**
   (`outstanding-grasshopper-711`, the test database) → **Settings** (left) → **Environment Variables** → the row
   **GEMINI_API_KEY** → the pencil (edit) → paste the new key → **Save**.
4. Same project → deployment menu → your **Development** deployment → **Settings** → **Environment Variables** →
   **GEMINI_API_KEY** → paste the same key → **Save**.
5. Back in AI Studio, delete the **old** key (the three dots ⋮ next to it → **Delete**).
Tell Claude **"new Gemini key in"**. Claude then runs one AI call and checks that the log line is gone.

### 👉 38. Make the team account a volunteer (3 minutes — needed for 19 D, 21 F, 23 and 24 C)
The team account is an admin. The **Volunteer** tab still shows **"Become a volunteer"**, because the volunteer
tools appear only for an **approved** volunteer. An admin may approve their own application.
1. **https://staging.udvasito.com** (team account) → **Volunteer** tab → **"Become a volunteer"**: under **"Areas you
   can help with"** tick **Whole district** (or your areas) → one sentence under **"Why do you want to volunteer?"** →
   **Send application** ✔ "Application received. An admin will review it soon."
2. **Admin** tab → **Admin tools** → **People** → the tab **"Volunteer applications"** ✔ your own application →
   **Approve** ✔ "Done. It's in the audit log."
3. **Volunteer** tab ✔ now the volunteer board (open requests, "Verify someone in person", …).

### 👉 19. Check P7 feature 1 — "This may already be posted" and merging (about 20 minutes — ready now: merged into the test website on 1 Dec)
**What it is:** when a family posts a blood request and an open request with the **same blood group at the same
hospital** was posted in the last 24 hours, the app asks first: _"This may already be posted"_. Volunteers can also
**merge** two requests for the same patient, so donors gather on one request instead of two.
Every P7 feature is **switched off** until you have checked it, so you first switch it on — on the **test** server only.
You need: a computer (Chrome) and your iQOO phone (or a second Chrome profile). Both signed in with Google on the
**test website** `staging.udvasito.com` (or the test app).
_Claude checked on 10 Dec:_ the warning on the computer (B) and the public page signed out. Left for you: a second
account (C1) and merging (D).

**A. Switch the feature on (test server only, 2 minutes)**
1. Open **https://dashboard.convex.dev** → project **udvasito-staging** → deployment menu at the top → **Production**
   (`outstanding-grasshopper-711`, the **test** database).
2. **Functions** (left) → **admin/ops** → **setFeature** → **Run function** (top right). Replace the box with:
   ```
   {"feature": "duplicateWarning", "enabled": true, "reason": "QA on the test website"}
   ```
   → **Run**. ✔ The answer is the list of all switches with `"duplicateWarning": true` (all the others stay `false`).

**C. The same warning for a second person, and the public page `/r/…`** (a second Google account — a helper's, or a
second Chrome profile; it must be on Google's test-user list, see 👉 8 A2)
1. Sign in with the second account → **Need blood** → the same **B+** at the same hospital → **Post request**.
   ✔ The box opens → tap **"Yes, open that request"**. Because it is someone else's request, the **public page** opens
   (the address ends in `/r/` and a short code): group, bags, the hospital, "needed by" — **no names, no phone numbers**.
   (Claude checked steps 2 and 3 on 10 Dec: signed out, the page shows group, bags and hospital with no
   names or numbers, and a changed code shows "This page doesn't exist.")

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

**E. Switch it off again ** — same as A2, with `"enabled": false` and the reason
`"QA finished"`. Then tell Claude in the chat: **"duplicate check done"** — or what looked wrong (a photo helps; never
a photo that shows someone's phone number).

### 👉 20. Check P7 feature 2 — sharing a request and "I can help" from a link (about 30 minutes — ready now: merged into the test website on 1 Dec)
**What it is:** a family can **share** their request (WhatsApp, Facebook, Messenger…) as a picture plus a short text
with a link. Anyone who opens the link sees the request (no names, no phone numbers) and can tap **"I can help"** — even
someone the app never alerted. They can also **report** a link that looks fake.
Like every P7 feature it is **switched off** until you have checked it, so you switch it on — on the **test** server only.
You need: a computer (Chrome), your iQOO phone, and a second Google account (a helper's, or a second Chrome profile —
it must be on Google's test-user list, see 👉 8 A2).
_Claude checked on 10 Dec:_ the share screen (B1–B4, B6), the link-preview tags, "No matching donor" (F) and
"All bags arranged" / closed (G). Left for you: the Cloudinary switch (A1), the **Share** button (B5), the preview in
WhatsApp (C1), "I can help" on an open request (C2), a second account (D, E) and the phone (H).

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

**H. On the phone (after Claude sends the app update — Claude will say when)** — repeat B2–B5 in the app ✔ **Share**
opens Android's share list (WhatsApp, Messenger…).

**I. Switch it off again** — same as A2, with `"enabled": false` and the reason `"QA finished"`. (Leave the Cloudinary
switch on.) Then tell Claude in the chat: **"sharing check done"** — or what looked wrong (a photo helps; never a photo
that shows someone's phone number).

### 👉 21. Check P7 feature 3 — campus drives with a QR code (about 25 minutes — ready now: merged into the test website on 1 Dec)
**What it is:** at a university stall, a volunteer shows a **QR code**. Students scan it with their phone camera, sign
up as donors, and every sign-up is **counted for that drive**. Admins start a drive (name, institution, a short code
like `CU-SCI-DEC`), print or show its QR code, and end it afterwards. Volunteers see the open drives.
Like every P7 feature it is **switched off** until you have checked it — switch it on on the **test** server only.
You need: the computer (Chrome, signed in with the **team** account, which is an admin), your iQOO phone, and **one
Google account that has never signed up on the test website** (a helper's — it must be on Google's test-user list, see
👉 8 A2). Only brand-new sign-ups are counted, so an account that already finished sign-up will not change the number.
_Claude checked on 10 Dec:_ starting, editing, ending and reopening a drive (B, C, E) and the audit rows. The
test drive **TEST-DEC** is **ended** now: open it (**Admin** → **Admin tools** → **Campus drives** → **TEST-DEC**) and
tap **Reopen drive** before D. Left for you: the QR file (C3), scanning with a phone (D) and the volunteer view (F).

**A. The feature switch (2 minutes)** — **https://dashboard.convex.dev** → project **udvasito-staging** → deployment
menu at the top → **Production** (`outstanding-grasshopper-711`, the **test** database) → **Functions** →
**admin/ops** → **setFeature** → **Run function**. Replace the box with:
```
{"feature": "campaignStats", "enabled": true, "reason": "QA on the test website"}
```
→ **Run**. ✔ The answer lists all switches with `"campaignStats": true`.

**C3. The QR file (computer)**
**Download QR code** ✔ a file **udvasito-test-dec.svg** is saved → open it (double-click; it opens in Chrome or
   Edge) ✔ the same QR code, big and sharp — this is the file to print on posters.

**D. Scan and sign up (the helper's phone + the computer side by side)**
1. Keep the drive's page open on the computer. On the helper's phone, open the **camera** (or Google Lens) and point it
   at the QR code on the screen ✔ a link **staging.udvasito.com/?c=TEST-DEC** appears → tap it.
2. On the phone: sign in with the **new** Google account → finish the sign-up (18+ date of birth, consent, profile).
3. On the computer ✔ **"1 signed up"** appears by itself, without reloading (it can take a few seconds).
4. Sign out on the phone and sign in again ✔ still **1** (one person counts once).

**F. As a volunteer (optional, if a volunteer account is handy)** → the **Volunteer** tab ✔ a row **"Campus drives"**
under "Verify someone in person" → only the **open** drives, without "New drive", "Edit drive" or "End drive".

**H. End the test drive, then switch it off again** — first **End drive** on TEST-DEC (an open drive keeps counting
sign-ups even while the switch is off). Then the same as A, with `"enabled": false` and the reason `"QA finished"`
✔ the "Campus drives" rows disappear. Then tell Claude: **"drives check done"** — or what looked wrong (a photo helps).

### 👉 23. Check P7 feature 7 — a volunteer posts for a family (about 25 minutes — ready now: merged into the test website on 1 Dec)
**What it is:** many families ask for blood in a public Facebook or WhatsApp post and never open the app. A volunteer
can now copy that post into **"Post for a family"**: the form fills itself, the volunteer checks it and posts it, and
donors are alerted as usual. Donors who agree to help call the **family's** number from the post. Every view of the
request says **"Posted by a volunteer from a public post"**. When the family later verifies that number in the app,
their Home page offers **"This is my request"**, and the request becomes theirs.
Like every P7 feature it is **switched off** until you have checked it — switch it on on the **test** server only.
You need: the computer (Chrome, **team** account — an admin, so it has the **Volunteer** tab) and the **POCO** (a
helper's account whose phone number is **already checked** — 👉 8 B3; if not, do 8 B3 first). Ask the helper before
you use their number; it stays on the test server.
_Claude checked on 10 Dec:_ the page and its first message (B1–B3). Do 👉 38 first (the board needs an approved
volunteer), and 👉 37 (B4 "Fill the form for me" needs the AI).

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
Like every P7 feature it is **switched off** until you have checked it — switch it on on the **test** server only.
You need: the computer (Chrome, **team** account — an admin, so it has the **Volunteer** tab) and the **POCO** (a
helper's account, as in 👉 23). **Never use a real patient's slip.** Write on a sheet of paper:
`TEST SLIP — UDVASITO — O+ 1 bag` and use a photo of that.
_Claude could not check this one:_ the photo picker needs a real camera or file choice. All of it is yours. Do 👉 38
first (C needs the volunteer tools).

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
Like every P7 feature it is **switched off** until you have checked it — switch it on on the **test** server only.
You need: the computer (Chrome, **team** account) and the **POCO** (a helper's account, as in 👉 23).
_Claude checked on 10 Dec:_ B–D and G with the team account. Left for you: E (needs the AI, 👉 37) and F (needs the
helper's account).

**A. The feature switch (2 minutes)** — the same as 👉 21 A (**dashboard.convex.dev** → **udvasito-staging** →
**Production** → **Functions** → **admin/ops** → **setFeature** → **Run function**), with:
```
{"feature": "repeatRequest", "enabled": true, "reason": "QA on the test website"}
```
→ **Run**. ✔ The answer lists all switches with `"repeatRequest": true`.

**E. "Fill the form for me" keeps the copy (computer, team account)** — **Requests** tab → **"Closed"** → **"Request
again"** on any closed request ✔ a filled form. Type into the paste box at the top `Need A+ blood 3 bags at Chevron
today` → **"Fill the form for me"** ✔ the blood group, the bags and the hospital stay as they were; only **"When is it
needed?"** gets filled. Go back without posting.

**F. Someone else gets an empty form** — on the POCO (the helper's account) → **Requests** → **"Closed"** →
**"Request again"** on one of the helper's closed requests → copy the address (it ends with `/request/new?repeat=` and
a code) → send it to yourself → open it on the computer (team account) ✔ **"Request blood"** opens **empty** — the
team account cannot copy someone else's request. Go back without posting.

**I. Tidy up and switch it off** — the same as A, with `"enabled": false` and the reason `"QA finished"` ✔ the
**"Request again"** buttons disappear. Then tell Claude: **"request again check done"** — or what looked wrong (a
photo helps; cover any phone number).

### 👉 26. Check P7 feature 9 — "Donation history" (about 15 minutes — ready now: merged into the test website on 2 Dec)
**What it is:** a donor can see every donation they confirmed in the app — the day, the hospital, the blood group and
type — with the total, four milestone badges (1st, 5th, 10th and 25th donation: **"Earned"**, or how many are still to
go) and the date they can donate again. It is in the **Donate** tab → **"Donation history"**. A donation counts when the
donor answered **"Yes, donated"** on **"Did the donation happen?"**.
Like every P7 feature it is **switched off** until you have checked it — switch it on on the **test** server only.
You need: the computer (Chrome, **team** account) and the **POCO** (a helper's account that is a **donor** — it
finished **"Become a donor"**). ⚠ Do this check **after** the other checks that need the helper as a donor: answering
"Yes, donated" puts the helper's **test-server** account on rest (no alerts) for some months, exactly as after a real
donation. Nothing changes in real life or on the real website.
_Claude checked on 10 Dec:_ the page before any donation (B). Left for you: a donation by the helper (C–E).

**A. The feature switch (2 minutes)** — the same as 👉 21 A (**dashboard.convex.dev** → **udvasito-staging** →
**Production** → **Functions** → **admin/ops** → **setFeature** → **Run function**), with:
```
{"feature": "donorHistory", "enabled": true, "reason": "QA on the test website"}
```
→ **Run**. ✔ The answer lists all switches with `"donorHistory": true`.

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

**G. Tidy up and switch it off** — computer: close the test request (**"No longer needed"** → **Confirm**). Then the
same as A, with `"enabled": false` and the reason `"QA finished"` ✔ the **"Donation history"** row disappears from
the Donate tab. Tell Claude: **"donation history check done"** — or what looked wrong (a photo helps; cover any phone
number).

### ⏳ 27. Check P7 feature 9 — "Helpful reminders" (the full check, about 28–30 Dec)
**What it is:** a donor who chose **"Available"** gets two kinds of reminder: **"You can donate again from today"** on
the day their rest after a donation ends, and **"Still available to donate?"** when they have not touched their status
for **90 days** (setting S-28; then again every 90 days until they answer). The **Donate** tab asks the same question
with one button, **"Yes, still available"**. Reminders are sent by the daily 03:00 job and never arrive during the
quiet hours (night) or the donor's own quiet hours.
**Why the full check waits:** nobody on the test server has a 90-day-old answer yet (the shortest allowed is 30 days),
and nobody's rest after a donation ends before March. The automated tests check every rule (they run on GitHub after
each change and passed). What you can check today is that switching it on breaks nothing.
_Claude did part A on 10 Dec (the job runs without errors)._

**B. In about 30 days — the real reminder (10 minutes)** ⚠ For this, the helper must **not** change their status
(Available / Paused / Not available) in between: every change restarts the clock.
0. Any day before about 28 Dec: switch `reminders` on again — `{"feature": "reminders", "enabled": true, "reason": "QA
   on the test website"}` (Claude switched it off on 10 Dec; the 30 days count from the helper's status, not the switch).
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
_Claude checked on 10 Dec:_ looking and changing the name (B). Left for you: a new number (C).

**A. Switch it on (2 minutes, computer, team account)**
1. The same as 👉 21 A (**dashboard.convex.dev** → **udvasito-staging** → **Production** → **Functions** →
   **admin/ops** → **setFeature** → **Run function**), with:
   ```
   {"feature": "editProfile", "enabled": true, "reason": "QA on the test website"}
   ```
   → **Run**. ✔ The answer lists all switches with `"editProfile": true`.

**C. A new number (3 minutes — only with a helper who agrees to verify again)**
1. **Edit profile** → change the **Mobile number** to the helper's second SIM (or any number they own) → **Save**
   ✔ **"Profile saved."** and now **"Phone not yet verified"** with **Verify**.
2. If the helper is a donor: **Donate** tab ✔ a box says **"Verify your number to start receiving requests."**
3. Tap **Verify** and verify the number the usual way (Telegram or in person) ✔ back in Settings it shows
   **"Number verified"** again. Or change it back to the old number and verify that one.

**D. Switch it off again** — the same as A with `"enabled": false` and the reason `"QA finished"` ✔ the **"Edit
profile"** button is gone; the Profile box itself stays.

Tell Claude: **"edit profile check done"** — or what looked wrong (a photo helps; cover any phone number).

### 👉 34. Check P7 feature 10 — "Get the app" card (about 10 minutes, computer + phone — on the test website now)
**What it is:** at the bottom of **Home** on the **website** (not in the Android app), a small card **"Get the UDVASITO
app"** suggests the one install that fits the browser:
- **iPhone / iPad:** "On iPhone, alerts work only after you add UDVASITO to your Home Screen (Share → Add to Home
  Screen)."
- **Android phone (Chrome), once the APK link is set:** "Blood-request alerts reach you most reliably in the Android
  app." with **Download for Android** (opens the download page).
- **Computer (Chrome or Edge):** "Install UDVASITO to open it in one tap, like an app." with **Install the web app**.
- Anything else, or inside the installed app: no card. **Not now** hides it in that browser for good.
_Claude checked on 10 Dec:_ the card on the computer and "Not now" (B, E) — except pressing **Install**, which opens
Chrome's own install window. Left for you: B (press **Install**), C and D (phones).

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

**D. iPhone (if you can borrow one, 2 minutes)** — Safari → staging.udvasito.com → sign in → **Home** →
bottom ✔ the "Add to Home Screen" card.

**F. Switch it off again** — step A with `"enabled": false` and the reason `"QA finished"`.

Tell Claude: **"install card check done"** — or what looked wrong (a photo helps).

### 👉 41. Check P7 feature 5 — "Learn about donating" and "Dengue & platelets" pages (about 10 minutes, computer)
**What it is:** two pages that explain blood donation and dengue, in English and Bangla. They are **drafts until a doctor
has read them**: the real website hides them until then, even if the switch is on. The test website shows them.
Claude checked the pages themselves; left for you are the links that appear only after signing in.

**A. Switch it on (2 minutes)** — the same as 👉 21 A, with:
```
{"feature": "learnPages", "enabled": true, "reason": "QA on the test website"}
```

**B. The links (5 minutes)** — open **staging.udvasito.com**, signed in:
1. **Home**, at the very bottom ✔ the links **Learn about donating** and **Dengue & platelets** → each opens its page.
2. **More** ✔ the same two names as rows.
3. **Request blood now** → in **Request details** choose **Platelets** ✔ a link **Dengue & platelets** appears
   below the choice. Choose **Whole blood** again ✔ the link goes away.
4. Sign out → the first page ✔ the line **"Dengue patient? Read when platelets help"** → it opens the dengue page →
   **Ask for platelets** ✔ it asks you to sign in (that is correct).
5. Switch the language to **বাংলা** ✔ both pages are in Bangla.

**C. Switch it off again** — step A with `"enabled": false` and the reason `"QA finished"`.

Tell Claude: **"learn pages check done"**. When the doctor has read the texts, give Claude the corrections, the doctor's
name and the date.

### 👉 43. Check P7 feature 6 — "Can I donate?" (about 15 minutes, computer)
**What it is:** a page where people type a question about giving blood and get the answer from our own list of questions (the
FAQ). The answer is always our own text, word for word. If the question names an illness, the page says "ask a doctor or the
blood bank". For now it works **without AI**: the phone searches the list and the question goes nowhere.

**A. Switches (4 minutes)** — do all of it before typing a question. First the same as 👉 21 A, one after the other:
```
{"feature": "faqUi", "enabled": true, "reason": "QA on the test website"}
```
```
{"feature": "assistant", "enabled": true, "reason": "QA on the test website"}
```
Then **staging.udvasito.com**, signed in → **Admin** → **Admin tools** → **AI controls** → the row **"Can I donate?" — finds the FAQ
answer for a question** → switch it **off** ✔ "Off — the app uses the non-AI version". The test server still had it on from
before. Leave it off until Claude says the new privacy notice is in force. (The dashboard then says "AI is off: …". That is
correct.)

**B. Put the prepared questions in (5 minutes)** — **staging.udvasito.com**, signed in:
1. **Admin** → **Admin tools** → **FAQ** → **Add 38 prepared questions** ✔ "Prepared questions added to Drafts." and 38 drafts.
2. Open three of them, for example the ones about a **tattoo**, **age** and **platelets** → **Approve**.
   ⚠️ On the test website only. On the real one you approve a question **after the doctor has read it**.

**C. Ask (5 minutes)**
1. **More** → **Can I donate?** ✔ a blue note on top, the question box, and your three questions below.
2. Type `tattoo` → **Ask** ✔ the tattoo answer opens, with "This is general guidance, not medical advice."
3. Type `I have thalassemia, can I give blood?` ✔ a yellow box: ask a doctor or the blood bank.
4. Type `football` ✔ "I couldn't find that in our FAQ…".
5. Switch the language to **বাংলা** → type `ট্যাটু` ✔ the Bangla answer.

**D. Switch both off again** — the two texts of step A with `"enabled": false` and the reason `"QA finished"`.

Tell Claude: **"assistant check done"**, or what looked wrong.

### 👉 16. Install the website like an app, and its speed score (about 10 minutes, computer)
_Claude checked the pages (A) and GitHub's checks (D) on 10 Dec. The Lighthouse tool is not installed for Claude, so C is yours._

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

### 👉 8. Three-phone test of P2 (about 45 minutes, with two helpers)
**Why:** the computer tests prove the rules; this proves them on real phones: alerts arrive, numbers show, and a
backup donor moves up by itself.
**Phones:** **iQOO** = the family (posts the request, team Gmail) · **POCO M2** = donor A · **Redmi Note 12** = donor B.
Each phone needs its **own SIM** (own number) and its **own Google account**.

**A. Once, before the test (about 15 minutes)**
1. ✅ The team account is the test server's super-admin (done).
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

### 👉 42. Rehearse for the judges (half a day, with the two helpers)
1. Read `docs/walkthrough-script.md` once: what you say and what you press, minute by minute.
2. Open the [slides](https://claude.ai/artifact/Hk1a5RTss8yD4bxcnhmzng) and read the notes under each slide (English and Bangla). On the slide
   **"Now the real platform"** you stop, show the app, and then come back for the last three. Your own name is on the first
   slide: change it there if you want it written differently.
3. Print the [practice cards](https://claude.ai/artifact/KCjsxLhBn8en1gA8JAWRZq): the two card pages on one sheet, **both sides**, "flip on long edge". Cut them.
   Write the practice ID and the PIN **by hand**. Never type a PIN anywhere.
4. Do section 2 of the script ("The day before"), then rehearse twice. Record the second one with a phone: that is the backup
   video.
5. **The poster** on the same page waits for the first campus drive: fill in the place, the date and the drive's QR code (👉 21 C3).
   Print it only when udvasito.com is live, because the code opens the real website.
6. Look in the contest rules: must every person who registered be named on the slides or the form?

Tell Claude: **"rehearsal done"** and what felt slow or unclear.

## ⏳ Waiting (Claude will tell you when)

### ⏳ 18. Phone checks for P6 (about 30 minutes — after the release app, build #5)
From the QA checklist (specs §7.9), on the POCO M2:
1. **TalkBack** (the screen reader): **Settings** → **Accessibility** → **TalkBack** → on. Post a request and, on a
   second phone, accept it — using only TalkBack (swipe right to move, double-tap to press). ✔ Every button says what
   it does; nothing is skipped. Turn TalkBack off: hold both volume keys for 3 seconds.
2. **Text at 200 %:** **Settings** → **Display** → **Font size** → largest, and **Display size** → largest. Open
   **Home**, **Request blood now** and an alert. ✔ No button is cut off; every word can be read.
3. **The usability test** (5 first-timers, a stopwatch): everything is in `docs/usability-test.md` — the script, the
   task card and the results table.

### ⏳ 13. P4 phone tests (with the next app version; Claude sends the exact steps)
About 20 minutes on the test phones: post a request in **airplane mode**, then switch it off; the request must arrive
exactly once. Website alerts in Chrome on an Android phone and on a computer. **"Send me a test alert"** on each phone
with the screen locked.

### ⏳ 11. Optional, 1 minute: add the 4 new settings rows to the test server
Claude's safety system stopped Claude from running this one (the word `--prod` in it looks like the real server, but
here it means the **test** server). Nothing breaks without it — the app uses the same values by default; the rows
only matter later, when admins change settings on a screen. If you want it now, type this in the Claude chat box
(the `!` runs it on your computer):
```
! npm run seed:settings -- --prod
```

### ⏳ Before the real website goes live
- ⏳ **One key for the real website:** you copy a "deploy key" from Convex and paste it into Cloudflare (Claude shows
  you exactly where). Before the real website **udvasito.com** goes live, Claude asks you first.
- ⏳ **The real Telegram bot** (same taps as 👉 3, name `UDVASITO`, username `udvasito_bot` or similar) — just
  before the real website goes live; its token goes into the **udvasito-prod** project instead.
- ⏳ **Optional tidy-up:** Claude made a stray file by mistake at `E:\GIT\Git\check.log` and wasn't allowed to
  delete it. You can: open File Explorer → go to `E:\GIT\Git` → right-click **check.log** → **Delete**.
- ⏳ **Law teacher's read** of the privacy notice and terms (the message is in **Jobs with people**): before the real website goes live,
  the teacher reads them at **https://staging.udvasito.com/privacy** and **/terms** (both languages) and sends notes;
  Claude puts the fixes in. Nothing goes to the real website before this.

---

## ❓ Questions waiting for you
See `docs/questions.md` — Claude writes each question with a recommended answer. You said "do the recommendations",
so Claude follows them unless the answer changes copy, a rule, a dependency or privacy. Those wait for you:
- ❓ **Q-095** (new, 10 Dec) — "My requests" → **Active** says "You haven't requested blood…" even when the person has
  closed requests. Claude suggests a new line "No active requests." / "কোনো চলমান অনুরোধ নেই।" (a copy change, so
  it waits for your yes). Say **"Q-095 yes"** or what you prefer.
- ❓ **Q-093** — e-mail copies of alerts: you install one package (`nodemailer`) and make a Gmail App Password; Claude
  explains the steps when you say "start Q-093".
- ❓ **Q-091** — importing / exporting donors: three points only you can decide (they touch phone numbers).
- ❓ **Q-027** — how long the daily backups are kept (the privacy notice needs it). Not urgent: no backups exist yet.
- ❓ **Q-016** — when a volunteer says "It doesn't match", should the person see a short message? Claude suggests yes.
- ⏳ Waiting on other people: **Q-009**, **Q-097** and the AI line of **Q-101** (the law teacher); the donation rules, the FAQ and the learn and dengue
  pages (the doctor).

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
