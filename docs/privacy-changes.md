# Privacy notice: changes for the map, the shared trip and the AI in "Can I donate?" (draft)

**Status:** draft by Claude, 2026-12-11, for the law teacher. **Not in force:** the app still shows the notice in
`src/content/legal/`, which is true as long as both switches (`mapView`, `liveTrip`) and the AI of the assistant (`ai.features.assistant`) are off.

**How it goes live, in one step (Q-096, Q-097):** the teacher's corrections go in → these lines replace the old ones in
English and Bangla → a new version and date at the top → the setting `consentVersion` gets the same version, so everyone
reads and agrees once → then the switches may be turned on.

## What the two features do
- **Map (`mapView`).** A family with an open request sees the hospital and, for each thana, how many donors could give
  today. When a thana has fewer than 3, they see only "fewer than 3". A donor who said yes appears by first name on
  their thana: facts the family already sees on the contact card.
- **Shared trip (`liveTrip`).** A donor who said yes may tap **Share my trip**. Only the family that asked sees the
  latest position, rounded to about 100 metres. Nothing is shown within 500 metres of where the donor started, so the
  family does not learn where they live. The position is deleted when the donor arrives, stops, withdraws or is replaced,
  when the request closes, and after 120 minutes at the latest. No route is kept. The first time, the donor reads five
  short points and ticks "I agree to share my position during this trip".

- **AI in "Can I donate?" (`ai.features.assistant`, Q-101).** The page answers questions about giving blood from our own
  list of questions and answers. Without AI the phone searches that list and the question goes nowhere. With AI, the cleaned
  question goes to Google's Gemini service, which only says which answer fits; the answer shown is always our own text.

## Questions for the law teacher
1. Is the separate tick before the first shared trip enough as consent, next to the notice?
2. We keep the **time** a donor arrived near the hospital (not the place) on their answer. Is the notice clear about it?
3. Is "fewer than 3 donors" enough protection for a thana with one or two donors of a rare group?
4. The map pictures come from OpenFreeMap, a free service outside Bangladesh. It receives the phone's network address
   and which part of the map is opened, as every website does. Is naming it in the notice enough?

## The new lines

### Who we are
| | Now | New |
|---|---|---|
| EN | A team member acts as our data-protection lead. | Our data-protection lead answers at the address below. |
| BN | আমাদের দলের একজন সদস্য তথ্য সুরক্ষার দায়িত্বে আছেন। | আমাদের তথ্য সুরক্ষার দায়িত্বপ্রাপ্ত ব্যক্তি নিচের ঠিকানায় উত্তর দেন। |

### Our promise in short
| | Now | New |
|---|---|---|
| EN | We never store your live location or location history. | We never store your location history. Your live position is used only if you, as a donor, choose to share a trip to the hospital, and it is deleted when the trip ends. |
| BN | আমরা কখনো আপনার সরাসরি অবস্থান বা অবস্থানের ইতিহাস সংরক্ষণ করি না। | আমরা কখনো আপনার অবস্থানের ইতিহাস সংরক্ষণ করি না। আপনার সরাসরি অবস্থান শুধু তখনই ব্যবহার হয়, যখন রক্তদাতা হিসেবে আপনি নিজে হাসপাতালে যাওয়ার যাত্রা শেয়ার করেন; যাত্রা শেষ হলে তা মুছে ফেলা হয়। |

### What we collect and why → When you answer or take part (new line)
- **EN:** **Your trip, only if you share it:** after you said yes to a request you may tap "Share my trip". Until you
  arrive or stop it (120 minutes at most) your phone sends your latest position, rounded to about 100 metres, so the
  family can see you are on the way. The family sees nothing within 500 metres of where
  you start. On Android this goes on while
  the app is in the background, and a notification shows it the whole time. We keep only the latest position, delete it
  when the trip ends, and keep the time you arrived. We ask for your agreement separately before your first trip.
- **BN:** **আপনার যাত্রা, শুধু আপনি শেয়ার করলে:** কোনো অনুরোধে রাজি হওয়ার পর আপনি "আমার যাত্রা শেয়ার করুন" চাপতে পারেন। আপনি পৌঁছানো
  বা নিজে বন্ধ করা পর্যন্ত (সর্বোচ্চ ১২০ মিনিট) আপনার ফোন আপনার সর্বশেষ অবস্থান পাঠায়, প্রায় ১০০ মিটার পর্যন্ত আনুমানিক, যাতে পরিবার দেখতে পায় আপনি
  আসছেন। আপনি যেখান থেকে রওনা দেন তার ৫০০ মিটারের মধ্যে পরিবার কিছুই দেখে না। Android-এ অ্যাপ ব্যাকগ্রাউন্ডে থাকলেও এটি চলতে থাকে, এবং পুরো সময়
  একটি নোটিফিকেশন তা জানায়। আমরা শুধু সর্বশেষ অবস্থানটি রাখি, যাত্রা শেষ হলে তা মুছে ফেলি এবং আপনার পৌঁছানোর সময়টি রাখি। প্রথম যাত্রার আগে আমরা
  আলাদাভাবে আপনার সম্মতি নিই।

