/**
 * Dashboard and public numbers (PRD §2.2, specs SCR-A01, `GET /public/stats`) — pure TypeScript, no Convex imports.
 *
 * Everything is computed from recorded events and the live tables, never from counters someone maintains (US-A01).
 * Practice-area data never enters a real number: `summariseDay` and `summariseRequests` take one area's events at a
 * time, and the caller passes the practice events separately (§1.9 rule 5).
 *
 * The free plan allows about 1 GB of database reads a month (ADRs §3), so the 5-minute job reads each finished day
 * once: `summariseDay` turns a day's events into a small `DaySummary` that is stored and merged later.
 */
import { BLOOD_GROUPS, type BloodGroup } from './compatibility';
import { addDays, dhakaDate } from './time';

/** One recorded event, as the stats job reads it (`events` row: name, time, request, props). */
export type StatEvent = { name: string; at: number; requestId?: string; props?: Record<string, unknown> };

/** What the speed numbers need to know about a published request (read once from `requests`). */
export type RequestFacts = { urgencyNow: boolean; inPilot: boolean };

/** The steps of the funnel (PRD §2.2), in order. */
export const FUNNEL_STEPS = [
  'published',
  'notified',
  'opened',
  'accepted',
  'contactShared',
  'reportedByRequester',
  'confirmedByDonor',
] as const;
export type FunnelStep = (typeof FUNNEL_STEPS)[number];
type LaterStep = Exclude<FunnelStep, 'published'>;

/** Per-request facts of one area for a span of time. Arrays, not maps: a stored object may have at most 1024 keys. */
export type RequestSummary = {
  /** [requestId, first publish time]. */
  published: [string, number][];
  /** Published requests with urgency "Now" inside the pilot district (time to first acceptance, PRD §2.2). */
  nowInPilot: string[];
  /** [requestId, time of the first wave]. */
  firstWave: [string, number][];
  /** [requestId, time of the first "I can help"]. */
  firstAccept: [string, number][];
  steps: Record<LaterStep, string[]>;
  /** Requests with any answer to "Did the donation happen?", from either side. */
  answered: string[];
  /** Donor answers "donated", net of changed answers. */
  donations: number;
  /** Requests closed as fulfilled. */
  fulfilled: number;
};

export type DaySummary = {
  day: string;
  real: RequestSummary;
  /** Profiles completed (adults), real only. */
  registrations: number;
  /** [campaign code, sign-ups]. */
  campaignSignups: [string, number][];
  /** Donor profiles that went live for the first time. */
  newDonors: number;
};

const LATER_STEPS: readonly LaterStep[] = FUNNEL_STEPS.slice(1) as LaterStep[];

function emptyRequestSummary(): RequestSummary {
  return {
    published: [],
    nowInPilot: [],
    firstWave: [],
    firstAccept: [],
    steps: { notified: [], opened: [], accepted: [], contactShared: [], reportedByRequester: [], confirmedByDonor: [] },
    answered: [],
    donations: 0,
    fulfilled: 0,
  };
}

const donated = (value: unknown) => value === 'donated';

/** The funnel step an event marks, if any (PRD §2.2 events). */
function stepOf(event: StatEvent): LaterStep | null {
  switch (event.name) {
    case 'wave_sent':
      return Number(event.props?.size ?? 0) > 0 ? 'notified' : null;
    case 'volunteer_asked_donor':
      return 'notified';
    case 'notification_opened':
      return 'opened';
    case 'donor_accepted':
      return 'accepted';
    case 'contact_shared':
      return 'contactShared';
    case 'donation_reported_by_requester':
      return donated(event.props?.outcome) ? 'reportedByRequester' : null;
    case 'donation_confirmed_by_donor':
      return donated(event.props?.outcome) ? 'confirmedByDonor' : null;
    default:
      return null;
  }
}

