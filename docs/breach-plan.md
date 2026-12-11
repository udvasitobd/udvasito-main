# Data-leak plan (DEP-02c, NFR-08)

**Status:** draft by Claude, 2026-12-11. The developer reads it once; the law teacher checks section 4.
**In charge:** the developer (data-protection lead). **Goal:** people are safe first, then the cause is fixed.

## 1. What counts as a leak
Anyone sees, gets, changes or loses personal data they should not: phone numbers, health details (blood group,
donation dates), slip photos, patient names, an admin account, a secret key. A suspicion is enough to start.

**Serious** = a phone number, patient detail or slip photo reached someone outside the app's rules, or an admin account
or a server key was used by someone else. Everything serious follows all five steps.

## 2. The first hour: contain
1. Write down the time and what you saw. Do not delete anything: the records are the evidence.
2. Stop the leak with the smallest switch that works:

| What leaked or broke | Do this |
|---|---|
| One P7 feature shows too much | Convex dashboard → Functions → `admin/ops` → `setFeature` with `"enabled": false` |
| Someone misuses their account | App → **Admin** → **People** → the person → suspend the account |
| An admin account was taken over | Google account → Security → sign out all devices and change the password; then set its role back to member with `admin/ops:setRole` |
| A server key (Convex, Gemini, Telegram, Cloudinary, Google, push) | Make a new key at the service, paste it in Convex → Settings → Environment Variables, then delete the old one |
| A secret was pushed to GitHub | Replace the key first. Removing it from the code is not enough: the repository is public |
| The website or app itself leaks and no switch helps | Tell Claude "leak: roll back". Cloudflare keeps the earlier versions of the website; the app gets an update |
| Everything, and the cause is unknown | Convex dashboard → Settings → **Pause deployment**. The app stops for everyone, so first put the helpline number on the social pages |

3. Tell Claude what happened, **without** names, numbers or screenshots of them.

## 3. The same day: assess
Answer in the record (section 6):
- Which data, how many people, from when to when?
- Who saw it? **Admin → Audit log** shows admin actions; every time a phone number was shown is in `contactReveals`.
- Can it hurt someone: unwanted calls, a donor's home area, a patient's illness?
- Is it stopped? How do we know?

## 4. Tell people
- **The people affected: always for a serious leak, as soon as it is contained, and within 72 hours at the latest.** This is
  our own promise, stricter than what we could confirm in the law. Use the text below.
- **The authority.** The Personal Data Protection Ordinance 2025, section 20(1), is reported to require a notice to the
  authority when a leak is likely to cause significant damage, with the time limit left to later regulations. The
  ordinance is reported to have become an Act on 15 April 2026. **Law teacher, please confirm:** (1) the law's present
  name, (2) whom we must tell and how fast, (3) whether this plan is enough (Q-097).
- **The university**, when students are affected.

**Message, English:**
> On [date] we found that [what data] of [whose] could be seen by [whom] between [time] and [time]. We stopped it at
> [time]. What you can do: [for example: block unknown callers; never pay anyone who asks for money for blood]. We are
> sorry. Questions: udvasitobd@gmail.com

**Message, Bangla:**
> [তারিখ]-এ আমরা জানতে পারি যে [সময়] থেকে [সময়] পর্যন্ত [কার] [কোন তথ্য] [কারা] দেখতে পেরেছেন। আমরা [সময়]-এ এটি বন্ধ
> করেছি। আপনি যা করতে পারেন: [যেমন: অচেনা নম্বর ব্লক করুন; রক্তের জন্য টাকা চাইলে কখনো দেবেন না]। আমরা আন্তরিকভাবে
> দুঃখিত। প্রশ্ন থাকলে লিখুন: udvasitobd@gmail.com

Never put another person's data in the message, and never say "no data was misused" unless we can show it.

## 5. Fix it
Claude writes a test that shows the leak, then the fix, then reviews every similar place. Nothing is switched back on
until the test passes and the developer has tried it on the test website.

## 6. Record
Keep one private document per incident, **never in this public repository**: date and time found, who found it, what
leaked, how many people, what we did and when, who was told and when, the cause, the fix. Keep it even when the leak turned
out to be small.

## 7. Practise once before launch
Pretend the Gemini key leaked: make a new key, paste it, delete the old one, and write the record. Aim for under 15 minutes.
