/**
 * Push alert words (specs §6.8), in the recipient's language, from the same `src/i18n/*.json` as the app.
 * Lock-screen privacy (P-13): an alert names the group, the component, the hospital or place, bags, time and distance —
 * never a phone number, a patient's name or a requester's name.
 */
import { formatDhakaDeadline, toBanglaDigits } from '../../src/lib/dates';
import type { Component, RequestGroup, Urgency } from '../rules/request';
import type { ReportReason } from '../rules/validation';
import { copyText } from './copy';

export type Language = 'en' | 'bn';

/** "{{units}} bag(s)" + {units: "2"} → "2 bag(s)". An unknown placeholder stays as it is (and fails a test). */
export function fill(template: string, params: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (whole, key: string) => params[key] ?? whole);
}

const digits = (text: string, language: Language) => (language === 'bn' ? toBanglaDigits(text) : text);

/** "A-" → "A−" as on the app's group chips; "Any group" in words. "Not sure" requests never alert donors. */
export function groupText(group: Exclude<RequestGroup, 'not_sure'>, language: Language): string {
  return group === 'any' ? copyText('blood.any', language) : group.replace('-', '−');
}

export function componentText(component: Component, language: Language): string {
  return copyText(component === 'platelets' ? 'blood.platelets' : 'blood.wholeBlood', language);
}

/** One decimal under 10 km (3.2), whole kilometres beyond (12). */
export function roundKm(km: number): number {
  return km < 10 ? Math.round(km * 10) / 10 : Math.round(km);
}

export function kmText(km: number, language: Language): string {
  return digits(String(roundKm(km)), language);
}

export type DonorAlert = {
  urgency: Urgency;
  bloodGroup: Exclude<RequestGroup, 'not_sure'>;
  component: Component;
  /** Hospital name, else the typed place, else the thana — in the recipient's language where we have both. */
  place: string;
  units: number;
  neededBy: number;
  km: number;
};

/** NTF-01 — a wave alert to a donor. */
export function donorAlertText(alert: DonorAlert, language: Language, now: number): { title: string; body: string } {
  const urgent = alert.urgency === 'now' ? copyText('notifications.NTF-01.title.urgent', language) : '';
  return {
    title: fill(copyText('notifications.NTF-01.title', language), {
      urgent,
      group: groupText(alert.bloodGroup, language),
      component: componentText(alert.component, language),
      hospital: alert.place,
    }),
    body: fill(copyText('notifications.NTF-01.body', language), {
      units: digits(String(alert.units), language),
      time: formatDhakaDeadline(alert.neededBy, now, language),
      km: kmText(alert.km, language),
    }),
  };
}

/**
 * NTF-02 — a volunteer asked this donor ("Ask this donor", F-705); the body as NTF-01. A "Not sure" request names the
 * donor's own group, the one the volunteer searched (Q-048).
 */
export function volunteerAskText(
  alert: Omit<DonorAlert, 'urgency'>,
  language: Language,
  now: number,
): { title: string; body: string } {
  return {
    title: fill(copyText('notifications.NTF-02.title', language), {
      group: groupText(alert.bloodGroup, language),
      component: componentText(alert.component, language),
      hospital: alert.place,
    }),
    body: fill(copyText('notifications.NTF-02.body', language), {
      units: digits(String(alert.units), language),
      time: formatDhakaDeadline(alert.neededBy, now, language),
      km: kmText(alert.km, language),
    }),
  };
}

/** NTF-04 — to the requester when a donor is confirmed: their first name, and who calls whom. */
export function donorConfirmedText(
  donorFirstName: string,
  callMode: 'mutual' | 'donor_calls',
  language: Language,
): { title: string; body: string } {
  const name = donorFirstName;
  return {
    title: fill(copyText('notifications.NTF-04.title', language), { name }),
    body:
      callMode === 'donor_calls'
        ? fill(copyText('notifications.NTF-04.body.donorCalls', language), { name })
        : copyText('notifications.NTF-04.body', language),
  };
}

/**
 * NTF-09 — when the request is closed: to donors still deciding (or on standby), and with "No longer needed" also to
 * confirmed donors (Q-023). "Has been arranged" is only true for "All bags arranged".
 */