/**
 * The request facts of one area's events (any span). `facts` describes the requests published in these events; a
 * request without facts never counts as "Now" in the pilot district.
 */
export function summariseRequests(
  events: readonly StatEvent[],
  facts: ReadonlyMap<string, RequestFacts>,
): RequestSummary {
  const out = emptyRequestSummary();
  const published = new Map<string, number>();
  const firstWave = new Map<string, number>();
  const firstAccept = new Map<string, number>();
  const steps = Object.fromEntries(LATER_STEPS.map((s) => [s, new Set<string>()])) as Record<LaterStep, Set<string>>;
  const answered = new Set<string>();
  const earliest = (map: Map<string, number>, id: string, at: number) => {
    const known = map.get(id);
    if (known === undefined || at < known) map.set(id, at);
  };

  const lastAnswer = new Map<string, unknown>(); // request → the donor answer seen last, for events without `was`
  for (const event of events) {
    const id = event.requestId;
    if (event.name === 'request_closed' && event.props?.reason === 'fulfilled') out.fulfilled += 1;
    if (event.name === 'donation_confirmed_by_donor') {
      // `was` is the donor's previous answer ("none" for a first answer): a changed answer moves the count.
      // Answers recorded before `was` existed have only `changed`; their previous answer is the request's last one.
      const was = event.props?.was ?? (event.props?.changed === true && id !== undefined ? lastAnswer.get(id) : 'none');
      const now = donated(event.props?.outcome);
      const before = donated(was);
      if (now && !before) out.donations += 1;
      if (!now && before) out.donations -= 1;
      if (id !== undefined) lastAnswer.set(id, event.props?.outcome);
    }
    if (id === undefined) continue;
    if (event.name === 'request_published') earliest(published, id, event.at);
    if (event.name === 'wave_sent' && Number(event.props?.n) === 1) earliest(firstWave, id, event.at);
    if (event.name === 'donor_accepted') earliest(firstAccept, id, event.at);
    if (event.name === 'donation_reported_by_requester' || event.name === 'donation_confirmed_by_donor') {
      answered.add(id);
    }
    const step = stepOf(event);
    if (step) steps[step].add(id);
  }

  out.published = [...published];
  out.nowInPilot = [...published.keys()].filter((id) => {
    const f = facts.get(id);
    return f !== undefined && f.urgencyNow && f.inPilot;
  });
  out.firstWave = [...firstWave];
  out.firstAccept = [...firstAccept];
  out.steps = Object.fromEntries(LATER_STEPS.map((s) => [s, [...steps[s]]])) as Record<LaterStep, string[]>;
  out.answered = [...answered];
  return out;
}

/** One finished (or the current) day of real events, plus the profiles completed that day. */
export function summariseDay(
  day: string,
  events: readonly StatEvent[],
  facts: ReadonlyMap<string, RequestFacts>,
  campaignCodes: readonly (string | undefined)[],
): DaySummary {
  const campaigns = new Map<string, number>();
  for (const code of campaignCodes) if (code !== undefined) campaigns.set(code, (campaigns.get(code) ?? 0) + 1);
  return {
    day,
    real: summariseRequests(events, facts),
    registrations: events.filter((e) => e.name === 'profile_completed' && e.props?.underage === false).length,
    campaignSignups: [...campaigns].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
    newDonors: events.filter((e) => e.name === 'donor_profile_live').length,
  };
}

