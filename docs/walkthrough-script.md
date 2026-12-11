# Judging walkthrough: the script (DEP-07, PRD §2.3)

**Status:** draft 1, 11 Dec 2026 · ⬜ rehearsal 1 · ⬜ rehearsal 2 · ⬜ backup video
**Length:** Part 1 about 2 minutes, Part 2 under 3 minutes, questions after that.
**Who:** you present. Two helpers each hold one phone: one is the volunteer, one is the donor.

What the judges see is the live platform. Every number on the screen comes from real use, so this script has no numbers to
memorise: read them from the dashboard on the day. If a number is small, say it as it is.

Words in **"bold quotes"** are buttons and texts exactly as the app shows them. A test checks that they still exist
(`scripts/lib/walkthrough.test.ts`).

---

## 1. What you need

| Thing | Who holds it | Set up as |
|---|---|---|
| Computer with Chrome, connected to the projector | You | Signed in as the admin (real account), dashboard open |
| Phone A | The judge | Practice account with no donor group. Chrome or the app. Voice must work on it (try it at home) |
| Phone B | Helper 1, the volunteer | Practice account, role volunteer, on duty |
| Phone C | Helper 2, the donor | Practice account, role member, donor group **B+**, number verified, Android app with notifications on |
| Practice cards | On the table | Practice ID printed, PIN written by hand |
| Mobile data on all phones | Everyone | In case the venue Wi-Fi fails |
| Backup video | On the computer, not online | Recorded in rehearsal 2 |

The three phones need three different SIM cards, because **"Call"** really rings. Use numbers whose owners have agreed.

## 2. The day before (about 40 minutes)

On the computer, as the admin: **Admin** tab → **"Admin tools"** → **"Practice area"**.

1. Switch on **"Practice area enabled"**.
2. **"Practice hospital"** → choose the thana of the venue → paste the venue's point → **"Move to the venue"**. Do this even
   if the place is right: it also gives the hospital its short names for voice.
3. **"Create practice account"** three times, as in the table above. The PIN shows once. Write it on the card, then
   **"I have written it down"**. Never type a PIN into a document, a chat or the code.
4. On each phone: **"Sign in"** → **"Practice sign-in (for judges and training)"** → ID and PIN → agree → name, birth date and
   the number of *that* phone.
5. Phone C: become a donor (B+), verify the number, allow notifications, and check that it is available today.
6. Phone B: **"Volunteer"** tab → **"Become a volunteer"** → the area of the venue → **"Send application"**. A practice
   volunteer is approved at once. Then switch on **"I'm on duty"**.
7. Run Part 2 once. All five steps must work. If the time isn't marked **"AI suggested"**, the AI is off or its key is
   refused: look at **"AI controls"**. The step still works without it.
8. Back on the computer: **"Reset practice data"**. This also frees the donor's alerts for tomorrow.

**On the day, 15 minutes before:** phones above 50 % battery, sound on, screen lock off, **"I'm on duty"** on, dashboard open.

**Two limits that can spoil it:** a donor gets at most 3 alerts a day, and a person can post at most 5 requests a month.
Press **"Reset practice data"** between groups of judges and both start again. Alerts also pause from midnight to 7 in
the morning.

---

## 3. Part 1: the real platform (2 minutes)

