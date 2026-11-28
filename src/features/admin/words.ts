/** Words for the admin People screens (SCR-A04, SCR-A05): roles, statuses, areas, consent kinds, languages. */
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
