# Usability test (G4) — protocol and results

**Status:** ⬜ not run yet. **Phase:** P6 (roadmap §3 "P6", vision G4, specs §7.9 step 1). **Run by:** the developer (facilitator)
with one helper (note-taker). **Planned:** Day 14, Mon 7 Dec 2026 (roadmap §5).

This file holds the protocol and the results. Fill in the results table only with what really happened in the test —
never estimated or invented times (CLAUDE.md rule 7).

---

## 1. What we measure

| # | Who | Starts when | Stops when | Target |
|---|---|---|---|---|
| **(a)** | **Returning user** — already signed in and onboarded | they tap **Request blood now** on Home | they tap **Post request** | ≤ 60 s, unaided, for **≥ 4 of 5** people |
| **(b)** | **First-timer** on a fresh phone or a fresh browser profile | they open the link `udvasito.com` (or the app icon) | their request shows **Searching for donors** | ≤ 2 min |

"Unaided" means the facilitator says nothing after reading the task card. If the person asks for help, answer
"Please do what you think is right", note the question, and mark the run **aided** (it does not count towards the
4 of 5).

## 2. The task card (print it; read it out once)

> **English:** Your cousin needs 2 bags of B+ at UDVASITO Practice Hospital tomorrow morning. Ask for blood.
>
> **বাংলা:** আপনার কাজিনের আগামীকাল সকালে UDVASITO Practice Hospital-এ ২ ব্যাগ B+ রক্ত দরকার। রক্তের জন্য অনুরোধ করুন।

This is the roadmap's card ("… at CMCH …") with the hospital changed: in the Practice area the hospital search shows
only the practice hospital, never real hospitals (practice and real data never meet). Finding it takes the same steps
as finding CMCH — type a few letters, tap the result (Q-074).

Give the card in the language the person is most comfortable with. Do not explain the app or point at buttons.

## 3. Who takes part

- **5 non-technical people** (vision G4): not on the team, not developers, have not seen the app. Mix of ages; at
  least 2 who use their phone mostly in Bangla.
- Each person agrees to take part, is 18 or older, and is told that this is a **practice** request: no real donor
  gets an alert and nobody will call them. No names in this file — use P1 … P5.
- Participants never type their own phone number. Practice accounts carry the real number of the phone they are used
  on (specs §1.9): onboarding asks for it, and the first-timer types the **test phone's** number from their slip.

## 4. Where we run it — the practice area, no special build (Q-074)

The test runs on the **live platform** in the **Practice area** (D-R4), on the normal app and website. A practice
request reaches only practice donors and never sends a real alert, so the test cannot disturb real donors, and the
times are measured on exactly what the public uses. There is no special "test build" and no timer on the screen: the
note-taker times every run with a phone stopwatch.

**Before the day (super-admin, about 15 minutes):**

1. Admin → Practice area: check that **Practice area** is **on**.
2. Create **5 practice accounts for the first-timer runs** (P-xx, one per person — a first-timer goes through
   onboarding, which happens once per account) and **1 practice account for the returning-user runs**. Write each
   Practice ID and PIN on a paper slip; the PIN is shown only once.
3. Sign in once with the returning-user account on the test phone and finish onboarding (name, date of birth and
   the test phone's number), so that each person starts from the Home screen. Turn the phone's language to Bangla or English as the person
   prefers.
4. For the first-timer runs: a phone with the app not installed (or uninstalled), or a browser in a private window
   with no saved data for `udvasito.com`. Each first-timer's slip has: their Practice ID, the PIN, the test phone's
   number, and "Practice sign-in is the small link under **Continue with Google**" — the one thing a real
   first-timer would not need.
5. Run the test **between 07:00 and 24:00** Bangladesh time. During quiet hours (00:00–07:00) donors get no alerts,
   which does not change the timings but makes the practice donor's side look broken.

**After each person:** Admin → Practice area → **Reset practice data** removes the practice requests, so the next
person starts clean. This matters: an account whose number is not verified may have only 1 open request, and any
account may post 5 a month — the reset frees both. The practice accounts stay.

**Known difference from real life:** a first-timer in the practice area signs in with a Practice ID and PIN, not with
Google. Typing an ID like P-01 and a 6-digit PIN takes about as long as picking a Google account, but write down any
trouble with this step separately so it is not counted against the request form.

## 5. Running one session (about 10 minutes per person)

1. Seat the person with the phone on the start screen: Home (returning user) or the browser start page / the app
   icon (first-timer).
2. Read the task card once, hand it over, say "Start when you are ready".
3. Note-taker starts the stopwatch at the start point in §1 and stops it at the stop point. Note every hesitation
   longer than about 5 seconds and where it happened (which screen, which field).
4. Do not help. If the person gives up after 3 minutes, stop and mark the run **not finished**.
5. Afterwards, ask three questions and write down the answers in the person's words:
   - "What was the hardest part?"
   - "Was anything unclear or in the wrong language?"
   - "Would you use this in a real emergency? Why / why not?"
6. Reset the practice data before the next person.

Each person does run (a). Run (b) is for the people with a fresh phone or browser profile — at least 3 of the 5.

## 6. Results

Fill in after the test. Times in seconds. "Aided" = asked for help or was helped.

| Person | Language | Device | (a) Need blood? → Post request (s) | Aided? | (b) Link → live request (s) | Aided? | Where they hesitated | Their words |
|---|---|---|---|---|---|---|---|---|
| P1 | | | | | | | | |
| P2 | | | | | | | | |
| P3 | | | | | | | | |
| P4 | | | | | | | | |
| P5 | | | | | | | | |

**Result (a):** ___ of 5 posted unaided in ≤ 60 s → target (≥ 4 of 5) **met / not met**.
**Result (b):** ___ of ___ first-timers had a live request in ≤ 2 min → **met / not met**.

## 7. What we changed because of the test

Each problem found becomes a GitHub issue (label `usability`, severity sev1–sev3). Copy or rule changes go through
`docs/questions.md` first (CLAUDE.md §3 "stop and ask").

| Problem seen | Issue | Fix | Re-tested? |
|---|---|---|---|
| | | | |
