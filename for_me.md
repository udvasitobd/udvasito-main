# for_me.md — your checklist, one step at a time

This file lists **only the things a person still has to do**. Claude Code (the AI) does everything else, and it
deletes each step here once you say it is done.

_Last updated: Fri 25 Dec 2026._

## 📖 How to use this file

1. **Go from top to bottom.** Start at step 1. Do one step completely, tell Claude, then go to the next one.
2. **Each step looks the same:**
   - ⏱ how long it takes, and 🧰 what you need (computer, phone, a helper).
   - **Why:** one or two sentences about what the step is for.
   - Numbered actions. Do them in order. Words in **bold** are exactly what you click or what you see on the screen.
   - ✔ = what you should see if it worked. ❌ = what to do if you see something else.
   - 💬 = what to write in the Claude chat when you are done.
3. **Many steps use the same few actions** (open the right dashboard, run a function, switch a feature on). They are
   explained once, in the **🧰 Toolbox** below. A step says "do **T2**" and you look it up there.
4. **Grey boxes** hold text to copy. Copy exactly, with the curly brackets `{ }` and the quotation marks `" "`.
5. **Stuck?** Stop, take a photo of the screen (cover any phone number), and write in the chat what you see. Never guess.
6. "(was 47)" after a title is the step's old number, in case an old message from Claude uses it.

| Sign | Meaning |
|---|---|
| 👉 | Do this now (in this order) |
| ⏰ | Has a date: do it by that day |
| ⏳ | Later: Claude will tell you when |
| ✔ | What you should see |
| ❌ | What to do if it goes wrong |
| 💬 | What to write in the chat afterwards |
| 🔒 | A secret: never in the chat, a file, or a photo |

> ✅ **Done by Claude on 25 Dec:** the real website **https://udvasito.com** is online (Cloudflare Worker `udvasito-web`,
> built from `main`, talking to the real server). www.udvasito.com forwards to it. Your old step 46 is gone.

---

## 🗺 The whole plan on one page

| Part | Steps | What | Time |
|---|---|---|---|
| **1. The real website** | 👉 1 – 3 | Become the boss account on udvasito.com, let everyone sign in with Google, the real Telegram bot | 30 min |
| **2. Quick jobs on the test website** | 👉 4 – 12 | ⏰ Step 4 before **28 Dec**. Hospital list, AI key, helpline, test bot, volunteer, the doctor's message, five hospitals | about 1 hour |
| **3. Phone tests** | 👉 13 – 17 | With two helpers and three phones; then the real app on your iQOO | about 2 hours |
| **4. Feature checks** | 👉 18 – 30 | One feature at a time on the test website. ⏰ Step 28 on **28–30 Dec** | 10–30 min each |
| **5. Before the judges** | 👉 31 – 33 | Volunteers, the first campus drive, the usability test, the rehearsal | spread over days |
| Later | ⏳ L1, L2 | Optional | 1 min each |

**Your private pages** (only you can open them):
- [Jobs with people](https://claude.ai/artifact/PJT9GL12qaHMyQ63Tw2L6v): the messages ready to copy (law teacher, doctor,
  helpers, volunteers, blood club, launch post). Change the Status there as you go.