export function noLongerNeededText(
  bloodGroup: Exclude<RequestGroup, 'not_sure'>,
  place: string,
  reason: 'fulfilled' | 'not_needed',
  language: Language,
): { title: string; body: string } {
  const body = reason === 'not_needed' ? 'notifications.NTF-09.body.notNeeded' : 'notifications.NTF-09.body';
  return {
    title: copyText('notifications.NTF-09.title', language),
    body: fill(copyText(body, language), {
      group: groupText(bloodGroup, language),
      hospital: place,
    }),
  };
}

/**
 * NTF-19 — a volunteer merged two requests for the same patient (F-707, Q-076): `from` to the family whose request
 * closed, `into` to the family whose request the donors joined. `place` is the request that stays.
 */
export function requestsMergedText(
  bloodGroup: Exclude<RequestGroup, 'not_sure'>,
  place: string,
  side: 'from' | 'into',
  language: Language,
): { title: string; body: string } {
  const into = side === 'into';
  return {
    title: copyText(into ? 'notifications.NTF-19.title.into' : 'notifications.NTF-19.title', language),
    body: fill(copyText(into ? 'notifications.NTF-19.body.into' : 'notifications.NTF-19.body', language), {
      group: groupText(bloodGroup, language),
      hospital: place,
    }),
  };
}

/**
 * NTF-07 — escalation to admins (and on-duty volunteers from P3) when the final wave's interval passed with no donor
 * confirmed: the group ("Not sure" in words), the hospital or place and how many minutes the family has waited.
 */
export function noDonorYetText(
  bloodGroup: RequestGroup,
  place: string,
  minutes: number,
  language: Language,
): { title: string; body: string } {
  return {
    title: fill(copyText('notifications.NTF-07.title', language), {
      group: anyGroupText(bloodGroup, language),
      hospital: place,
    }),
    body: fill(copyText('notifications.NTF-07.body', language), { min: digits(String(minutes), language) }),
  };
}

/**
 * NTF-03 — to on-duty volunteers whose areas cover a new (or reopened) request: the thana, the group ("Not sure" in
 * words), the component, the hospital or place and the needed-by time.
 */
export function newRequestText(
  alert: { bloodGroup: RequestGroup; component: Component; area: string; place: string; neededBy: number },
  language: Language,
  now: number,
): { title: string; body: string } {
  return {
    title: fill(copyText('notifications.NTF-03.title', language), {
      area: alert.area,
      group: anyGroupText(alert.bloodGroup, language),
      component: componentText(alert.component, language),
    }),
    body: fill(copyText('notifications.NTF-03.body', language), {
      hospital: alert.place,
      time: formatDhakaDeadline(alert.neededBy, now, language),
    }),
  };
}

/** NTF-05 — to a volunteer whose number the hotline showed a family (V09). */
export function numberSharedText(
  bloodGroup: RequestGroup,
  place: string,
  language: Language,
): { title: string; body: string } {
  return {
    title: copyText('notifications.NTF-05.title', language),
    body: fill(copyText('notifications.NTF-05.body', language), {
      group: anyGroupText(bloodGroup, language),
      hospital: place,
    }),
  };
}

/** NTF-06 — to the requester when a volunteer's number shows on their request (V09). */
export function volunteerReadyText(language: Language): { title: string; body: string } {
  return {
    title: copyText('notifications.NTF-06.title', language),
    body: copyText('notifications.NTF-06.body', language),
  };
}

/** The group as alerts write it; "Not sure" in words. */
function anyGroupText(bloodGroup: RequestGroup, language: Language): string {
  return bloodGroup === 'not_sure' ? copyText('blood.notSure', language) : groupText(bloodGroup, language);
}

/** NTF-08 — "Still coming?" to a confirmed donor (S-15 after confirming, S-15c before needed-by). */
export function stillComingText(place: string, language: Language): { title: string; body: string } {
  return {
    title: fill(copyText('notifications.NTF-08.title', language), { hospital: place }),
    body: copyText('notifications.NTF-08.body', language),
  };
}

/** NTF-10 — "Did the donation happen?" to the family and to each donor who held a confirmed place (S-19, S-19b). */
export function donationPromptText(language: Language): { title: string; body: string } {
  return {
    title: copyText('notifications.NTF-10.title', language),
    body: copyText('notifications.NTF-10.body', language),
  };
}