| Time | Do | Say (English) | বলুন (বাংলা) |
|---|---|---|---|
| 0:00 | Show `udvasito.com` | "When someone needs blood, the family posts on Facebook, calls everyone they know, and waits. UDVASITO turns that into one request." | "কারও রক্ত লাগলে পরিবার ফেসবুকে পোস্ট দেয়, চেনা সবাইকে কল করে, আর অপেক্ষা করে। উদ্ভাসিত এই পুরো কাজটাকে একটি অনুরোধে নিয়ে আসে।" |
| 0:20 | Point at the four steps | "The right donors nearby are alerted in seconds. If nobody answers in 30 seconds, a volunteer steps in. A number is shown only after a donor says yes." | "কাছের উপযুক্ত রক্তদাতারা কয়েক সেকেন্ডে খবর পান। ৩০ সেকেন্ডে কেউ সাড়া না দিলে একজন স্বেচ্ছাসেবক এগিয়ে আসেন। রক্তদাতা রাজি হলেই কেবল নম্বর দেখা যায়।" |
| 0:40 | Open **"Dashboard"** | "These are real numbers from real use: donors by blood group, open requests, volunteers on duty, and how fast the first donor answers." Read two of them aloud. | "এগুলো আসল ব্যবহারের আসল সংখ্যা: গ্রুপ অনুযায়ী রক্তদাতা, খোলা অনুরোধ, ডিউটিতে থাকা স্বেচ্ছাসেবক, আর প্রথম সাড়া পেতে কত সময় লাগে।" দুটি সংখ্যা পড়ে শোনান। |
| 1:10 | Open **"Audit log"** | "Every time anyone sees a phone number, it is written here: who, when and why." | "কেউ কোনো ফোন নম্বর দেখলেই তা এখানে লেখা থাকে: কে, কখন, কেন।" |
| 1:25 | Open **"AI controls"** | "AI only helps to fill in the form. Names, numbers and illnesses are removed first, a person confirms every field, and AI never chooses the donor. If we switch it off, the app still works." | "AI শুধু ফর্ম পূরণে সাহায্য করে। আগে নাম, নম্বর ও রোগের তথ্য মুছে ফেলা হয়, প্রতিটি ঘর একজন মানুষ নিশ্চিত করেন, আর রক্তদাতা কে হবেন তা AI ঠিক করে না। AI বন্ধ থাকলেও অ্যাপ চলে।" |
| 1:45 | Hand phone A to the judge | "Now please try it yourself. This is the same live system, in a practice area, so no real donor is disturbed." | "এবার আপনি নিজে চেষ্টা করুন। এটা একই চালু সিস্টেম, শুধু অনুশীলন এলাকা, তাই কোনো আসল রক্তদাতাকে বিরক্ত করা হয় না।" |

## 4. Part 2: the judge tries it (under 3 minutes)

| Step | Who | What happens | Say |
|---|---|---|---|
| **1** (45 s) | Judge, phone A | **"Request blood now"** → **"Speak"** → says the sentence below → **"Fill the form for me"**. The blood group and the hospital fill in by the app's own rules; the time comes from AI and is marked **"AI suggested"**. The judge checks it → **"Post request"** | "Nobody said when. The AI understood that an operation is going on, so it suggests now. A person confirms it." |
| **2** (45 s) | Helper 1, phone B | Phone B is alerted. Nobody answers yet, so after 30 seconds the judge sees **"A volunteer can help you now"** with a number. The judge taps **"Call"** and phone B rings | "That is a real call to a real person, not a recording." |
| **3** (30 s) | Helper 2, phone C | The notification arrives on phone C. Show the screen to the judge, then tap it → **"I can help"** → tick the health line, leave **"Share numbers"** chosen → **"Confirm"** | "The donor sees the hospital and the time, but not the patient's name or number, until they say yes." |
| **4** (30 s) | Judge and helper 2 | Both phones now show the other's number and the line **"UDVASITO never asks for money. Never send money to anyone for blood."** The judge taps **"WhatsApp"** or **"Call"** | "The donor's number went to this one family and to nobody else, and the log you saw has just recorded it." |
| **5** (20 s) | You, computer | **"Practice area"** → the practice numbers show this request, apart from the real ones (they refresh every 5 minutes) | "Practice never mixes with the real numbers." |

**The same lines in Bangla:**
1. "কখন লাগবে তা কেউ বলেননি। অপারেশন চলছে শুনে AI ধরে নিয়েছে, এখনই লাগবে। একজন মানুষ সেটা দেখে নিশ্চিত করছেন।"
2. "এটা রেকর্ড করা কিছু নয়, একজন আসল মানুষের ফোনে আসল কল।"
3. "রক্তদাতা হাসপাতাল আর সময় দেখতে পান। রোগীর নাম বা নম্বর দেখেন রাজি হওয়ার পরে।"
4. "রক্তদাতার নম্বর শুধু এই একটি পরিবার পেল, আর কেউ নয়। একটু আগে যে লগ দেখলেন, সেখানে তা লেখা হয়ে গেছে।"
5. "অনুশীলনের অনুরোধ কখনো আসল সংখ্যার সঙ্গে মেশে না।"