/** Several request summaries as one (a request's facts may span days: the earliest time wins). */
export function mergeRequests(parts: readonly RequestSummary[]): RequestSummary {
  const out = emptyRequestSummary();
  const published = new Map<string, number>();
  const firstWave = new Map<string, number>();
  const firstAccept = new Map<string, number>();
  const nowInPilot = new Set<string>();
  const steps = Object.fromEntries(LATER_STEPS.map((s) => [s, new Set<string>()])) as Record<LaterStep, Set<string>>;
  const answered = new Set<string>();
  const earliest = (map: Map<string, number>, pairs: [string, number][]) => {
    for (const [id, at] of pairs) {
      const known = map.get(id);
      if (known === undefined || at < known) map.set(id, at);
    }
  };
  for (const part of parts) {
    earliest(published, part.published);
    earliest(firstWave, part.firstWave);
    earliest(firstAccept, part.firstAccept);
    for (const id of part.nowInPilot) nowInPilot.add(id);
    for (const s of LATER_STEPS) for (const id of part.steps[s]) steps[s].add(id);
    for (const id of part.answered) answered.add(id);
    out.donations += part.donations;
    out.fulfilled += part.fulfilled;
  }
  out.published = [...published];
  out.firstWave = [...firstWave];
  out.firstAccept = [...firstAccept];
  out.nowInPilot = [...nowInPilot];
  out.steps = Object.fromEntries(LATER_STEPS.map((s) => [s, [...steps[s]]])) as Record<LaterStep, string[]>;
  out.answered = [...answered];
  return out;
}

/** The middle value (the mean of the two middle ones for an even count); null for none. */
export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

const pct = (part: number, whole: number) => (whole === 0 ? null : Math.round((part / whole) * 100));

export type Funnel = {
  steps: Record<FunnelStep, number>;
  /** Requests with any "Did it happen?" answer ÷ requests with contact shared (PRD §2.2), in %. */
  responseRatePct: number | null;
};

/**
 * The funnel of the requests published in `summary` (a cohort): how many of them reached each step. A step reached
 * by a request published before the window does not count.
 */
export function funnelOf(summary: RequestSummary): Funnel {
  const cohort = new Set(summary.published.map(([id]) => id));
  const count = (ids: readonly string[]) => ids.filter((id) => cohort.has(id)).length;
  const steps = { published: cohort.size } as Record<FunnelStep, number>;
  for (const s of LATER_STEPS) steps[s] = count(summary.steps[s]);
  const shared = new Set(summary.steps.contactShared.filter((id) => cohort.has(id)));
  const answeredShared = summary.answered.filter((id) => shared.has(id)).length;
  return { steps, responseRatePct: pct(answeredShared, shared.size) };
}

export type Speed = {
  /** Median seconds from publishing to the first wave (target ≤ 60 s). */
  firstWaveSec: number | null;
  /** Median minutes from publishing to the first "I can help", for "Now" requests in the pilot district (≤ 15). */
  firstAcceptMin: number | null;
  /** How many requests each median is based on. */
  firstWaveCount: number;
  firstAcceptCount: number;
};

export function speedOf(summary: RequestSummary): Speed {
  const published = new Map(summary.published);
  const nowInPilot = new Set(summary.nowInPilot);
  const waits = (pairs: [string, number][], only?: Set<string>) =>
    pairs.flatMap(([id, at]) => {
      const from = published.get(id);
      if (from === undefined || (only && !only.has(id))) return [];
      return [Math.max(0, at - from)];
    });
  const wave = waits(summary.firstWave);
  const accept = waits(summary.firstAccept, nowInPilot);
  const waveMedian = median(wave);
  const acceptMedian = median(accept);
  return {
    firstWaveSec: waveMedian === null ? null : Math.round(waveMedian / 1000),
    firstAcceptMin: acceptMedian === null ? null : Math.round(acceptMedian / 60_000),
    firstWaveCount: wave.length,
    firstAcceptCount: accept.length,
  };
}

/** A live donor, as the blood-pool card needs it (`donorProfiles` with `live: true`, real only). */
export type PoolDonor = {
  bloodGroup: BloodGroup | 'unknown';
  availability: 'available' | 'paused' | 'unavailable';
  eligibleFrom: number;
  availabilityConfirmedAt: number;
};

/**
 * "Availability freshness" (PRD §2.2 metric): live donors whose availability was confirmed or changed in the last
 * 90 days. A measure's definition, not a rule of the product, so it is not a setting.
 */