- The [slides for the judges](https://claude.ai/artifact/Hk1a5RTss8yD4bxcnhmzng) and the
  [campus poster and practice cards](https://claude.ai/artifact/KCjsxLhBn8en1gA8JAWRZq).

**What Claude does next, without you:** after your step 3 it connects the real Telegram bot. The real Android app is
built (build `d20bc356`, version 0.1.0). Claude asks you once before putting it on GitHub for everyone to download
(that makes it public).

---

## 🔒 Golden rules

1. **Never enter a credit/debit card** on any website for this project. If a site asks for a card, stop and tell Claude.
2. **Never paste a password, key, token or PIN into the chat.** Claude always tells you where to paste it instead (a
   website's "Environment Variables" or "Secrets" page). The code is public on GitHub: anything in the code is public.
3. Use the team Gmail **udvasitobd@gmail.com** for every project account.
4. **Test website or real website?** Read the name twice before you click **Run** (see **T1**). Almost every step uses
   the **test** one. Only steps 1, 2, 3 and 17 touch the **real** one.

---

## 🧰 Toolbox (read once; the steps point here)

### T1. Open the right Convex dashboard (test or real)
Convex is our server and database. There are two, and they look the same, so always check the name.

| | **Test** website | **Real** website |
|---|---|---|
| Website address | `staging.udvasito.com` | `udvasito.com` |
| Convex project to click | **udvasito-staging** | **udvasito-prod** |
| Deployment to choose | **Production** = `outstanding-grasshopper-711` | **Production** = `striped-starling-176` |
| Used in steps | almost all | 1, 3 |

1. Open **https://dashboard.convex.dev** in Chrome. (If it asks you to sign in, sign in the way you did before.)
2. You see your projects as cards. Click the project from the table (**udvasito-staging** or **udvasito-prod**).
3. At the top of the page there is a menu with a deployment name (it may say **Development** or a person's name). Click
   it → choose **Production**.
4. ✔ The top of the page now shows the name from the table (`outstanding-grasshopper-711` or `striped-starling-176`).
   ❌ Another name: click the menu again and choose **Production**.

### T2. Run a function
A "function" is a small program on the server. Running one is how you change a setting safely (it is written in the
audit log).
1. In the left menu click **Functions**.
2. In the list, click the file the step names (for example **admin/ops**), then the function (for example
   **setFeature**).
3. Top right: **Run function**. A panel with a text box opens.
4. Click inside the box → press **Ctrl + A** (selects everything) → **Delete**.
5. Copy the grey box from the step (select it, **Ctrl + C**) and paste it into the box (**Ctrl + V**).
6. Click **Run** at the bottom of the panel.
7. ✔ The answer appears under the box (each step says what it should be).
   ❌ Red text = an error. Copy the red text into the chat (if it has no phone number in it).

### T3. Switch a feature on or off (test website)
Every new feature is **switched off** until you have checked it. You switch it on only on the **test** server.
1. Do **T1** → **Test** (`outstanding-grasshopper-711`).
2. Do **T2** with **admin/ops** → **setFeature**, and paste the "on" text the step gives, for example:
   ```
   {"feature": "duplicateWarning", "enabled": true, "reason": "QA on the test website"}
   ```
   ✔ The answer is the list of all switches, with `"duplicateWarning": true`.
3. At the end of the check, the same with `false` and the reason `QA finished`:
   ```
   {"feature": "duplicateWarning", "enabled": false, "reason": "QA finished"}
   ```
   ✔ The list now shows `"duplicateWarning": false`.

### T4. Run a command in the Claude chat (the `!`)
Some steps give a command that starts with `!`. Click the Claude Code chat box, type (or paste) the whole line, including
the `!` and the space after it, and press **Enter**. It runs on your computer in the project folder, and Claude sees the
answer too.

### T5. Sign in on a website
1. On the website: **Sign in** → **Continue with Google** → choose the account the step names.
2. If Google shows **"Google hasn't verified this app"**: click **Continue** (it is our own app).
3. The first time on a website, the welcome steps come: agree to the terms, your name, date of birth (18 or older), your
   area. Then **Home** opens.
4. Google's own screens ("Is it you?", codes sent to a phone) are always yours. Claude never does them.

### T6. A photo of the screen
- Computer: **Windows key + Shift + S** → drag over the part you want → it is copied → paste it into the chat.
- Phone: **power + volume down** at the same time.
- Before sending: cover every phone number. Never send a photo with a key, token, password or PIN.

### T7. The three phones

| Phone | Who uses it | Signed in with |
|---|---|---|
| **iQOO Z10 Turbo Pro** | you (the family, the admin) | the team Gmail |
| **POCO M2** | helper 1 (donor A, later the volunteer) | helper 1's Gmail |
| **Redmi Note 12** | helper 2 (donor B) | helper 2's Gmail |

Each phone needs its **own SIM card** (its own number). The **test app** (UDVASITO, talks to the test website) is on the
phones since your step 44 in December. Until step 17 the iQOO keeps the test app too.

---

# PART 1 — The real website (do these first)

### 👉 1. Sign in on the real website and make the team account the boss (was 47)
⏱ 10 minutes · 🧰 computer

**Why:** the real server has no boss account ("super-admin") yet. Without one, nobody can approve volunteers or change
settings there. You sign in once, then tell the server that the team account is the super-admin. Then you put in the
helpline number and switch the map on (it passed your phone check).

**A. Sign in (3 minutes)**
1. Open a new Chrome tab, type `udvasito.com` and press **Enter**.
   ✔ The red drop logo and **"One request. The right donor. Minutes, not hours."**
2. Do **T5** with the **team Gmail** (udvasitobd@gmail.com).
   ✔ **Home** opens.

**B. Make the team account the super-admin (2 minutes)**
1. Do **T1** → **Real** (`udvasito-prod` → **Production** → `striped-starling-176`). ⚠ This time it is the **real** one.
2. Do **T2** with **admin/bootstrap** → **bootstrapSuperAdmin**, and this text:
   ```
   {"email": "udvasitobd@gmail.com"}
   ```
   ✔ It answers without red text.
   ❌ **"No account signs in with that email yet…"** or **"That account has not finished onboarding yet…"**: part A
   isn't finished. Go back to udvasito.com, finish the welcome steps, then run it again.
   ❌ **"A super-admin already exists on this deployment. Nothing changed."**: it was done before. Go on to C.

**C. The helpline number (2 minutes)**
When nobody says yes to a request within 30 seconds, the app shows **"Call the UDVASITO helpline"**. The plan says it is
the super-admin's phone (yours), on loud at night.
1. Still on the **real** dashboard: **T2** with **admin/ops** → **setSetting**.
2. Paste this, and replace `+8801XXXXXXXXX` with your number. Write `+880`, then your number **without its first 0**
   (a number that starts `017…` becomes `+88017…`):
   ```
   {"key": "fallbackContactPhone", "value": "+8801XXXXXXXXX", "reason": "helpline for the real website"}
   ```
   ✔ The answer is `null` (that means done).
   ❌ "wrong format": a digit is missing or extra. Count again: `+880` and then 10 digits.

**D. Switch the map on (1 minute)**
1. Still on the **real** dashboard: **T2** with **admin/ops** → **setFeature**, and:
   ```
   {"feature": "mapView", "enabled": true, "reason": "passed the phone check (for_me 45)"}
   ```
   ✔ The list of switches with `"mapView": true`. (Only the map. The live trip stays off on the real website until the
   privacy notice mentions it.)

**E. Check (1 minute)**
1. Go back to the **udvasito.com** tab and press **F5** (reload).
   ✔ Two new tabs: **Volunteer** and **Admin**.

The **Practice area** (for the judges) is off on the real website. Step 33 tells you when to switch it on.

💬 Write: **"step 1 done"** (never the phone number).

---

### 👉 2. Let every Google account sign in (publish the Google sign-in) (new)
⏱ 5 minutes (+ 5 minutes for part A the first time) · 🧰 computer + the phone that gets the team Gmail's codes

**Why:** Google sign-in is still in **"Testing"**: only the few accounts on a list may sign in. Real people would see
"Access blocked". Publishing it opens sign-in to everyone. Our app asks Google only for the name, the e-mail address and
the profile picture, so no review by Google is needed. This also means you never need to add helpers to a test list.

**A. Turn on 2-step verification for the team Gmail (only if Google asks)**
Claude checked on 25 Dec: Google Cloud now shows **"Google Cloud access blocked"** with a button **"Turn on 2-step
verification"** until the account has it. Google's security steps are always yours.
1. Open **https://console.cloud.google.com** (sign in with the team Gmail if it asks).
2. If you see **"Google Cloud access blocked"**: click **"Turn on 2-step verification"** → follow Google's screens (it
   sends a code to a phone; use a phone you will keep) → when it is on, open **https://console.cloud.google.com** again.
   ⚠ Google Cloud also shows a **"Start free"** button (a free trial). **Never click it**: it asks for a card.

**B. Publish the sign-in**
1. Open **https://console.cloud.google.com** again if you left it.
2. At the top left, next to **Google Cloud**, there is a project menu. Click it → choose **UDVASITO**
   (ID `udvasito-516006`).
3. In the search bar at the top type `Google Auth Platform` → click it.
4. Left menu **Branding**. Check that these are filled in (type what is missing):
   - **App name:** `UDVASITO`
   - **User support email:** `udvasitobd@gmail.com`
   - **Application home page:** `https://udvasito.com`
   - **Application privacy policy link:** `https://udvasito.com/privacy`
   - **Application terms of service link:** `https://udvasito.com/terms`
   - **Authorized domains:** `udvasito.com` (if missing: **+ Add domain**). Leave every domain that is already in the
     list; remove nothing.
   - **Developer contact information:** `udvasitobd@gmail.com`
   - ⚠ **Do not upload a logo.** A logo makes Google review the app, which takes weeks.
   → **Save** at the bottom.
5. Left menu **Audience** → under **Publishing status: Testing** click **Publish app** → **Confirm**.
   ✔ **Publishing status: In production**.
   ❌ Google says verification is needed, or shows a red message: **stop**, take a photo (**T6**) and send it to Claude.
6. Check it: press **Ctrl + Shift + N** (a private "Incognito" window) → `udvasito.com` → **Sign in** → **Continue with
   Google** → a Gmail that is **not** the team Gmail and will really use UDVASITO (yours or a helper's).
   ✔ No "Access blocked": the welcome steps appear. (This is now a real account on the real website.)

💬 Write: **"step 2 done"**, or what Google showed.

---

### 👉 3. The real Telegram bot (was 48)
⏱ 10 minutes · 🧰 computer + your phone with Telegram

**Why:** people prove that a phone number is theirs by tapping a button that opens our bot in Telegram. The code is
ready; it only needs its own bot.

1. On the computer open **https://web.telegram.org**. It shows a QR code.
   On your phone open **Telegram** → **Settings** → **Devices** → **Link Desktop Device** → point the phone at the QR code.
   ✔ Telegram opens on the computer.
2. In the search box (top left) type `BotFather` → open the one with the **blue tick** ✔ → click **Start**.
3. Send this message: `/newbot`
4. It asks for a name. Send: `UDVASITO`
5. It asks for a username (it must end in "bot"). Send: `udvasito_bot`
   ❌ "Sorry, this username is already taken": send `udvasito_bd_bot`, and if that is taken too, `udvasitobd_bot`.
6. ✔ BotFather answers **"Done! Congratulations…"**. Under **"Use this token to access the HTTP API:"** there is a long
   line like `123456789:AAH…`. 🔒 That is the bot's password: **never paste it into the chat**. Click it once (Telegram
   copies it).
7. Do **T1** → **Real** (`udvasito-prod` → **Production** → `striped-starling-176`).
8. Left menu **Settings** → **Environment Variables** → **+ Add**:
   - **Name:** `TELEGRAM_BOT_TOKEN`
   - **Value:** press **Ctrl + V** (paste)
   → **Save**. ✔ A new row `TELEGRAM_BOT_TOKEN` (the value is hidden).

💬 Write: **"real bot done, it is @…"** with the username from point 5 above (the username is not secret). Claude then connects
the bot and switches the Telegram button on.

---

# PART 2 — Quick jobs on the test website (computer)

### ⏰ 4. Before 28 Dec: get the reminder check ready (was part of 27)
⏱ 3 minutes · 🧰 computer

**Why:** in step 28 (on 28–30 Dec) you check the reminder **"Still available to donate?"**. It comes only to a donor whose
answer is old enough. Normally that is 90 days; for the test you make it 30 days, and you switch reminders on now.

1. Do **T3** with this "on" text:
   ```
   {"feature": "reminders", "enabled": true, "reason": "QA on the test website"}
   ```
   ✔ The list with `"reminders": true`.
2. Still on the **test** dashboard: **T2** with **admin/ops** → **setSetting**, and:
   ```
   {"key": "availabilityNudgeDays", "value": 30, "reason": "QA of reminders"}
   ```
   ✔ The answer is `null`.
3. Tell **helper 1 (POCO)**: until step 28, please don't change your status in the **Donate** tab (Available / Paused /
   Not available). Every change starts the 30 days again.

💬 Write: **"step 4 done"**.

---

### 👉 5. Load the hospital list into the test website (was 39)
⏱ 2 minutes · 🧰 computer

**Why:** the list is ready: 114 hospitals and blood banks, 44 of them in Chattogram, every map pin checked. The real
website has it already; the test website still has the old, almost empty list. Claude isn't allowed to run commands
with `--prod` in them. Here that word means the **test** server's main database, not the real website.

1. Do **T4** with:
   ```
   ! npm run seed:places -- --prod
   ```
   ✔ The last line says places were added or updated (1 added: Akbar Shah).
2. Do **T4** with:
   ```
   ! npm run import:hospitals -- --prod
   ```
   ✔ **"114 good, 0 rejected"** and **"114 added"**.
3. Open **https://staging.udvasito.com** → sign in (**T5**, team Gmail) → **Request blood now** → click the hospital box →
   type `parkview`.
   ✔ **Parkview Hospital** appears. Go back without posting.

💬 Write: **"step 5 done"**.

---

### 👉 6. A new Gemini AI key (was 37)
⏱ 5 minutes · 🧰 computer

**Why:** every AI call on the test server fails since 4 Dec: Google answers **HTTP 403** ("permission denied") to our
key. Google may have blocked it (for example as "leaked"), or it was deleted or restricted. A new key fixes all of these.
Until then everything still works without AI ("Fill the form for me" simply does nothing, and the weekly summary has
numbers only). Steps 21 and 23 need the AI.

1. Open **https://aistudio.google.com/apikey** → sign in with the team Gmail (**udvasitobd@gmail.com**).
   Look at the key list: a warning next to the old key (for example "leaked" or "blocked") explains the 403.
2. **Create API key** → choose the existing **UDVASITO** project (or the one the old key is in) → **Create** → **Copy**.
   🔒 Never paste it into the chat or into any file.
3. Do **T1** → **Test** (`outstanding-grasshopper-711`) → left menu **Settings** → **Environment Variables** → the row
   **GEMINI_API_KEY** → the pencil ✏ (edit) → delete the old value → **Ctrl + V** → **Save**.
4. Same project, deployment menu at the top → your **Development** deployment → **Settings** → **Environment
   Variables** → **GEMINI_API_KEY** → ✏ → paste the same key → **Save**.
5. Back in AI Studio, delete the **old** key (the three dots ⋮ next to it → **Delete**).

💬 Write: **"new Gemini key in"**. Claude then runs one AI call and checks that it works.

---

### 👉 7. The helpline number on the test website (was 4)
⏱ 3 minutes · 🧰 computer

**Why:** the same as step 1 C, for the test website: the **"Call the UDVASITO helpline"** button stays hidden there
until a number is set.

1. Do **T1** → **Test** (`outstanding-grasshopper-711`).
2. Do **T2** with **admin/ops** → **setSetting**, with your number (`+880`, then the number without its first 0):
   ```
   {"key": "fallbackContactPhone", "value": "+8801XXXXXXXXX", "reason": "helpline for the test website"}
   ```
   ✔ `null`. ❌ "wrong format": count the digits again.

💬 Write: **"helpline done"** (don't write the number).

---

### 👉 8. The test Telegram bot (was 3)
⏱ 5 minutes · 🧰 computer + your phone with Telegram

**Why:** the test website needs its own bot, separate from the real one.

Do the eight points of step 3 again, with **three differences**:
- point 4: the name is `UDVASITO test`
- point 5: the username is `udvasito_test_bot` (if taken: `udvasito_staging_bot`, then `udvasito_test1_bot`)
- point 7: **T1** → **Test** (`udvasito-staging` → **Production** → `outstanding-grasshopper-711`), not the real one

💬 Write: **"test bot done, it is @…"** with the username. Claude does the rest.

---

### 👉 9. Sign in again and check the tab links (was 36)
⏱ 2 minutes · 🧰 computer

**Why:** Claude signed the team account out on 10 Dec to see what a visitor sees, and fixed a bug with the tab links.
Signing in on Google's page is yours.

1. **https://staging.udvasito.com** → **T5** with the team Gmail. ✔ **Home** opens.
2. Click the address bar, type `staging.udvasito.com/requests` → **Enter**.
   ✔ **"My requests"** opens and the address still ends with **/requests**.
3. Press **F5** (reload). ✔ Still **"My requests"**.
4. The same with `staging.udvasito.com/donor`. ✔ The **Donate** tab.

💬 Write: **"tab links OK"**, or what you saw.

---

### 👉 10. Make the team account a volunteer (was 38)
⏱ 3 minutes · 🧰 computer · needed for steps 18, 21 and 22

**Why:** the team account is an admin, but the volunteer tools appear only for an **approved** volunteer. An admin may
approve their own application.

1. **https://staging.udvasito.com** (team account) → **Volunteer** tab → **"Become a volunteer"**:
   - under **"Areas you can help with"** tick **Whole district** (or your areas)
   - one sentence under **"Why do you want to volunteer?"**
   → **Send application**. ✔ "Application received. An admin will review it soon."
2. **Admin** tab → **Admin tools** → **People** → the tab **"Volunteer applications"**. ✔ Your own application →
   **Approve**. ✔ "Done. It's in the audit log."
3. **Volunteer** tab. ✔ Now the volunteer board (open requests, "Verify someone in person", …).

💬 Write: **"step 10 done"**.

---

### 👉 11. Send the message to the doctor
⏱ 10 minutes · 🧰 computer or phone

**Why:** a doctor must read the donation rules, the questions and answers (FAQ), and the "Learn" and "Dengue" pages
before the real website shows them. The answer takes days, so send it early.

1. Open your private page [Jobs with people](https://claude.ai/artifact/PJT9GL12qaHMyQ63Tw2L6v) → job **2** (the doctor).
2. Copy the message there and send it to the doctor (WhatsApp or e-mail).
3. On the same page, set that job's **Status** to sent.
4. When the doctor answers, paste the corrections into the chat, with the doctor's name and the date.

💬 Write: **"doctor message sent"**.

---

### 👉 12. Five Chattogram hospitals Claude couldn't place (was 40)
⏱ 15 minutes · 🧰 computer (Google Maps)

**Why:** Claude leaves a hospital out when no map confirms where it is: a wrong pin would send a donor to the wrong
place.

| Hospital | What to find out |
|---|---|
| Boalkhali Upazila Health Complex | its pin (no map shows it) |
| Mount Hospital | does it exist, and its pin |
| Modern Blood Bank & Transfusion Centre | does it exist, and its pin |
| Chattogram Infectious Disease Hospital (next to BITID, Faujdarhat) | its pin |
| Divisional Police Hospital (Dampara) | is it in **Khulshi** or **Kotwali** thana? (the pin is known) |

**To get a pin:**
1. Open **https://maps.google.com** on the computer and find the building.
2. **Right-click** exactly on the building. A small menu opens; its first line is two numbers (like `22.35, 91.83`).
3. Click the two numbers. ✔ They are copied.
4. Paste them into the chat with the hospital's name.

A hospital you don't know: ask someone who lives nearby, or skip it. The other 38 places still waiting are outside
Chattogram (`data/hospitals-to-check.csv`) and not urgent.
**Later, one phone call each:** the blood-bank phone number of the big hospitals. Only a number the hospital itself
publishes, never a person's own. Until then the app shows no number for them.

💬 Write: the pins, one line per hospital.

---

# PART 3 — Phone tests (with two helpers)

### 👉 13. The three-phone test (was 8)
⏱ 45 minutes · 🧰 the three phones (**T7**), two helpers

**Why:** the computer tests prove the rules; this proves them on real phones: alerts arrive, numbers show, and a backup
donor moves up by itself.

**A. Once, before the test (10 minutes)**
1. ✅ The team account is the test website's super-admin (done).
2. Did you do step 2? Then any Google account can sign in; go to A3. If not yet: do step 2 first.
3. Check that the **test app** is on the POCO and the Redmi (the UDVASITO icon). ❌ Not there: write **"test app link
   please"**; Claude sends the download link.
4. **Phones stop apps in the background unless you tell them not to.** On each phone, press and hold the UDVASITO
   icon → **App info**, then:
   - **POCO and Redmi (Xiaomi):** **Battery saver** (or **Battery**) → **No restrictions** → go back and turn on
     **Autostart** → in the recent apps, hold UDVASITO and tap the lock.
   - **iQOO (vivo):** **Battery** → turn on **Allow high background power consumption** → **Autostart** if you see it →
     in the recent apps, pull UDVASITO down to lock it.
   - On all three: **Notifications** → allowed.
   (Once a phone's account is a donor, the **Donate** tab also has **"Make sure alerts reach you"**, which shows the
   same taps for that phone.)
5. If the app shows **"New version available"**, tap **Update now**.

**B. Make the two donors (10 minutes, on the POCO and on the Redmi)**
1. Sign in with the helper's Gmail (**T5**).
2. **Home** → **"Become a donor — it takes 2 minutes"** → blood group **O+** on both phones → District **Chattogram** →
   Area **Panchlaish** → tick the three boxes → **"Start receiving requests"**.
3. Check the number:
   - On the donor phone: **Home** → **Verify** → **"Verify in person (at a campus drive or with a volunteer)"**.
     ✔ **"Your code: ……"** (valid for 10 minutes).
   - On the **iQOO**: **More** → **"Verify someone in person"** → type that code.
     ✔ The iQOO says *"Ask … to call your phone now"*.
   - Call the iQOO from the donor phone → reject the call on the iQOO → compare the last 4 digits → **"It matches"**.

**C. The test (20 minutes): write down the time of each ✔**
1. **iQOO:** **Home** → **"Request blood now"** → **O+**, **1** bag, where: **Chattogram → Panchlaish**, when: today, a few
   hours from now → **"Post request"**.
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
   request (same as C1).
   ✔ Only the **POCO** gets the alert. Close it like C5. On the Redmi, turn requests back on.
   (Only the Redmi pauses: the POCO keeps its status for step 28.)
7. **Tomorrow:** the Redmi gets **"Did the donation happen?"**. Tap **No** (nobody really donated, so no rest starts).

💬 Write: **"three-phone test done"**, with the times and anything that didn't work. A photo is fine: cover any phone
number.

---

### 👉 14. The 30-second volunteer test (was 10)
⏱ 15 minutes · 🧰 iQOO + POCO · after step 13

**Why:** the promise: when no donor says yes within 30 seconds, the family sees a real volunteer's number.

1. **POCO:** **More** → **"Apply to volunteer"** (the page is called **"Become a volunteer"**) → under **"Areas you can
   help with"** tick **Whole district** → one line under **"Why do you want to volunteer?"** → **Send application**.
   ✔ *"Application received. An admin will review it soon."*
2. **iQOO:** **Admin** tab → **Admin tools** → **People** → **"Volunteer applications"** → helper 1 → **Approve**.
   ✔ "Done. It's in the audit log."
3. **POCO:** close the app and open it again → a **Volunteer** tab appears → turn on **"I'm on duty"**.
4. **iQOO:** **Home** → **"Request blood now"** → group **AB-** (no donor in the test has it), **1** bag, **Chattogram →
   Panchlaish**, today → **"Post request"**. Start a stopwatch.
   ✔ At once the POCO gets **"New request in …: AB- …"** (volunteers on duty hear of every request in their areas).
   ✔ About **30 seconds** later the iQOO shows **"A volunteer can help you now"** with helper 1's first name and a
   **Call** button.
   ✔ The POCO gets **"Your number was shared with a family"**.
5. **POCO:** **Volunteer** tab → the AB- request is on the board → open it → **"I'm on it"**.
6. **iQOO:** close the request (**"No longer needed"** → **Confirm**). **POCO:** turn **"I'm on duty"** off.

💬 Write: **"volunteer test done"**, with the seconds from C4 and anything that didn't work.

---

### 👉 15. Posting without internet, and test alerts (was 13)
⏱ 20 minutes · 🧰 the three phones, and the computer

**Why:** in a hospital the signal is often bad. A request typed without internet must be sent by itself later, exactly
once. And each phone must really receive alerts.

**A. A request without internet (iQOO, test app)**
1. Swipe down from the top of the screen → turn on **Airplane mode** ✈.
2. UDVASITO → **Home** → **"Request blood now"** → **A+**, **1** bag, **Chattogram → Panchlaish**, today →
   **"Post request"**.
   ✔ The button now reads **"Saving…"** with **"Waiting for network"** under it, and a bar at the top says **"You're
   offline. We'll send your changes when you're back online. (1 waiting)"**.
   (You can close the app now: the request waits on the phone and goes out later anyway.)
3. Turn **Airplane mode** off again. Wait up to a minute.
   ✔ The bar goes away and the request opens by itself. **Requests** tab: the A+ request is there **once** (not
   twice).
4. Close it: open it → **"No longer needed"** → **Confirm**.

**B. A test alert with the screen locked (the POCO, then the Redmi: the donors from step 13)**
1. UDVASITO → **Donate** tab → **"Make sure alerts reach you"**.
   ✔ **"Notifications allowed"** and **"Alerts set up on this device"** have ticks. ❌ A **Fix** button: tap it and
   allow notifications.
2. Tap **"Send me a test alert"** and lock the screen at once (power button).
   ✔ **"Test alert sent. Did it arrive?"**, and within a minute the locked phone shows **"Test alert from UDVASITO"**.
3. Do the same on the **Redmi**.

**C. Alerts from the website (Chrome on the computer, then on the Redmi)**
1. Computer, Chrome → **staging.udvasito.com** (team account) → click the address bar, type
   `staging.udvasito.com/donor/alert-guide` → **Enter** ✔ **"Make sure alerts reach you"** → **Fix** → Chrome asks to
   show notifications → **Allow**.
   ❌ **"Your browser is blocking alerts…"**: click the small icon left of the web address → **Notifications** → **Allow**
   → reload.
2. **"Send me a test alert"**. ✔ A Windows notification **"Test alert from UDVASITO"**.
3. The same in **Chrome on the Redmi** (not the app): Chrome → `staging.udvasito.com/donor/alert-guide` → sign in with
   helper 2's Gmail if asked → **Fix** → **Allow** → **"Send me a test alert"** ✔ the notification arrives.

💬 Write: **"step 15 done"**, with anything that didn't work (for example "the Redmi got it only after 3 minutes").

---

### 👉 16. Let GitHub test "post → match → accept" by itself (was 17)
⏱ 20 minutes, once · 🧰 iQOO (team account) + POCO (Chrome)

**Why:** GitHub then signs in as two practice accounts on the test website, posts a practice request, the practice donor
says **"I can help"**, and it checks that both sides see each other — every time, without a person. Practice requests
never reach real donors.

**A. Make two practice accounts (iQOO)**
1. **Admin** tab → **Admin tools** → **Practice area** → switch **"Practice area enabled"** on.
2. **"Create practice account"** → Name: `Smoke requester` → Role: **Member** → Donor group: **None** → create.
   ✔ A card with a **Practice ID** (like `P-01`) and a **6-digit PIN**. Write both **on paper** → **"I have written it
   down"**.
3. **"Create practice account"** again → Name: `Smoke donor` → Role: **Member** → Donor group: **B+** → create → write
   its ID and PIN on paper.

**B. Set up both accounts once (POCO, in Chrome — not the app)**
1. Open **https://staging.udvasito.com/sign-in** → **"Practice sign-in (for judges and training)"** → the requester's ID
   and PIN → accept the terms → profile with the POCO's number → sign out (**More** → **Sign out**).
2. Sign in the same way with the **donor's** ID and PIN → profile with the POCO's number → **Home** → **"Become a donor —
   it takes 2 minutes"** → District **Chattogram** → any area → tick the boxes → **"Start receiving requests"**.
3. Check the donor's number in person, like step 13 B3: **Home** → **Verify** → **"Verify in person (at a campus drive
   or with a volunteer)"** → on the iQOO: **More** → **"Verify someone in person"** → the code → the POCO calls the
   iQOO → reject → check the last 4 digits → **"It matches"**.
   (The POCO's number can be verified once as a real account and once as a practice account: they never meet.)

**C. Give GitHub the IDs and PINs** 🔒 (they are secrets: never in the chat)
1. **https://github.com/udvasitobd/udvasito-main** → **Settings** (top of the repository) → left menu **Secrets and
   variables** → **Actions** → green **"New repository secret"**.
2. Make these four, one at a time. **Name** exactly as written; **Secret** = what you wrote on paper → **Add secret**:
   - `E2E_PRACTICE_REQUESTER_ID`
   - `E2E_PRACTICE_REQUESTER_PIN`
   - `E2E_PRACTICE_DONOR_ID`
   - `E2E_PRACTICE_DONOR_PIN`

**D. Run it** (between 7 am and midnight)
1. **Actions** tab → left list **Practice smoke** → **Run workflow** → **Run workflow** (green).
2. ✔ After about 3 minutes, a green tick. (Between midnight and 7 am alerts are quiet, so it skips the test and still
   shows green — that run proves nothing; run it again in the day.)
   ❌ Red: tell Claude. The log shows which step failed, never a number.

Until C is done, that check on every pull request is **red on purpose** ("Practice smoke not run"). It is not a fault.

💬 Write: **"practice smoke green"** or **"practice smoke red"**.

---

### ⏳ 17. Install the real app on your iQOO (was 49)
⏱ 10 minutes · 🧰 iQOO · after steps 13–16, and after Claude says the download is ready

**Why:** to check that the real app works before people download it. It has the same name as the test app, so it
**replaces** the test app on the iQOO (and talks to the real website). The POCO and the Redmi keep the test app. On the
iQOO you can still use the test website in Chrome (`staging.udvasito.com`).

1. Wait for Claude's message that the download is ready (Claude asks you first before putting the app on GitHub).
   The message has two short texts for **T2** on the **real** dashboard (the app's download link and its fingerprint):
   do those first, otherwise udvasito.com has no Android button.
2. On the iQOO: Chrome → **udvasito.com** → **Download app** → **Download for Android**.
3. Chrome asks whether to keep the file → **Download** → when it is done, **Open**.
4. ❌ "For your security, your phone is not allowed to install unknown apps from this source" → **Settings** → turn on
   **Allow from this source** → go back.
5. **Install** (or **Update**). ❌ Google Play Protect warns about an unknown app → **More details** → **Install anyway**.
   ❌ "App not installed": hold the old UDVASITO icon → **Uninstall**, then open the file again.
6. Open UDVASITO → sign in with the team Gmail → allow notifications. ✔ **Home** opens, with the **Admin** tab (this is
   the real website's data now).
7. Do the battery taps for the iQOO again (step 13 A4): the new app starts with the phone's default settings.
8. Optional, only if you really are a blood donor: **Home** → **"Become a donor — it takes 2 minutes"** on the real
   website. Then **Donate** tab → **"Make sure alerts reach you"** → **"Send me a test alert"** ✔ **"Test alert from
   UDVASITO"** arrives.

💬 Write: **"real app on the iQOO works"**, or what went wrong.

---

# PART 4 — Feature checks on the test website (one at a time)

Every check has the same frame: **switch the feature on (T3)** → check → **switch it off again (T3)** → tell Claude.
_"Claude checked on 10 Dec"_ = the parts Claude already did in Chrome; only the parts listed here are left for you.
Do step 10 first (some checks need the team account as a volunteer).
**Every check here is on the test website.** On the POCO and the Redmi use the test app. On the iQOO (it has the real
app after step 17) and on the computer use Chrome with **staging.udvasito.com**, never the UDVASITO app.

### 👉 18. "This may already be posted" and merging (was 19)
⏱ 20 minutes · 🧰 computer + a second Google account (a helper's phone, or a second Chrome profile)

**Why:** when a family posts a request and an open request with the **same blood group at the same hospital** was posted
in the last 24 hours, the app asks first: _"This may already be posted"_. Volunteers can also **merge** two requests for
the same patient, so donors gather on one request instead of two.
_Claude checked on 10 Dec:_ the warning on the computer and the public page signed out.

**A. Switch it on** — **T3** with:
```
{"feature": "duplicateWarning", "enabled": true, "reason": "QA on the test website"}
```
✔ The list with `"duplicateWarning": true` (all the others stay `false`, except the ones you switched on yourself).

**B. Two requests (computer, team account)** — **Request blood now** → **B+**, a hospital (for example Chattogram
Medical College Hospital), 1 bag → **Post request**. ✔ It posts. Then the same again → ✔ the box **"This may already be
posted"** → tap **"No, post mine"** (now there are two B+ requests).
❌ A message that this month's request limit is reached: tell Claude (the count starts again on the 1st of the month).

**C. The same warning for a second person, and the public page** (a second Google account: a helper's, or a second
Chrome profile)
1. Sign in with the second account → **Need blood** → the same **B+** at the same hospital → **Post request**.
   ✔ The box opens → tap **"Yes, open that request"**. Because it is someone else's request, the **public page** opens
   (the address ends in `/r/` and a short code): group, bags, the hospital, "needed by" — **no names, no phone numbers**.

**D. Merging two requests (the team account = super-admin, which can do what volunteers do)**
1. On the computer (team account) → **Volunteer** tab → **Open requests** → tap one of the two B+ requests.
2. ✔ A section **"Possibly the same patient"** shows the other B+ request: _"Posted 3 min ago"_, the family's first name
   and how many bags are arranged. (Without a hospital, two requests count as "possibly the same" only in the **same
   thana**.)
3. Tap **"Move its donors here and close it"** → ✔ a box **"Merge these requests?"** → **Merge**.
   ✔ A short message **"Requests merged."** and the section disappears.
4. On the computer: **Requests** tab → open the request that was **closed**.
   ✔ A note: **"Joined with another request for the same patient. Donors who said yes now help there."** with a button
   **"Open that request"** that opens the one that stayed open. If a donor had said **yes** to the closed request,
   ✔ that donor is still listed there, with the number you were shown, until the usual time runs out.
5. ✔ The account that posted the requests gets a notification: **"Another request for your patient was joined to
   yours"** (if both requests were posted by the same account, only this one).
6. On the computer: **Admin** tab → **Audit log** ✔ a row **"Requests merged"** with who did it and when.
7. Close the remaining B+ requests (**"No longer needed"** → **Confirm**).

**E. Switch it off** — **T3** with `"enabled": false` and the reason `"QA finished"`.

💬 Write: **"duplicate check done"**, or what looked wrong (a photo helps; never one that shows a phone number).

---

### 👉 19. Sharing a request, and "I can help" from a link (was 20)
⏱ 30 minutes · 🧰 computer + a phone + a second Google account

**Why:** a family can **share** their request (WhatsApp, Facebook, Messenger…) as a picture plus a short text with a
link. Anyone who opens the link sees the request (no names, no phone numbers) and can tap **"I can help"** — even someone
the app never alerted. They can also **report** a link that looks fake.
_Claude checked on 10 Dec:_ the share screen, the link-preview tags, "No matching donor" and "All bags arranged" /
closed.

**A. Two switches (5 minutes, once)**
1. **Cloudinary safety switch** (stops strangers from using our free picture credits): open
   **https://console.cloudinary.com** → sign in with **Google** (team Gmail) → the **gear ⚙ Settings** (bottom left) →
   **Security** → find **"Strict transformations"** → switch it **on** (Enabled) → **Save** at the bottom. (Change
   nothing else.)
2. **The feature switch** — **T3** with:
   ```
   {"feature": "sharedLinks", "enabled": true, "reason": "QA on the test website"}
   ```
   ✔ The list with `"sharedLinks": true`.

**B. Share your request (computer, signed in on staging.udvasito.com)**
1. **Need blood** → post a request (any group, a hospital, 1 bag) → it opens (**Your request**).
   ✔ Under "All bags arranged — close request" there is a new button **"Share request"**.
2. Tap it → **"Share your request"** opens.
   ✔ The text and the link are there at once; after a few seconds a **picture** appears: a red band with the logo, the
   blood group, the bags, the hospital, "Needed by …" and a short link — **no name, no phone number**.
   ❌ "The picture couldn't be made…": tell Claude (the text and the link must still work).
3. ✔ The box **"Text to share"** reads like _"URGENT: 1 bag B+ Whole blood needed at …, … by …. If you can donate, tap:
   https://staging.udvasito.com/r/…"_. You can type in it.
4. Switch **"Add my number to the shared text"** on ✔ a line _"Contact: 01…"_ appears (your own number). Off again
   ✔ it goes away.
5. **Copy link** ✔ "Copied". **Copy text** ✔ "Copied" (paste it into Notepad to see it). **Share** ✔ the Windows share
   box opens (or "Copied" on a browser without one).
6. Switch to **বাংলা** ✔ the text and the picture are in Bangla.

**C. The link, as other people see it**
1. Paste the copied link into **WhatsApp or Messenger** (a chat with yourself) ✔ after a moment a **preview** shows the
   picture and a title like _"B+ Whole blood needed · Chattogram Medical College Hospital"_. (WhatsApp remembers
   previews: if you pasted the link before the picture appeared, try a new request.)
   **Without a phone:** in PowerShell, `curl.exe -s https://staging.udvasito.com/r/<the code after /r/> | findstr "og:"`
   ✔ prints lines with `og:title`, `og:description` and `og:image`.
2. Open the link in an **Incognito window** (**Ctrl + Shift + N**, signed out) ✔ the request page with **"I can help"**
   and **"Report a problem"**. Tap **"I can help"** ✔ the welcome / sign-in pages come first (that is right).

**D. "I can help" from a link (second account)**
1. Sign in with the second account → open the link → **"I can help"**.
   - If that account is **not a donor yet**: ✔ "Become a donor" opens with the request's **blood group already chosen**
     → finish the steps → ✔ you come back to the "I can help" page by yourself.
2. ✔ The request card and the button **"I can help"** → tap it → the same box as an alert: tick the self-check, choose
   how to call → **Confirm** ✔ the request opens (as under **Requests for you**), as if you had been alerted.
3. On the computer (the family's account) → **Your request** ✔ the helper is listed under **"Help is on the way"**.
4. Open the link again with the second account → **"I can help"** ✔ it goes straight to the same request (no second
   answer). Open the link with the **family's own** account ✔ a **"Your request"** button instead of "I can help" and
   "Report a problem" (nobody helps or reports their own request).
5. A request posted with blood group **"Not sure"** ✔ its link page has **no "I can help"** (no donor can match until the
   family knows the group). "Report a problem" is still there.

**E. "Report a problem" from a link (second account)**
1. On the link page → **"Report a problem"** → **"Fake request"** → **Send** ✔ "Thank you. Our team will review this
   quickly." and you are back on the link page.
2. On the computer (team account) → **Admin** → **Moderation** ✔ the report is there.

**F. On the phone** — repeat B2–B5 in the test app ✔ **Share** opens Android's share list (WhatsApp, Messenger…).

**G. Switch it off** — **T3** with `"enabled": false` and the reason `"QA finished"`. (Leave the Cloudinary switch on.)
Close the test requests.

💬 Write: **"sharing check done"**, or what looked wrong.

---

### 👉 20. Campus drives with a QR code (was 21)
⏱ 25 minutes · 🧰 computer (team account) + a helper's phone with a Google account that has **never** signed up on the
test website

**Why:** at a university stall, a volunteer shows a **QR code**. Students scan it, sign up as donors, and every sign-up
is **counted for that drive**. Only brand-new sign-ups count, so an account that already signed up won't change the
number.
_Claude checked on 10 Dec:_ starting, editing, ending and reopening a drive, and the audit rows.

**A. Switch it on** — **T3** with:
```
{"feature": "campaignStats", "enabled": true, "reason": "QA on the test website"}
```
✔ The list with `"campaignStats": true`.

**B. Reopen the test drive (computer)** — **Admin** → **Admin tools** → **Campus drives** → **TEST-DEC** → **Reopen
drive**.

**C. The QR file (computer)** — **Download QR code** ✔ a file **udvasito-test-dec.svg** is saved → double-click it (it
opens in Chrome or Edge) ✔ the same QR code, big and sharp. This is the kind of file you print on posters.

**D. Scan and sign up (the helper's phone + the computer side by side)**
1. Keep the drive's page open on the computer. On the helper's phone, open the **camera** (or Google Lens) and point it
   at the QR code on the screen ✔ a link **staging.udvasito.com/?c=TEST-DEC** appears → tap it.
2. On the phone: sign in with the **new** Google account → finish the sign-up (18+ date of birth, consent, profile).
3. On the computer ✔ **"1 signed up"** appears by itself, without reloading (it can take a few seconds).
4. Sign out on the phone and sign in again ✔ still **1** (one person counts once).

**E. As a volunteer (POCO, helper 1 is a volunteer since step 14)** — the **Volunteer** tab ✔ a row **"Campus
drives"** under "Verify someone in person" → only the **open** drives, without "New drive", "Edit drive" or "End
drive".

**F. End the test drive, then switch it off** — first **End drive** on TEST-DEC (an open drive keeps counting even while
the switch is off). Then **T3** with `"enabled": false` and the reason `"QA finished"` ✔ the "Campus drives" rows
disappear.

💬 Write: **"drives check done"**, or what looked wrong.

---

### 👉 21. A volunteer posts for a family (was 23)
⏱ 25 minutes · 🧰 computer (team account) + POCO (helper 1, number already checked in step 13 B3) · after steps 6 and 10

**Why:** many families ask for blood in a public Facebook or WhatsApp post and never open the app. A volunteer can copy
that post into **"Post for a family"**: the form fills itself, the volunteer checks it and posts it, and donors are
alerted as usual. Donors who agree call the **family's** number from the post. Every view says **"Posted by a volunteer
from a public post"**. When the family later verifies that number in the app, their Home page offers **"This is my
request"**. Ask helper 1 before you use their number; it stays on the test server.
_Claude checked on 10 Dec:_ the page and its first message.

**A. Switch it on** — **T3** with:
```
{"feature": "volunteerPost", "enabled": true, "reason": "QA on the test website"}
```
✔ The list with `"volunteerPost": true`.

**B. Post for a family (computer, staging.udvasito.com, team account)**
1. **Volunteer** tab ✔ a new row **"Post for a family"** (a clipboard icon), between "Verify someone in person" and
   "Campus drives" → tap it.
2. ✔ The page **"Post for a family"**: one sentence about pasting a family's public post, one large box **"The family's
   public post"** with _"Only use posts the family made public."_ under it, and **no microphone** button.
3. Scroll down and tap **"Post request"** straight away ✔ a red message: _Paste the family's post and tap "Fill the form
   for me" first._ Nothing is posted.
4. Click in the box and type a made-up post with **helper 1's number** in it, for example:
   `Urgent! O+ blood needed, 1 bag, Chattogram Medical College Hospital, Panchlaish, today evening. Call 01…`
   (helper 1's 11 digits at the end) → **"Fill the form for me"**.
5. ✔ The form below fills in: **O+**, **1** bag, the place, the time. ✔ The **Contact number** box has helper 1's number,
   and under it: _"The family's number from the post. Donors who agree to help will call it. …"_. If something was not
   filled in, fill it by hand (normal for a short post).
6. **"Post request"** (if _"This may already be posted"_ appears, tap **"No, post mine"**) ✔ the request page opens and,
   under the blood group, a small grey line with an ⓘ icon: **"Posted by a volunteer from a public post"**.
7. **Volunteer** tab → the board ✔ the O+ request has the same grey line.
8. Switch to **বাংলা** ✔ the page title is **"পরিবারের পক্ষে পোস্ট করুন"** and the line is **"স্বেচ্ছাসেবক কর্তৃক একটি
   প্রকাশ্য পোস্ট থেকে প্রকাশিত"**. Switch back to English.

**C. The family takes it over (POCO, helper 1's account)**
1. Open the test app → **Home** ✔ a card **"A volunteer posted a request with your number"**, with _"If it is your
   family's request, make it yours …"_, a line with **O+** and the hospital's name, and a button **"This is my
   request"**.
2. Tap **"This is my request"** ✔ **"The request is yours now."** and the request's page opens — now as helper 1's own
   request, still with the grey line.
3. Go back to **Home** ✔ the card is gone (a request is taken over once).
4. **Requests** tab ✔ the O+ request is in helper 1's own list.

**D. Who must NOT see the card** — on the computer (team account) → **Home** ✔ no "A volunteer posted …" card (the post
has helper 1's number, not the team's).

**E. The share link (needs the `sharedLinks` switch from step 19 A2; switch it on the same way if it is off)** — on the
POCO, on the request page → **Share** → copy the link → send it to yourself → open it on the computer in a **private
window** (**Ctrl + Shift + N**) ✔ the public page also shows **"Posted by a volunteer from a public post"**, and **no
phone number**.

**F. The record (computer)** — **Admin** tab → **Audit log** ✔ a row **"Family took over a volunteer's post"**.

**G. Optional, with the Redmi (an O+ donor from step 13)** — the Redmi gets the alert → open it ✔ the grey line on the
alert. Tap **"I can help"** before C ✔ the contact card says **"The family (from the post)"** and the number is helper
1's; after C the card shows helper 1's first name instead.

**H. Tidy up and switch it off** — on the POCO, close the test request (**"No longer needed"** → **Confirm**). Then **T3**
with `"enabled": false` and the reason `"QA finished"` ✔ the **"Post for a family"** row disappears (and switch
`sharedLinks` off too, if you switched it on for E).

💬 Write: **"family post check done"**, or what looked wrong.

---

### 👉 22. Hospital slip photos and "Slip checks" (was 24)
⏱ 25 minutes · 🧰 computer (team account) + POCO (helper 1) + a sheet of paper · after step 10

**Why:** a family can add a photo of the hospital's blood request slip. A volunteer looks at the photo inside the app
(never as a link anyone could open) and taps **"Looks genuine — verify"**; the request then shows a **"Hospital slip
verified"** badge. If the photo is not clear, the volunteer taps **"Can't verify"** and writes why. The photo is deleted
a few days after the request closes.
**Never use a real patient's slip.** Write on a sheet of paper: `TEST SLIP — UDVASITO — O+ 1 bag` and use a photo of
that. Claude could not check this one (it needs a real camera), so all of it is yours.

**A. Switch it on** — **T3** with:
```
{"feature": "slips", "enabled": true, "reason": "QA on the test website"}
```
✔ The list with `"slips": true`.

**B. The family adds the photo (POCO, Chrome → staging.udvasito.com, helper 1's account)**
1. Post a test request (any blood group, 1 bag) from the **Requests** tab, or use an open one of helper 1's.
2. On the request's page, under **"No donors yet"** (if it shows) ✔ a box **"Attach hospital slip (gets a "verified"
   badge)"** with _"Only volunteers see the photo. It is deleted after the request closes."_ and one button **"Choose a
   photo"** (the app also has **"Take a photo"**).
3. **"Choose a photo"** ✔ Chrome offers **Camera** or **Files** → **Camera** → photograph the TEST SLIP paper → ✔.
4. ✔ After a few seconds: **"Slip sent — a volunteer will check it."** and the buttons are gone.
   (Without internet ✔ _"The slip was not sent. Please try again."_ — try it in airplane mode if you like.)

**C. The volunteer checks it (computer, team account)**
1. **Volunteer** tab ✔ on the board the request has a small chip **"Slip to check"**, and below the board a row **"Slip
   checks"** with the number **1** → tap it.
2. ✔ The list shows the request: blood group, component, bags, the hospital, when it is needed and **when the photo
   came** — no name and no phone number. Tap it ✔ a grey box first, then the photo with **"UDVASITO — for verification
   only"** written across it, and a button **"Zoom in"**.
3. **"Zoom in"** ✔ the photo gets twice as big and you can scroll it sideways; the button now says **"Fit to screen"**.
   ✔ No download or share button, and the address does not change (the photo is never a link).
4. **"Can't verify"** ✔ a sheet asks for a reason, with _"The family sees this reason."_ Type
   `Test: the hospital stamp is not visible` → confirm ✔ **"Slip checked"** and **"No slips waiting."**
5. On the POCO ✔ **"A volunteer couldn't verify the slip: Test: the hospital stamp is not visible"**, with the two
   buttons again. Send the photo again (**"Choose a photo"**).
6. Computer → **Slip checks** ✔ the request is back → open it → **"Looks genuine — verify"** ✔ **"Slip checked"**.
7. On the POCO ✔ the slip box is gone and the request shows **"Hospital slip verified"**.
8. Switch to **বাংলা** ✔ the row says **"স্লিপ যাচাই"** and the watermark **"উদ্ভাসিত — শুধু যাচাইয়ের জন্য"**. Back to
   English.

**D. Nobody else sees the photo (2 minutes, PowerShell)** — paste this into PowerShell and press **Enter**:
`curl.exe -s -o NUL -w "%{http_code}" "https://outstanding-grasshopper-711.eu-west-1.convex.site/slip/anything"`
✔ It prints `401` (not signed in → no photo).

**E. The record (computer)** — **Admin** → **Audit log** ✔ rows **"Slip photo viewed"** (each time you opened it) and
**"Slip checked"** (twice).

**F. In the test app (POCO)** — a new test request → **"Take a photo"** → the first time Android asks for the camera:
**"Don't allow"** ✔ the gallery opens instead (nothing breaks) → pick a photo of the TEST SLIP paper ✔ **"Slip sent — a
volunteer will check it."**

**G. Tidy up and switch it off** — on the POCO close the test requests (**"No longer needed"** → **Confirm**); the photos
are deleted automatically within 7 days. Then **T3** with `"enabled": false` and `"QA finished"` ✔ the **"Slip checks"**
row and the slip box disappear.

💬 Write: **"slip check done"**, or what looked wrong (cover any phone number).

---

### 👉 23. "Request again" (was 25)
⏱ 15 minutes · 🧰 computer (team account) + POCO (helper 1) · after step 6

**Why:** a family whose patient needs blood again (thalassaemia, dialysis, a second operation) does not have to type
everything again. A **closed** request of their own has **"Request again"**: it opens **"Request blood"** filled with the
same details. The contact is always their own number, and **"When is it needed?"** is empty.
_Claude checked on 10 Dec:_ most of it with the team account.

**A. Switch it on** — **T3** with:
```
{"feature": "repeatRequest", "enabled": true, "reason": "QA on the test website"}
```
✔ The list with `"repeatRequest": true`.

**B. "Fill the form for me" keeps the copy (computer)** — **Requests** tab → **"Closed"** → **"Request again"** on any
closed request ✔ a filled form. In the paste box at the top type `Need A+ blood 3 bags at Chevron today` → **"Fill the
form for me"** ✔ the blood group, the bags and the hospital stay as they were; only **"When is it needed?"** gets filled.
Go back without posting.

**C. Someone else gets an empty form** — on the POCO → **Requests** → **"Closed"** → **"Request again"** on one of helper
1's closed requests → copy the address (it ends with `/request/new?repeat=` and a code; in the app use Chrome →
staging.udvasito.com for this) → send it to yourself → open it on the computer (team account) ✔ **"Request blood"**
opens **empty**: the team account cannot copy someone else's request. Go back without posting.

**D. Switch it off** — **T3** with `"enabled": false` and `"QA finished"` ✔ the **"Request again"** buttons disappear.

💬 Write: **"request again check done"**, or what looked wrong.

---

### 👉 24. "Edit profile" (was 28)
⏱ 10 minutes · 🧰 a helper's test account (not yours) · after step 8

**Why:** **Settings** has a **Profile** box (name, date of birth, mobile number, verified or not). With the switch on,
**"Edit profile"** lets you change the name and the number. A new number has to be verified again; the date of birth
can never be changed. Use a helper's account: changing the number makes it "not verified".
_Claude checked on 10 Dec:_ looking and changing the name.

**A. Switch it on** — **T3** with:
```
{"feature": "editProfile", "enabled": true, "reason": "QA on the test website"}
```
✔ The list with `"editProfile": true`.

**B. A new number (only with a helper who agrees to verify again)**
1. **More** → **Settings** → **Edit profile** → change the **Mobile number** to the helper's second SIM (or any number
   they own) → **Save** ✔ **"Profile saved."** and **"Phone not yet verified"** with **Verify**.
2. If the helper is a donor: **Donate** tab ✔ **"Verify your number to start receiving requests."**
3. Tap **Verify** and verify the usual way (Telegram from step 8, or in person) ✔ **"Number verified"** again. Or change
   it back to the old number and verify that one.

**C. Switch it off** — **T3** with `"enabled": false` and `"QA finished"` ✔ **"Edit profile"** is gone; the Profile box
stays.

💬 Write: **"edit profile check done"**, or what looked wrong.

---

### 👉 25. The "Get the app" card (was 34)
⏱ 10 minutes · 🧰 computer + an Android phone (+ an iPhone if you can borrow one)

**Why:** at the bottom of **Home** on the **website** (not in the app), a small card **"Get the UDVASITO app"** suggests
the one install that fits the browser:
- **iPhone / iPad:** "On iPhone, alerts work only after you add UDVASITO to your Home Screen (Share → Add to Home Screen)."
- **Android phone (Chrome), once the app's download link is set:** "Blood-request alerts reach you most reliably in the
  Android app." with **Download for Android**.
- **Computer (Chrome or Edge):** "Install UDVASITO to open it in one tap, like an app." with **Install the web app**.
- Anything else, or inside the installed app: no card. **Not now** hides it in that browser for good.
_Claude checked on 10 Dec:_ the card on the computer and "Not now".

**A. Switch it on** — **T3** with:
```
{"feature": "installPrompts", "enabled": true, "reason": "QA on the test website"}
```

**B. Computer** — **staging.udvasito.com** in **Chrome**, signed in, **Home**, scroll to the bottom ✔ the card with
**Install the web app**. Press it ✔ Chrome's own install box → **Cancel** (or **Install**; then the installed window
✔ has no card). (No card at all? Chrome offers this only when UDVASITO is not installed yet in that Chrome profile.)

**C. Android phone** — **staging.udvasito.com** in **Chrome** on the phone (not the app), signed in, **Home** → bottom
✔ if the download link is set: **Download for Android**; if not: the "Install UDVASITO …" card (or no card). The
**UDVASITO app** itself ✔ never shows this card.

**D. iPhone (optional)** — Safari → staging.udvasito.com → sign in → **Home** → bottom ✔ the "Add to Home Screen" card.

**E. Switch it off** — **T3** with `"enabled": false` and `"QA finished"`.

💬 Write: **"install card check done"**, or what looked wrong.

---

### 👉 26. "Learn about donating" and "Dengue & platelets" (was 41)
⏱ 10 minutes · 🧰 computer

**Why:** two pages that explain blood donation and dengue, in English and Bangla. They are **drafts until the doctor has
read them** (step 11): the real website hides them until then, even with the switch on. Claude checked the pages; left
for you are the links that appear only after signing in.

**A. Switch it on** — **T3** with:
```
{"feature": "learnPages", "enabled": true, "reason": "QA on the test website"}
```

**B. The links** — **staging.udvasito.com**, signed in:
1. **Home**, at the very bottom ✔ **Learn about donating** and **Dengue & platelets** → each opens its page.
2. **More** ✔ the same two names as rows.
3. **Request blood now** → in **Request details** choose **Platelets** ✔ a link **Dengue & platelets** appears below the
   choice. Choose **Whole blood** again ✔ the link goes away.
4. Sign out → the first page ✔ **"Dengue patient? Read when platelets help"** → the dengue page → **Ask for platelets**
   ✔ it asks you to sign in (correct).
5. Switch to **বাংলা** ✔ both pages are in Bangla.

**C. Switch it off** — **T3** with `"enabled": false` and `"QA finished"`.

💬 Write: **"learn pages check done"**.

---

### 👉 27. "Can I donate?" (was 43)
⏱ 15 minutes · 🧰 computer

**Why:** people type a question about giving blood and get the answer from our own list of questions (the FAQ), word for
word. If the question names an illness, the page says "ask a doctor or the blood bank". For now it works **without
AI**: the search runs on the phone and the question goes nowhere.

**A. Switches (4 minutes) — all of it before typing a question**
1. **T3** with this, then **T3** again with the second text:
   ```
   {"feature": "faqUi", "enabled": true, "reason": "QA on the test website"}
   ```
   ```
   {"feature": "assistant", "enabled": true, "reason": "QA on the test website"}
   ```
2. **staging.udvasito.com**, signed in → **Admin** → **Admin tools** → **AI controls** → the row **"Can I donate?" — finds
   the FAQ answer for a question** → switch it **off** ✔ "Off — the app uses the non-AI version". Leave it off until
   Claude says the new privacy notice is in force. (The dashboard then says "AI is off: …". That is correct.)

**B. Put the prepared questions in (5 minutes)**
1. **Admin** → **Admin tools** → **FAQ** → **Add 38 prepared questions** ✔ "Prepared questions added to Drafts." and 38
   drafts.
2. Open three of them, for example **tattoo**, **age** and **platelets** → **Approve**.
   ⚠ On the test website only. On the real one you approve a question **after the doctor has read it**.

**C. Ask (5 minutes)**
1. **More** → **Can I donate?** ✔ a blue note on top, the question box, and your three questions below.
2. Type `tattoo` → **Ask** ✔ the tattoo answer, with "This is general guidance, not medical advice."
3. Type `I have thalassemia, can I give blood?` ✔ a yellow box: ask a doctor or the blood bank.
4. Type `football` ✔ "I couldn't find that in our FAQ…".
5. Switch to **বাংলা** → type `ট্যাটু` ✔ the Bangla answer.

**D. Switch both off** — the two texts of A1 with `"enabled": false` and `"QA finished"`.

💬 Write: **"assistant check done"**, or what looked wrong.

---

### ⏰ 28. "Helpful reminders" — the real check (was 27), on 28–30 Dec
⏱ 10 minutes · 🧰 POCO (helper 1) · after step 4

**Why:** a donor who chose **"Available"** gets **"Still available to donate?"** when they have not touched their status
for a while (90 days normally; 30 days for the test, from step 4), and **"You can donate again from today"** on the day
their rest after a donation ends. Reminders are sent by the daily 03:00 job and never arrive during the night's quiet
hours. 30 days after helper 1 became a donor or last chose a status is about **28–30 Dec**.

1. On the POCO, **Donate** tab ✔ a box **"Still available to donate?"** with **"If something has changed, choose “Paused”
   or “Not available” above."** and a button **"Yes, still available"**.
   ❌ No box yet: try again the next day. Still nothing on 31 Dec: tell Claude.
2. The same day, in the morning (after the night's quiet hours) ✔ the POCO gets the notification **"Still available to
   donate?"** — **"Tap to confirm in one second."** → tap it ✔ the **Donate** tab opens.
3. Before you answer, switch to **বাংলা** ✔ **"এখনো রক্ত দিতে প্রস্তুত?"** and the button **"হ্যাঁ, এখনো প্রস্তুত"**. Back
   to English.
4. Tap **"Yes, still available"** ✔ **"Thanks for confirming."** and the box disappears.
5. Tidy up on the **test** dashboard: **T2** with **admin/ops** → **setSetting**:
   ```
   {"key": "availabilityNudgeDays", "value": 90, "reason": "QA finished"}
   ```
   and **T3** with `{"feature": "reminders", "enabled": false, "reason": "QA finished"}`.

💬 Write: **"reminders check done"**, or what looked wrong.

---

### 👉 29. "Donation history" (was 26) — after step 28
⏱ 15 minutes · 🧰 computer (team account) + POCO (helper 1, a donor)

**Why:** a donor sees every donation they confirmed — the day, the hospital, the blood group and type — with the total,
four badges (1st, 5th, 10th and 25th donation) and the date they can donate again. It is in the **Donate** tab →
**"Donation history"**.
⚠ Do this **after** every other check that needs helper 1 as a donor: answering "Yes, donated" puts helper 1's
**test** account on rest (no alerts) for some months, exactly as after a real donation. Nothing changes in real life or
on the real website.
_Claude checked on 10 Dec:_ the page before any donation.

**A. Switch it on** — **T3** with:
```
{"feature": "donorHistory", "enabled": true, "reason": "QA on the test website"}
```
✔ The list with `"donorHistory": true`.

**B. A donation to confirm**
1. Computer (team account): **Requests** tab → **"Request blood"** → helper 1's blood group, **1** bag, a hospital in
   helper 1's thana, **"When is it needed?"** today → post it.
2. POCO: ✔ the alert arrives (a notification, or **"Requests for you"** in the **Donate** tab — wait up to a minute) →
   open it → **"I can help"** → tick **"I feel well today, weigh at least 50 kg…"** → **"Confirm"** ✔ **"You're
   confirmed. Please contact the family now."**
3. POCO, in **Chrome** (staging.udvasito.com, helper 1's account): open the same request from **Donate** → **Requests
   for you**. The address ends with `/alerts/` and a long code. Change `alerts` to `confirm` (keep the code) → **Enter**
   ✔ **"Did the donation happen?"** → **"Yes, donated"** ✔ **"Thank you — you've helped save a life."** (Normally this
   question comes by itself a day later; the address trick only saves the wait.)

**C. The history now (POCO)** — **Donate** tab → **"Donation history"**
1. ✔ **"1 confirmed donation"** at the top, with **"You can donate again from …"** (a date some months away).
2. ✔ **"First donation"** has a green tick and the word **"Earned"**; **"5 donations"** says **"4 more donations to
   go"**.
3. ✔ One donation: **today's date**, the **hospital** from B1, a red chip with the **blood group** and a chip **"Whole
   blood"**. ✔ No patient name and no phone number anywhere.
4. Switch to **বাংলা** ✔ **"রক্তদানের ইতিহাস"**, the badge **"অর্জিত"**, and Bangla digits (১, ৫ …). Back to English.

**D. Tidy up and switch it off** — computer: close the test request (**"No longer needed"** → **Confirm**). Then **T3**
with `"enabled": false` and `"QA finished"` ✔ the **"Donation history"** row disappears.

💬 Write: **"donation history check done"**, or what looked wrong.

---

### 👉 30. Install the website like an app, and its speed score (was 16)
⏱ 10 minutes · 🧰 computer (Chrome)

**Why:** to see that the website installs like an app, and to measure its speed and accessibility with Google's own
tool (Lighthouse). Claude checked the pages and GitHub's checks; Lighthouse is not installed for Claude.

**A. Install it like an app** — at the right end of Chrome's address bar, click the small **install icon** (a screen
with a down arrow) → **Install** ✔ UDVASITO opens in its own window with the red drop icon.

**B. The score**
1. Chrome menu **⋮** → **New Incognito window** (add-ons change the score) → **https://staging.udvasito.com**.
2. Press **F12** → at the top of the panel that opens, click **»** → **Lighthouse**.
3. **Mode:** Navigation · **Device:** Mobile · tick **Performance**, **Accessibility**, **Best practices** → **Analyze page
   load**. Wait about 30 seconds.
4. What you should see: **Accessibility 100**, **Best practices 90+**, **Performance about 60–75**, **Largest
   Contentful Paint about 4–5 s**. (The documents ask for 3 s; why a website built like ours can't reach that on
   Lighthouse's slow test network is in **Q-075**, `docs/questions.md`.) Run it twice: the numbers move by ±10.

💬 Write the two results, for example: **"Lighthouse: 100 / 92 / 68, LCP 4.4 s"**.

---

# PART 5 — Before the judges

### 👉 31. Volunteers, the first campus drive, social pages
⏱ spread over several days · 🧰 your private page [Jobs with people](https://claude.ai/artifact/PJT9GL12qaHMyQ63Tw2L6v)

1. Open [Jobs with people](https://claude.ai/artifact/PJT9GL12qaHMyQ63Tw2L6v) → jobs **5 – 8** (volunteers, the blood
   club and the first campus drive, the social pages, the launch post).
2. For each job: copy the message, send it, and set its **Status** there.
3. **The first campus drive** happens on the **real** website. Its feature is still off there: after your step 20,
   Claude gives you the one text to switch it on (**T2** on the real dashboard). Then **Admin** → **Admin tools** →
   **Campus drives** → **New drive** (name, institution, a short code like `CU-SCI-JAN`) → **Download QR code** → put
   it on the [campus poster](https://claude.ai/artifact/KCjsxLhBn8en1gA8JAWRZq) (Claude can do that when you send the
   file). Print the poster only then: the code opens the real website.

💬 Write what is done, for example **"volunteer message sent to the blood club"**.

---

### 👉 32. Screen reader, big text, and the usability test (was 18)
⏱ 30 minutes + the usability test · 🧰 POCO + a second phone; 5 people who have never seen the app

1. **TalkBack** (Android's screen reader): **Settings** → **Accessibility** → **TalkBack** → on. Post a request and, on a
   second phone, accept it — using only TalkBack (swipe right to move, double-tap to press). ✔ Every button says what it
   does; nothing is skipped. Turn TalkBack off: hold **both volume keys** for 3 seconds.
2. **Text at 200 %:** **Settings** → **Display** → **Font size** → largest, and **Display size** → largest. Open **Home**,
   **Request blood now** and an alert. ✔ No button is cut off; every word can be read. Then set both back.
3. **The usability test** (5 first-timers, a stopwatch): everything is in `docs/usability-test.md` — the script, the task
   card and the results table — and jobs **9 and 10** on
   [Jobs with people](https://claude.ai/artifact/PJT9GL12qaHMyQ63Tw2L6v).

💬 Write: **"TalkBack OK, 200 % OK"** (or what broke) and paste the results table when the test is done.

---

### 👉 33. Rehearse for the judges (was 42)
⏱ half a day · 🧰 the computer, the three phones, the two helpers, a printer

1. Read `docs/walkthrough-script.md` once: what you say and what you press, minute by minute.
2. Open the [slides](https://claude.ai/artifact/Hk1a5RTss8yD4bxcnhmzng) and read the notes under each slide (English and
   Bangla). On the slide **"Now the real platform"** you stop, show the app, and then come back for the last three. Your
   own name is on the first slide: change it there if you want it written differently.
3. Print the [practice cards](https://claude.ai/artifact/KCjsxLhBn8en1gA8JAWRZq): the two card pages on one sheet, **both
   sides**, "flip on long edge". Cut them. Write the practice ID and the PIN **by hand**. Never type a PIN anywhere.
4. Do section 2 of the script ("The day before"). It starts with **"Practice area enabled"** on the **real** website
   (**Admin** → **Admin tools** → **Practice area**): it is off there until you switch it on.
5. Rehearse twice. Record the second one with a phone: that is the backup video.
6. Look in the contest rules: must every person who registered be named on the slides or the form?

💬 Write: **"rehearsal done"** and what felt slow or unclear.

---

## ⏳ Later / optional

### ⏳ L1. Optional, 1 minute: add the new settings rows to the test server (was 11)
Nothing breaks without it: the app uses the same values by default. Claude isn't allowed to run it (the word `--prod`
in it). If you want it: **T4** with
```
! npm run seed:settings -- --prod
```

### ⏳ L2. Optional tidy-up
Claude made a stray file by mistake at `E:\GIT\Git\check.log` and wasn't allowed to delete it. You can: open File
Explorer → go to `E:\GIT\Git` → right-click **check.log** → **Delete**.

---

## ❓ Questions waiting for you
See `docs/questions.md` — Claude writes each question with a recommended answer. You said "do the recommendations", so
Claude follows them unless the answer changes copy, a rule, a dependency or privacy. Those wait for you:
- ❓ **Q-095** — "My requests" → **Active** says "You haven't requested blood…" even when the person has closed requests.
  Claude suggests a new line "No active requests." / "কোনো চলমান অনুরোধ নেই।" (a copy change, so it waits for your yes).
  Say **"Q-095 yes"** or what you prefer.
- ❓ **Q-093** — e-mail copies of alerts: you install one package (`nodemailer`) and make a Gmail App Password; Claude
  explains the steps when you say "start Q-093".
- ❓ **Q-091** — importing / exporting donors: three points only you can decide (they touch phone numbers).
- ❓ **Q-027** — how long the daily backups are kept (the privacy notice needs it). Not urgent: no backups exist yet.
- ❓ **Q-016** — when a volunteer says "It doesn't match", should the person see a short message? Claude suggests yes.
- ❓ **Q-105** — GitHub's check shows a red "Dependency audit" since a warning published on 21 Dec about `plist`, a file
  reader inside Expo's build tools used only for iPhone projects (never in the app people install). Claude suggests
  waiting for Expo's fix (Dependabot will offer it) and leaving the check red until then. Nothing to do unless you
  prefer otherwise.
- ❓ **The real app on GitHub** — Claude asks you once before publishing the real Android app on GitHub (public), so the
  **Download app** button on udvasito.com can offer it.
- ⏳ Waiting on other people: **Q-097** and the AI line of **Q-101** (the law teacher, for the next version of the privacy
  notice: the live trip and the AI line); the donation rules, the FAQ and the learn and dengue pages (the doctor, step 11).

---

## Good to know
- **Two websites:** `udvasito.com` is the **real** one (real people, real data, nothing to test there).
  `staging.udvasito.com` is the **test** one (try anything). The test app on the phones talks to the test website.
- **How to run a command yourself:** in VS Code (or Windows Terminal) open the folder `E:\ROUGH CODING\Udvasito new`,
  type the command and press **Enter**. Inside Claude Code use **T4** (the `!`), then Claude sees the output too.
- **Google sign-in:** after step 2 any Google account can sign in. Before it, only the accounts on the test-user list
  (Google Cloud → **Google Auth Platform** → **Audience** → **Test users**).
- **Google security checks** ("Is it you?", phone codes) are always yours — Claude is not allowed to do them.

## Glossary (short)
- **Convex** = our database + server (free). Two of them: test (`outstanding-grasshopper-711`) and real
  (`striped-starling-176`).
- **Cloudflare** = puts the websites online (udvasito.com and staging.udvasito.com) and runs their "address book" (DNS)
  (free).
- **Worker** = Cloudflare's name for one website it runs. Ours: `udvasito-web` (real) and `udvasito-web-staging` (test).
- **Namecheap** = where the name udvasito.com is registered (the only thing we pay for, once a year).
- **Expo / EAS** = builds the Android app file (APK) (free, 15 builds a month).
- **Staging** = our private test copy (staging.udvasito.com). **Production** = the real app people use (udvasito.com).
- **Feature switch** = an on/off switch for one new feature (**T3**). Off = invisible.
- **PR (pull request)** = a proposed change to the code. Claude never merges one before it has been reviewed and fixed.