**The sentence for step 1:**

> **বাংলা:** অনুশীলন হাসপাতালে আমার বোনের অপারেশন চলছে, বি পজিটিভ রক্ত লাগবে।
>
> **English:** My sister is in surgery at the practice hospital and needs B positive blood.

It is chosen on purpose. The app reads what it can with its own rules first and asks AI only for what is missing, so a
sentence with every detail in it ("now", "one bag") would never show the AI mark. Here only the time is missing. If AI
doesn't answer, the app asks for the time: the judge taps **"Now (urgent)"** and everything goes on as planned.
The AI part still has to be tried once with the new Gemini key (for_me.md 👉 37).

**Helper 2 waits.** In step 3 the donor must not answer before the judge has seen the volunteer's number in step 2. The alert
arrives within seconds, so helper 2 keeps the phone face down until you say "now the donor".

**Afterwards:** on phone A, **"No longer needed"** → **"Confirm"**. Never mark it as donated: the app would then count a
donation, and the donor would have to wait months for the next one.

**Last line:** "It is free, it works in Bangla and English, and it starts in Chattogram." / "এটি বিনামূল্যের, বাংলা ও ইংরেজি
দুটোতেই চলে, আর শুরু হচ্ছে চট্টগ্রাম থেকে।"

---

## 5. If something goes wrong

| What happens | Do this |
|---|---|
| **"Speak"** isn't there, or the phone doesn't understand | Type or paste the sentence into the same box. Say: "Voice depends on the phone. Writing always works." |
| **"The AI helper isn't available right now. Your text is saved — please fill the form below."** | Tap **"Now (urgent)"**; the group and the hospital are already filled. Say: "This is why AI is never required." |
| No notification on phone C | Open the app on phone C. On **"Home"**, under **"Requests for you"**, the request is there too |
| No alert at all on phone C | It may have had its 3 alerts for today. **"Reset practice data"**, then post again |
| No volunteer's number after 30 seconds | Phone B is off duty. Switch on **"I'm on duty"** and go on with step 3 |
| The venue Wi-Fi fails | Mobile data on all devices |
| Nothing loads at all | Play the backup video and say that it is a recording |

## 6. Questions judges often ask

| Question | Short answer |
|---|---|
| Is this a demo? | No. It is the live platform. Only the request you posted was practice. |
| Where do the numbers on the dashboard come from? | From events the app records when something really happens. Nobody types them in. |
| What stops fake requests? | Verified phone numbers, a limit on open requests, reports, volunteers who check, and hospital slips a volunteer looks at. |
| Who can see a donor's number? | The family that donor said yes to. A volunteer sees it only if that donor allowed it, an admin only with a written reason. Every look is logged. |
| What does AI do? | It fills in a form that a person checks. It never chooses who is contacted and gives no medical advice. |
| Is it a blood bank? | No. It connects people. The hospital's blood bank tests the blood and decides. |
| What does it cost? | Nothing for users. It runs on free tiers. |
| What happens at night? | Donor alerts pause from midnight to 7. A donor can choose to let urgent requests through, and volunteers on duty are alerted. |

## 7. Rehearsals and the backup video

1. **Rehearsal 1:** with both helpers and a clock. Write the time of each step here. Anything over: shorten what you say,
   not what the judge does.
2. **Rehearsal 2:** with somebody who has never seen the app as the judge. Record it: phone A's own screen recorder, plus
   one phone filming the table. Check that no real person's number can be read before you keep the file.
3. Keep the video on the computer and on a USB stick. Don't put it online.

| | Part 1 | Step 1 | Step 2 | Step 3 | Step 4 | Step 5 | What went wrong |
|---|---|---|---|---|---|---|---|
| Rehearsal 1 | | | | | | | |
| Rehearsal 2 | | | | | | | |