/** NTF-18 — the test alert a person sends themselves from the alert guide (SCR-D07). */
export function testAlertText(language: Language): { title: string; body: string } {
  return {
    title: copyText('notifications.NTF-18.title', language),
    body: copyText('notifications.NTF-18.body', language),
  };
}

/** NTF-13 — a donor's pause has ended (hourly cron). */
export function pauseEndedText(language: Language): { title: string; body: string } {
  return {
    title: copyText('notifications.NTF-13.title', language),
    body: copyText('notifications.NTF-13.body', language),
  };
}

/** NTF-11 — the donor's rest after a donation ends today (F-505). */
export function eligibleAgainText(language: Language): { title: string; body: string } {
  return {
    title: copyText('notifications.NTF-11.title', language),
    body: copyText('notifications.NTF-11.body', language),
  };
}

/** NTF-12 — "Still available to donate?" every S-28 days without an answer (F-505). */
export function stillAvailableText(language: Language): { title: string; body: string } {
  return {
    title: copyText('notifications.NTF-12.title', language),
    body: copyText('notifications.NTF-12.body', language),
  };
}

/** NTF-16 — a standby donor moved up to a confirmed slot. */
export function nowConfirmedText(
  bloodGroup: RequestGroup,
  place: string,
  language: Language,
): { title: string; body: string } {
  return {
    title: fill(copyText('notifications.NTF-16.title', language), {
      group: anyGroupText(bloodGroup, language),
      hospital: place,
    }),
    body: copyText('notifications.NTF-16.body', language),
  };
}

/** NTF-17 — a new report for the admins; `{{kind}}` is the reason as the report sheet names it. */
export function reviewItemText(reason: ReportReason, language: Language): { title: string; body: string } {
  return {
    title: copyText('notifications.NTF-17.title', language),
    body: fill(copyText('notifications.NTF-17.body', language), { kind: copyText(`report.${reason}`, language) }),
  };
}

/** NTF-15 — the applicant hears the decision (SCR-A04); the rejection has its own title, the same body. */
export function volunteerReviewText(
  language: Language,
  decision: 'approve' | 'reject',
): { title: string; body: string } {
  return {
    title: copyText(
      decision === 'approve' ? 'notifications.NTF-15.title' : 'notifications.NTF-15.title.rejected',
      language,
    ),
    body: copyText('notifications.NTF-15.body', language),
  };
}

/** NTF-14 — "{{action}}: {{reason}}" after an admin changes someone's status (SCR-A05, Q-043). */
export function statusNoticeText(
  language: Language,
  status: 'active' | 'suspended' | 'banned',
  reason: string,
): { title: string; body: string } {
  const action =
    status === 'active'
      ? copyText('admin.restoredAction', language)
      : copyText(status === 'suspended' ? 'accountStatus.suspended.title' : 'accountStatus.banned.title', language);
  return {
    title: copyText('notifications.NTF-14.title', language),
    body: fill(copyText('notifications.NTF-14.body', language), { action, reason }),
  };
}

/** NTF-14 after a moderation decision (SCR-A03, Q-064): "{{action}}: {{reason}}", the action in the person's words. */
export function decisionNoticeText(
  language: Language,
  notice: 'restored' | 'reveals_restored' | 'warned' | 'request_removed' | 'suspended' | 'banned',
  reason: string,
): { title: string; body: string } {
  if (notice === 'restored' || notice === 'suspended' || notice === 'banned') {
    return statusNoticeText(language, notice === 'restored' ? 'active' : notice, reason);
  }
  const action = copyText(
    notice === 'warned'
      ? 'admin.notice.warned'
      : notice === 'request_removed'
        ? 'admin.notice.requestRemoved'
        : 'admin.notice.revealsRestored',
    language,
  );
  return {
    title: copyText('notifications.NTF-14.title', language),
    body: fill(copyText('notifications.NTF-14.body', language), { action, reason }),
  };
}

/** NTF-17 — a new volunteer application for the admins; `{{kind}}` names the SCR-A04 tab it waits in (Q-041). */
export function applicationReviewText(language: Language): { title: string; body: string } {
  return {
    title: copyText('notifications.NTF-17.title', language),
    body: fill(copyText('notifications.NTF-17.body', language), { kind: copyText('admin.applications', language) }),
  };
}
