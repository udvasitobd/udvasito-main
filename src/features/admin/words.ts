/**
 * Words for the admin screens: roles, statuses, areas, consent kinds, languages (SCR-A04, SCR-A05); moderation kinds,
 * decisions and audit actions (SCR-A02, SCR-A03, SCR-A06; Q-064).
 */
import type { AuditAction } from '@convex/_lib/audit';
import type { Decision } from '@convex/rules/moderation';
import type { TFunction } from 'i18next';

import { groupWords, type RequestGroup } from '@/features/alerts/words';
import type { Language } from '@/lib/language';

type Role = 'member' | 'volunteer' | 'admin' | 'superadmin';
type Status = 'active' | 'frozen' | 'suspended' | 'banned' | 'deletion_pending' | 'underage_blocked';
type ConsentKind = 'terms_privacy' | 'donor_health_contact' | 'volunteer_number_display';
type VolunteerStatus = 'pending' | 'approved' | 'rejected' | 'revoked';

export const roleKey = (role: Role) => `roles.${role}` as const;
export const statusKey = (status: Status) => `statuses.${status}` as const;
export const consentKey = (kind: ConsentKind) => `admin.consent.${kind}` as const;
export const volunteerStatusKey = (status: VolunteerStatus) => `admin.volunteerStatus.${status}` as const;
export const languageKey = (language: Language) => (language === 'bn' ? 'admin.languageBn' : 'admin.languageEn');

/** A donor's group as on the chips; "I don't know" reads "Not sure". */
export function donorGroupWords(group: Exclude<RequestGroup, 'any' | 'not_sure'> | 'unknown', t: TFunction): string {
  return groupWords(group === 'unknown' ? 'not_sure' : group, t);
}

/** "Kotwali", or "Chattogram · Whole district" for a whole district. */
export function areaLabel(
  area: { level: 'district' | 'upazila'; nameEn: string; nameBn: string },
  language: Language,
  t: TFunction,
): string {
  const name = language === 'bn' ? area.nameBn : area.nameEn;
  return area.level === 'district' ? `${name} · ${t('volunteer.apply.wholeDistrict')}` : name;
}

type ModerationKind =
  'fake' | 'money' | 'harassment' | 'other' | 'request_farming' | 'money_mention' | 'reveal_volume' | 'signup_burst';
type FlagKind = Exclude<ModerationKind, 'fake' | 'money' | 'harassment' | 'other'>;

/** A report kind reads as on the report sheet ("Asked for money"); a flag kind has its own words. */
export function kindKey(kind: ModerationKind) {
  return kind === 'fake' || kind === 'money' || kind === 'harassment' || kind === 'other'
    ? (`report.${kind}` as const)
    : (`admin.kind.${kind}` as const);
}
export const flagWhyKey = (kind: FlagKind) => `admin.flagWhy.${kind}` as const;
export const isFlagKind = (kind: ModerationKind): kind is FlagKind => kindKey(kind).startsWith('admin.');
export const severityKey = (severity: 'high' | 'medium' | 'low') => `admin.severity.${severity}` as const;
export const autoActionKey = (action: 'account_frozen' | 'reveals_frozen') => `admin.auto.${action}` as const;
/** The panel button: Dismiss / Warn user / Hide request / Suspend / Ban / Restore. */
export function decideKey(decision: Decision) {
  return decision === 'suspend' || decision === 'ban' || decision === 'restore'
    ? (`admin.${decision}` as const)
    : (`admin.decide.${decision}` as const);
}
/** What was decided: Dismissed, Warned, Request hidden … */
export const decidedKey = (decision: Decision) => `admin.decided.${decision}` as const;
/** An audit action in words; an action this app version does not know shows its code. */
export function auditWords(action: string, t: TFunction): string {
  const key = `audit.${action as AuditAction}` as const;
  return t(key, { defaultValue: action });
}

/** An AI feature by name ("Intake — fills the request form …"); a feature this version has no words for shows its code. */
export function aiFeatureWords(feature: string, t: TFunction): string {
  return t(`admin.aiFeature.${feature as 'intake'}`, { defaultValue: feature });
}
/** Why an AI call failed: took too long, free limit reached, service unavailable, unusable answer. */
export function aiErrorWords(kind: string, t: TFunction): string {
  return t(`admin.aiError.${kind as 'timeout'}`, { defaultValue: kind });
}
