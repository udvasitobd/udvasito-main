/**
 * SCR-V03 item 4 — **Find donors** (F-705, story V10, Q-048): filters (group = all compatible groups by default, the
 * request's thana or its whole district, available now, eligible now, platelet donors) and a short list of donors —
 * first name, group, thana, last active, eligibility, already asked — with **Ask** (NTF-02) on each. Results never carry
 * a number; only a donor who chose "Volunteers may call me" shows **Reveal number**, which needs a reason (VAL-18).
 * Below: the candidates already asked, by first name.
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import type { BloodGroup } from '@convex/rules/compatibility';
import { searchableGroups } from '@convex/rules/donorSearch';
import type { FunctionReturnType } from 'convex/server';
import { useMutation } from 'convex/react';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  Banner,
  Button,
  Chip,
  ContactCard,
  groupLabel,
  SegmentedTabs,
  Select,
  SwitchRow,
  Text,
  useLanguage,
  useToast,
} from '@/components';
import { BadgeCheck, Clock, Phone, Search, Send } from '@/components/icons';
import { ReasonSheet } from '@/features/admin/ReasonSheet';
import { toBanglaDigits } from '@/lib/dates';
import { errorMessage, errorText } from '@/lib/errors';
import { colors } from '@/theme/tokens';

import type { VolunteerView } from './VolunteerRequestView';

const HOUR = 60 * 60 * 1000;

export type DonorResult = FunctionReturnType<typeof api.volunteers.searchDonors>[number];
type DonorId = Id<'donorProfiles'>;
type Area = 'thana' | 'district';
type GroupChoice = BloodGroup | 'compatible';

export type SearchFilters = {
  group?: BloodGroup;
  upazilaId?: Id<'places'>;
  districtId?: Id<'places'>;
  availableNow: boolean;
  eligibleNow: boolean;
  platelets: boolean;
};

/** What the panel calls; `FindDonors` wires them to Convex, the preview to samples. */
export type FindDonorsHandlers = {
  search: (filters: SearchFilters) => Promise<DonorResult[]>;
  ask: (donorProfileId: DonorId) => Promise<void>;
  /** Resolves with the donor's number (📞 `volunteers.revealOptInDonor`). */
  reveal: (donorProfileId: DonorId, reason: string) => Promise<string>;
};

type T = ReturnType<typeof useTranslation>['t'];

/** "Active 2 h ago" from the hour the donor was last active (SCR-V03). */
function activeWords(lastActive: number, now: number, t: T, digits: (n: number) => string): string {
  const hours = Math.floor(Math.max(0, now - lastActive) / HOUR);
  if (hours < 1) return t('volunteer.activeRecently');
  if (hours < 24) return t('volunteer.activeHours', { count: digits(hours) });
  const days = Math.floor(hours / 24);
  return days <= 30 ? t('volunteer.activeDays', { count: digits(days) }) : t('volunteer.activeLongAgo');
}

