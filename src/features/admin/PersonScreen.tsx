/**
 * SCR-A05 · Person (specs §3 SCR-A05, stories A05, A14; Q-043): age (never the date of birth), role, status,
 * language, joined, the number **hidden**, donor and volunteer summaries, activity counts and consents. Actions are
 * the ones the server allows this admin (`can`): Reveal number, Change role, Suspend / Ban / Restore — each with a
 * reason, each in the audit log. A revealed number lives only in this screen's memory.
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { SUSPEND_DAYS, type AssignableRole } from '@convex/rules/people';
import { useMutation, useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  Banner,
  Button,
  Chip,
  ChoiceGroup,
  ContactCard,
  Screen,
  SkeletonCard,
  Text,
  useLanguage,
  useToast,
} from '@/components';
import { BadgeCheck, CircleAlert } from '@/components/icons';
import { formatDhakaDate, formatDhakaDateTime } from '@/lib/dates';
import { intlLocale } from '@/lib/language';

import { ReasonSheet } from './ReasonSheet';
import { areaLabel, consentKey, donorGroupWords, languageKey, roleKey, statusKey, volunteerStatusKey } from './words';

type Action = 'reveal' | 'role' | 'suspend' | 'ban' | 'restore' | null;
const DAY = 24 * 60 * 60 * 1000;

export function PersonScreen({ profileId }: { profileId: Id<'profiles'> }) {
  const { t } = useTranslation();
  const person = useQuery(api.admin.people.get, { profileId });

  if (person === undefined) {
    return (
      <Screen title={t('admin.people')}>
        <SkeletonCard />
        <SkeletonCard />
      </Screen>
    );
  }
  return <PersonView person={person} />;
}

export type Person = FunctionReturnType<typeof api.admin.people.get>;

export function PersonView({ person }: { person: Person }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const toast = useToast();
  const number = new Intl.NumberFormat(intlLocale(language));
  const revealPhone = useMutation(api.admin.people.revealPhone);
  const setRole = useMutation(api.admin.people.setRole);
  const setStatus = useMutation(api.admin.people.setStatus);

  const [action, setAction] = useState<Action>(null);
  const [phone, setPhone] = useState<string | null>(null);
  const [role, setRoleChoice] = useState<AssignableRole | null>(null);
  const [days, setDays] = useState<string | null>(null);

  const done = () => {
    setAction(null);
    toast.show(t('admin.done'));
  };
  const statusTone = person.status === 'active' ? 'success' : 'warning';
  const canRestore = person.can.status && person.status !== 'active';
  const canSuspend = person.can.status && (person.status === 'active' || person.status === 'frozen');
  const canBan = person.can.status && person.status !== 'banned';

  return (
    <Screen title={person.name}>
      <View className="flex-row flex-wrap gap-s2">
        <Chip label={t(roleKey(person.role))} tone="info" />
        <Chip label={t(statusKey(person.status))} tone={statusTone} />
        <Chip
          label={t(person.phoneVerified ? 'admin.phoneVerified' : 'admin.phoneNotVerified')}
          tone={person.phoneVerified ? 'success' : 'warning'}
          icon={person.phoneVerified ? BadgeCheck : CircleAlert}
        />
        {person.practiceId !== null ? <Chip label={`${t('common.demo')} ${person.practiceId}`} tone="warning" /> : null}
      </View>
      {person.status !== 'active' && person.statusReason ? (
        <Banner
          kind="warning"
          text={[
            person.statusReason,
            person.statusUntil !== null
              ? t('admin.until', { date: formatDhakaDateTime(person.statusUntil, language) })
              : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        />
      ) : null}

      <View className="gap-s1">
        <Text>{t('admin.age', { age: number.format(person.age) })}</Text>
        <Text>{`${t('settings.language')}: ${t(languageKey(person.language))}`}</Text>
        <Text tone="muted">{t('admin.joined', { date: formatDhakaDate(person.joinedAt, language) })}</Text>
      </View>

      {phone ? (
        <ContactCard name={person.name} role={t(roleKey(person.role))} phone={phone} />
      ) : (
        <View className="flex-row flex-wrap items-center gap-s3">
          <Text tone="muted" className="flex-1">
            {t('admin.phoneHidden')}
          </Text>
          {person.can.reveal ? (
            <Button label={t('admin.reveal')} size="sm" variant="secondary" onPress={() => setAction('reveal')} />
          ) : null}
        </View>
      )}

      {person.donor ? (
        <Section title={t('admin.donor')}>
          <View className="flex-row flex-wrap gap-s2">
            <Chip label={donorGroupWords(person.donor.bloodGroup, t)} tone="brand" />
            <Chip
              label={
                person.donor.availability === 'paused' && person.donor.pausedUntil !== null
                  ? t('donor.paused', { date: formatDhakaDate(person.donor.pausedUntil, language) })
                  : t(person.donor.availability === 'available' ? 'donor.available' : 'donor.unavailable')
              }
            />
          </View>
        </Section>
      ) : null}

      {person.volunteer ? (
        <Section title={t('admin.volunteer')}>
          <Chip label={t(volunteerStatusKey(person.volunteer.status))} tone="info" />
          <View className="flex-row flex-wrap gap-s2">
            {person.volunteer.areas.map((area) => (
              <Chip key={area._id} label={areaLabel(area, language, t)} />
            ))}
          </View>
          {person.volunteer.institution ? <Text variant="small">{person.volunteer.institution}</Text> : null}
        </Section>
      ) : null}

      <Section title={t('admin.activity')}>
        <Text>{t('admin.requestsCount', { n: number.format(person.counts.requests) })}</Text>
        <Text>{t('admin.responsesCount', { n: number.format(person.counts.responses) })}</Text>
        <Text>{t('admin.reportsCount', { n: number.format(person.counts.reports) })}</Text>
        <View className="items-start">
          <Button
            label={t('admin.auditForPerson')}
            size="sm"
            variant="ghost"
            onPress={() => router.push({ pathname: '/admin/audit', params: { actor: person.profileId } })}
          />
        </View>
      </Section>

      {person.consents.length > 0 ? (
        <Section title={t('admin.consents')}>
          {person.consents.map((consent) => (
            <View key={`${consent.kind}-${consent.version}`}>
              <Text variant="bodyStrong">{t(consentKey(consent.kind))}</Text>
              <Text variant="small" tone="muted">
                {t('admin.consentLine', {
                  version: consent.version,
                  date: formatDhakaDate(consent.acceptedAt, language),
                })}
              </Text>
            </View>
          ))}
        </Section>
      ) : null}

      {person.can.roles.length > 0 || person.can.status ? (
        <View className="flex-row flex-wrap gap-s2">
          {person.can.roles.length > 0 ? (
            <Button
              label={t('admin.changeRole')}
              size="sm"
              variant="secondary"
              onPress={() => {
                setRoleChoice(null);
                setAction('role');
              }}
            />
          ) : null}
          {canRestore ? (
            <Button label={t('admin.restore')} size="sm" variant="secondary" onPress={() => setAction('restore')} />
          ) : null}
          {canSuspend ? (
            <Button
              label={t('admin.suspend')}
              size="sm"
              variant="danger"
              onPress={() => {
                setDays(null);
                setAction('suspend');
              }}
            />
          ) : null}
          {canBan ? (
            <Button label={t('admin.ban')} size="sm" variant="danger" onPress={() => setAction('ban')} />
          ) : null}
        </View>
      ) : null}

      <ReasonSheet
        open={action === 'reveal'}
        title={t('admin.reveal')}
        confirmLabel={t('admin.reveal')}
        note={t('admin.revealNote')}
        onClose={() => setAction(null)}
        onConfirm={async (reason) => {
          const result = await revealPhone({ profileId: person.profileId, reason });
          setPhone(result.phone);
          setAction(null);
        }}
      />
      <ReasonSheet
        open={action === 'role'}
        title={t('admin.changeRole')}
        confirmLabel={t('common.save')}
        ready={role !== null && role !== person.role}
        onClose={() => setAction(null)}
        onConfirm={async (reason) => {
          if (role === null) return;
          await setRole({ profileId: person.profileId, role, reason });
          done();
        }}
      >
        <ChoiceGroup
          label={t('admin.changeRole')}
          labelHidden
          layout="column"
          value={role ?? (person.role === 'superadmin' ? null : person.role)}
          options={person.can.roles.map((value) => ({ value, label: t(roleKey(value)) }))}
          onChange={setRoleChoice}
        />
      </ReasonSheet>
      <ReasonSheet
        open={action === 'suspend'}
        title={t('admin.suspend')}
        confirmLabel={t('admin.suspend')}
        danger
        ready={days !== null}
        onClose={() => setAction(null)}
        onConfirm={async (reason) => {
          if (days === null) return;
          await setStatus({
            profileId: person.profileId,
            status: 'suspended',
            reason,
            until: Date.now() + Number(days) * DAY,
          });
          done();
        }}
      >
        <ChoiceGroup
          label={t('admin.suspendFor')}
          value={days}
          options={SUSPEND_DAYS.map((n) => ({ value: String(n), label: t('admin.days', { n: number.format(n) }) }))}
          onChange={setDays}
        />
      </ReasonSheet>
      <ReasonSheet
        open={action === 'ban'}
        title={t('admin.ban')}
        confirmLabel={t('admin.ban')}
        danger
        onClose={() => setAction(null)}
        onConfirm={async (reason) => {
          await setStatus({ profileId: person.profileId, status: 'banned', reason });
          done();
        }}
      />
      <ReasonSheet
        open={action === 'restore'}
        title={t('admin.restore')}
        confirmLabel={t('admin.restore')}
        onClose={() => setAction(null)}
        onConfirm={async (reason) => {
          await setStatus({ profileId: person.profileId, status: 'active', reason });
          done();
        }}
      />
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-s2">
      <Text variant="title" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}