### Who can see what → The requester (added at the end)
- **EN:** On the map they also see how many donors could give today in each thana: only a number, and no number when
  there are fewer than 3. If a confirmed donor shares their trip, the requester sees that donor's latest position until
  the trip ends.
- **BN:** মানচিত্রে তিনি আরও দেখেন প্রতিটি থানায় আজ কতজন রক্তদাতা রক্ত দিতে পারবেন: শুধু সংখ্যা, আর ৩ জনের কম হলে সংখ্যাও নয়। কোনো নিশ্চিত রক্তদাতা
  তাঁর যাত্রা শেয়ার করলে যাত্রা শেষ হওয়া পর্যন্ত অনুরোধকারী তাঁর সর্বশেষ অবস্থান দেখেন।

### Who can see what → Nobody
| | Now | New |
|---|---|---|
| EN | your exact location (it is never stored), and the audit log and consent records (admins only). | your exact location: it is never stored, and a trip you share shows only a rounded position, to the requester alone. The audit log and consent records are for admins only. |
| BN | আপনার সঠিক অবস্থান (এটি কখনো সংরক্ষণ করা হয় না); অডিট লগ ও সম্মতির রেকর্ড শুধু অ্যাডমিনরা দেখতে পান। | আপনার সঠিক অবস্থান: এটি কখনো সংরক্ষণ করা হয় না, আর আপনি যাত্রা শেয়ার করলে শুধু অনুরোধকারী একটি আনুমানিক অবস্থান দেখেন। অডিট লগ ও সম্মতির রেকর্ড শুধু অ্যাডমিনরা দেখতে পান। |

### Services that process data for us (new line)
- **EN:** **OpenFreeMap** — the map pictures, only when you open a map. It sees your network address and the part of the
  map you look at, never who you are or your position.
- **BN:** **OpenFreeMap** — মানচিত্রের ছবি, শুধু আপনি মানচিত্র খুললে। এটি আপনার নেটওয়ার্ক ঠিকানা এবং মানচিত্রের যে অংশ আপনি দেখছেন তা দেখে, আপনি কে বা
  কোথায় আছেন তা কখনো নয়।

### How long we keep data (new line)
- **EN:** **A shared trip:** the position until the trip ends, **120 minutes** at most. The time you arrived stays with
  your answer to the request.
- **BN:** **শেয়ার করা যাত্রা:** অবস্থানটি যাত্রা শেষ হওয়া পর্যন্ত, সর্বোচ্চ **১২০ মিনিট**। আপনার পৌঁছানোর সময়টি অনুরোধে আপনার উত্তরের সঙ্গে থাকে।

### The first screen (`welcome.permissions`, specs SCR-O01)
| | Now | New |
|---|---|---|
| EN | Location — to find where blood is needed or your area (we never store your live location). | Location — to find where blood is needed or your area, and to show a family you are on the way if you choose to (we never keep where you have been). |
| BN | অবস্থান — কোথায় রক্ত লাগবে বা আপনার এলাকা খুঁজতে (আপনার সরাসরি অবস্থান আমরা কখনো সংরক্ষণ করি না)। | অবস্থান — কোথায় রক্ত লাগবে বা আপনার এলাকা খুঁজতে, এবং আপনি চাইলে পরিবারকে দেখাতে যে আপনি আসছেন (আপনি আগে কোথায় ছিলেন তা আমরা কখনো রাখি না)। |

### AI and voice (new line, after "AI")
- **EN:** **Questions in "Can I donate?":** the question you type may also be sent to this AI service to find the matching
  answer in our list, after the same cleaning. If it names an illness, nothing is sent and we suggest asking a doctor or the
  blood bank. AI never writes the answer.
- **BN:** **"আমি কি রক্ত দিতে পারব?" পাতার প্রশ্ন:** আপনার লেখা প্রশ্নটিও একইভাবে পরিষ্কার করার পর এই AI সেবায় পাঠানো হতে পারে, যাতে আমাদের
  তালিকা থেকে মিলে যাওয়া উত্তরটি খুঁজে পাওয়া যায়। প্রশ্নে কোনো রোগের নাম থাকলে কিছুই পাঠানো হয় না; আমরা চিকিৎসক বা ব্লাড ব্যাংককে জিজ্ঞেস করতে
  বলি। AI কখনো উত্তর লেখে না।

The law's present name (Q-097) changes in the same step.