function DonorRow({
  donor,
  now,
  phone,
  asking,
  onAsk,
  onReveal,
}: {
  donor: DonorResult;
  now: number;
  phone: string | undefined;
  asking: boolean;
  onAsk: () => void;
  onReveal: () => void;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const digits = (n: number) => (language === 'bn' ? toBanglaDigits(String(n)) : String(n));
  const area = donor.areaName[language];
  const active = activeWords(donor.lastActive, now, t, digits);
  const askButton = donor.canAsk ? (
    <Button
      label={t('volunteer.ask')}
      icon={Send}
      size="sm"
      loading={asking}
      onPress={onAsk}
      accessibilityHint={donor.firstName}
    />
  ) : null;
  // After "Reveal number": the contact card (call / WhatsApp / copy), and Ask still there if it applies.
  if (phone !== undefined)
    return (
      <ContactCard
        name={donor.firstName}
        role={t('contact.role.donor')}
        where={[groupLabel(donor.group), area].filter(Boolean).join(' · ')}
        phone={phone}
        action={askButton ?? undefined}
      />
    );
  return (
    <View className="gap-s3 rounded-md border border-line bg-app p-s4">
      <View className="flex-row flex-wrap items-center gap-s2">
        <Text variant="bodyStrong">{donor.firstName}</Text>
        <Chip label={groupLabel(donor.group)} tone="brand" />
        {donor.eligible ? (
          <Chip label={t('volunteer.eligible')} tone="success" icon={BadgeCheck} />
        ) : (
          <Chip label={t('volunteer.notEligible')} tone="warning" />
        )}
        {donor.alreadyNotified ? <Chip label={t('volunteer.asked')} tone="info" icon={Send} /> : null}
        {!donor.alreadyNotified && !donor.canAsk ? <Chip label={t('volunteer.cantAskNow')} /> : null}
        {donor.canBeCalled ? <Chip label={t('volunteer.canBeCalled')} tone="info" icon={Phone} /> : null}
      </View>
      <View className="flex-row flex-wrap items-center gap-s2">
        <Clock size={16} color={colors.text.muted} aria-hidden />
        <Text variant="small" tone="muted">
          {[area, active].filter(Boolean).join(' · ')}
        </Text>
      </View>
      {donor.canAsk || donor.canBeCalled ? (
        <View className="flex-row flex-wrap gap-s2">
          {askButton}
          {donor.canBeCalled ? (
            <Button
              label={t('volunteer.reveal')}
              icon={Phone}
              variant="secondary"
              size="sm"
              onPress={onReveal}
              accessibilityHint={donor.firstName}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** The panel itself, with no Convex calls of its own. */
export function FindDonorsPanel({
  view,
  now,
  handlers,
}: {
  view: Pick<VolunteerView, 'request' | 'asked' | 'searchArea'>;
  now: number;
  handlers: FindDonorsHandlers;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const toast = useToast();
  const { request, searchArea } = view;
  const [group, setGroup] = useState<GroupChoice>('compatible');
  const [area, setArea] = useState<Area>('thana');
  const [availableNow, setAvailableNow] = useState(true);
  const [eligibleNow, setEligibleNow] = useState(true);
  const [platelets, setPlatelets] = useState(request.component === 'platelets');
  const [results, setResults] = useState<DonorResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [asking, setAsking] = useState<DonorId | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [phones, setPhones] = useState<Partial<Record<DonorId, string>>>({});
  const [revealFor, setRevealFor] = useState<DonorResult | null>(null);

  const groups = searchableGroups(request.bloodGroup, request.component);
  const groupOptions = [
    { value: 'compatible' as const, label: t('volunteer.compatibleGroups') },
    ...groups.map((g) => ({ value: g, label: groupLabel(g) })),
  ];
  const areaOptions = [
    { value: 'thana' as const, label: searchArea.thana[language] },
    { value: 'district' as const, label: t('volunteer.wholeDistrictOf', { district: searchArea.district[language] }) },
  ];

  const search = async () => {
    setSearching(true);
    setBanner(null);
    try {
      const found = await handlers.search({
        ...(group === 'compatible' ? {} : { group }),
        ...(area === 'thana' ? { upazilaId: searchArea.upazilaId } : { districtId: searchArea.districtId }),
        availableNow,
        eligibleNow,
        platelets,
      });
      setResults(found);
    } catch (error) {
      const message = errorMessage(error);
      setBanner(message.code === 'ERR_RATE_LIMITED' ? t('volunteer.searchLimit') : errorText(message, t, language));
    } finally {
      setSearching(false);
    }
  };

  const ask = async (donor: DonorResult) => {
    setAsking(donor.donorProfileId);
    setBanner(null);
    try {
      await handlers.ask(donor.donorProfileId);
      setResults(
        (rows) =>
          rows?.map((row) =>
            row.donorProfileId === donor.donorProfileId ? { ...row, alreadyNotified: true, canAsk: false } : row,
          ) ?? null,
      );
      toast.show(t('common.sent'));
    } catch (error) {
      // The reason is the donor's own business (their choices, a block): the volunteer only learns "not now".
      const message = errorMessage(error);
      setBanner(message.code === 'ERR_NOT_ELIGIBLE' ? t('volunteer.cantAsk') : errorText(message, t, language));
    } finally {
      setAsking(null);
    }
  };

  return (
    <View className="gap-s4">
      <Text variant="heading">{t('volunteer.findDonors')}</Text>
      <View className="gap-s3 rounded-md border border-line bg-app p-s4">
        <Select label={t('volunteer.searchGroup')} value={group} options={groupOptions} onChange={setGroup} />
        <View className="gap-s2">
          <Text variant="bodyStrong">{t('volunteer.area')}</Text>
          <SegmentedTabs value={area} onChange={setArea} options={areaOptions} />
        </View>
        <SwitchRow label={t('volunteer.availableNow')} value={availableNow} onChange={setAvailableNow} />
        <SwitchRow label={t('volunteer.eligibleNow')} value={eligibleNow} onChange={setEligibleNow} />
        <SwitchRow label={t('volunteer.plateletsOnly')} value={platelets} onChange={setPlatelets} />
        <Button label={t('common.search')} icon={Search} loading={searching} onPress={() => void search()} block />
      </View>

      {banner ? <Banner kind="error" text={banner} /> : null}
      {results !== null && results.length === 0 ? <Banner kind="info" text={t('volunteer.noResults')} /> : null}
      {results !== null && results.length > 0 ? (
        <View className="gap-s3">
          {results.map((donor) => (
            <DonorRow
              key={donor.donorProfileId}
              donor={donor}
              now={now}
              phone={phones[donor.donorProfileId]}
              asking={asking === donor.donorProfileId}
              onAsk={() => void ask(donor)}
              onReveal={() => setRevealFor(donor)}
            />
          ))}
        </View>
      ) : null}

      {view.asked.length > 0 ? (
        <View className="gap-s2">
          <Text variant="bodyStrong">{t('volunteer.askedList')}</Text>
          <View className="flex-row flex-wrap gap-s2">
            {view.asked.map((donor) => (
              <Chip key={donor.donorProfileId} label={donor.firstName} tone="info" icon={Send} />
            ))}
          </View>
        </View>
      ) : null}

      <ReasonSheet
        open={revealFor !== null}
        title={revealFor ? `${t('volunteer.reveal')} · ${revealFor.firstName}` : t('volunteer.reveal')}
        confirmLabel={t('volunteer.reveal')}
        reasonLabel={t('volunteer.revealReason')}
        onClose={() => setRevealFor(null)}
        onConfirm={async (reason) => {
          if (!revealFor) return;
          const phone = await handlers.reveal(revealFor.donorProfileId, reason);
          setPhones((known) => ({ ...known, [revealFor.donorProfileId]: phone }));
          setRevealFor(null);
        }}
      />
    </View>
  );
}

/** Find donors on SCR-V03, wired to `volunteers.searchDonors` / `askDonor` / `revealOptInDonor`. */
export function FindDonors({ view, now }: { view: VolunteerView; now: number }) {
  const searchDonors = useMutation(api.volunteers.searchDonors);
  const askDonor = useMutation(api.volunteers.askDonor);
  const revealOptInDonor = useMutation(api.volunteers.revealOptInDonor);
  const requestId = view.request.requestId;
  return (
    <FindDonorsPanel
      view={view}
      now={now}
      handlers={{
        search: (filters) => searchDonors({ requestId, ...filters }),
        ask: async (donorProfileId) => {
          await askDonor({ requestId, donorProfileId });
        },
        reveal: async (donorProfileId, reason) => (await revealOptInDonor({ requestId, donorProfileId, reason })).phone,
      }}
    />
  );
}