export const FRESHNESS_DAYS = 90;

export type Pool = {
  byGroup: { group: BloodGroup; live: number; availableNow: number }[];
  live: number;
  availableNow: number;
  /** Live donors whose availability was confirmed or changed in the last `freshDays` days, in %. */
  freshnessPct: number | null;
};

/** "Available now": available, and allowed to give whole blood today. */
export function poolOf(donors: readonly PoolDonor[], now: number, freshDays: number): Pool {
  const freshSince = now - freshDays * 24 * 60 * 60 * 1000;
  const availableNow = (d: PoolDonor) => d.availability === 'available' && d.eligibleFrom <= now;
  const byGroup = BLOOD_GROUPS.map((group) => {
    const ofGroup = donors.filter((d) => d.bloodGroup === group);
    return { group, live: ofGroup.length, availableNow: ofGroup.filter(availableNow).length };
  });
  return {
    byGroup,
    live: donors.length,
    availableNow: donors.filter(availableNow).length,
    freshnessPct: pct(donors.filter((d) => d.availabilityConfirmedAt >= freshSince).length, donors.length),
  };
}

/** One day's samples of volunteers on duty: the highest count seen in each hour (null = no sample in that hour). */
export type DutySamples = { day: string; hours: (number | null)[] };

/** Records a sample: keeps the highest count seen in that hour (Dhaka time). */
export function addDutySample(hours: readonly (number | null)[] | undefined, hour: number, onDuty: number) {
  const next: (number | null)[] = Array.from({ length: 24 }, (_, h) => hours?.[h] ?? null);
  next[hour] = Math.max(next[hour] ?? 0, onDuty);
  return next;
}

/** The hour of the day in Dhaka (0–23). */
export function dhakaHour(timestamp: number): number {
  return new Date(timestamp + 6 * 60 * 60 * 1000).getUTCHours();
}

export type CoverageHour = { hour: number; sampledDays: number; coveredDays: number };

/**
 * Volunteer coverage for each hour of the day over the given days (Q-062): on how many days a sample in that hour
 * found someone on duty, out of the days that hour was sampled. `sampledDays: 0` means "no data yet", never "nobody".
 */
export function coverageOf(days: readonly DutySamples[]): CoverageHour[] {
  return Array.from({ length: 24 }, (_, hour) => {
    let sampledDays = 0;
    let coveredDays = 0;
    for (const d of days) {
      const value = d.hours[hour];
      if (value === null || value === undefined) continue;
      sampledDays += 1;
      if (value > 0) coveredDays += 1;
    }
    return { hour, sampledDays, coveredDays };
  });
}

/** The `count` Dhaka dates that end with `lastDay`, oldest first. */
export function daysEndingWith(lastDay: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addDays(lastDay, i - count + 1));
}

/** The Dhaka date before the one `now` falls on — the last finished day. */
export function lastFinishedDay(now: number): string {
  return addDays(dhakaDate(now), -1);
}

/** `[day, new donors]` for each of `days`, zero where a day has no summary (the 30-day line, SCR-A01 card 5). */
export function perDay(days: readonly string[], summaries: readonly DaySummary[], pick: (d: DaySummary) => number) {
  const byDay = new Map(summaries.map((s) => [s.day, s]));
  return days.map((day) => {
    const s = byDay.get(day);
    return { day, n: s ? pick(s) : 0 };
  });
}

/** Sign-ups per campaign code over several days, most first. */
export function campaignTotals(summaries: readonly DaySummary[]): { code: string; n: number }[] {
  const totals = new Map<string, number>();
  for (const s of summaries) for (const [code, n] of s.campaignSignups) totals.set(code, (totals.get(code) ?? 0) + n);
  return [...totals].map(([code, n]) => ({ code, n })).sort((a, b) => b.n - a.n || a.code.localeCompare(b.code));
}
