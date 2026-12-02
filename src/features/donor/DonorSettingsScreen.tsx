/**
 * SCR-D05 · Alert & privacy settings · `/donor/settings` (F-308, F-404, US-D09, US-D16, Q-087). Always: platelets,
 * "I'll call them", "Volunteers may call me directly" and "Hide my donor profile" (asks first; a hidden donor gets no
 * requests). With `features.alertLimits`: the daily cap (S-20's range, from the server), quiet hours with the urgent
 * override, and the rare-group tip; "Only verified requests" also needs `features.slips`. Each change saves at once —
 * the screen moves first and moves back if the server refuses — with a toast (`donors.updateSettings`). Area, travel
 * range, gender and the last donation change in donor setup (SCR-D02). Loaded on demand (`lazyScreens.tsx`).
 */
import { api } from '@convex/_generated/api';
import { isClockTime } from '@convex/rules/time';
import { useMutation, useQuery } from 'convex/react';
import type { FunctionArgs } from 'convex/server';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  Banner,
  Button,
  Dialog,
  ErrorState,
  ListGroup,
  ListRow,
  Screen,
  SkeletonCard,
  Stepper,
  SwitchRow,
  Text,
  TimeField,
  useLanguage,
  useToast,
} from '@/components';
import { Pencil } from '@/components/icons';
import { useAppConfig } from '@/lib/appConfig';
import { toBanglaDigits } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';

type Changes = FunctionArgs<typeof api.donors.updateSettings>;
type QuietField = 'quietStart' | 'quietEnd';

/** The rare groups SCR-D05's tip is for. */
const RARE_GROUPS: readonly string[] = ['O-', 'A-', 'B-', 'AB-'];

function Group({ children }: { children: ReactNode }) {
  return <View className="gap-s3 rounded-md border border-line bg-app p-s4">{children}</View>;
}

export function DonorSettingsScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const toast = useToast();
  const config = useAppConfig();
  const mine = useQuery(api.donors.getMine);
  // Optimistic: the switch moves at once; Convex puts it back if the server refuses.
  const update = useMutation(api.donors.updateSettings).withOptimisticUpdate((store, changes) => {
    const current = store.getQuery(api.donors.getMine, {});
    if (current) store.setQuery(api.donors.getMine, {}, { ...current, donor: { ...current.donor, ...changes } });
  });
  const [hiding, setHiding] = useState(false);
  // What a time field shows while it is being changed (the browser's field can be empty half-way).
  const [drafts, setDrafts] = useState<Partial<Record<QuietField, string>>>({});

  const save = async (changes: Changes) => {
    try {
      await update(changes);
      toast.show(t('donorSettings.saved'));
    } catch (error) {
      const message = errorMessage(error);
      toast.show(t(message.key, message.params ?? {}));
    }
  };

  const title = t('donorSettings.title');
  if (mine === undefined) {
    return (
      <Screen title={title}>
        <SkeletonCard />
        <SkeletonCard />
      </Screen>
    );
  }
  if (mine === null) {
    return (
      <Screen title={title}>
        <ErrorState code="ERR_NOT_FOUND" />
      </Screen>
    );
  }

  const { donor, alertCapRange } = mine;
  const limitsOn = config?.features.alertLimits === true;
  const verifiedOnlyOn = limitsOn && config?.features.slips === true;
  const inDigits = (text: string) => (language === 'bn' ? toBanglaDigits(text) : text);

  const step = (delta: 1 | -1) => {
    const next = Math.min(alertCapRange.max, Math.max(alertCapRange.min, donor.alertCapPerDay + delta));
    if (next !== donor.alertCapPerDay) void save({ alertCapPerDay: next });
  };

  /** Saves a whole "HH:mm"; the field keeps what was typed until then. */
  const changeQuiet = (field: QuietField) => (hm: string) => {
    // Shown until saved (or, back at the saved time, not needed).
    const settled = () =>
      setDrafts(({ [field]: shown, ...rest }) => (shown === hm ? rest : { ...rest, [field]: shown }));
    setDrafts((current) => ({ ...current, [field]: hm }));
    if (!isClockTime(hm)) return;
    if (hm === donor[field]) settled();
    else void save(field === 'quietStart' ? { quietStart: hm } : { quietEnd: hm }).finally(settled);
  };

  return (
    <Screen title={title}>
      <Group>
        <SwitchRow
          label={t('donor.setup.platelets')}
          helper={t('donor.setup.plateletsInfo')}
          value={donor.plateletOptIn}
          onChange={(on) => void save({ plateletOptIn: on })}
        />
        <SwitchRow
          label={t('donor.setup.callMode')}
          value={donor.callMode === 'donor_calls'}
          onChange={(on) => void save({ callMode: on ? 'donor_calls' : 'mutual' })}
        />
        <SwitchRow
          label={t('donorSettings.volunteersMayCall')}
          value={donor.volunteersMayCall}
          onChange={(on) => void save({ volunteersMayCall: on })}
        />
      </Group>

      {limitsOn ? (
        <Group>
          {donor.bloodGroup && RARE_GROUPS.includes(donor.bloodGroup) ? (
            <Banner kind="info" text={t('donorSettings.rareTip')} />
          ) : null}
          <Stepper
            label={t('donorSettings.maxAlerts')}
            value={donor.alertCapPerDay}
            min={alertCapRange.min}
            max={alertCapRange.max}
            onStep={step}
            valueText={inDigits(t('donorSettings.maxAlertsValue', { count: donor.alertCapPerDay }))}
            increaseLabel={t('donorSettings.maxAlertsIncrease')}
            decreaseLabel={t('donorSettings.maxAlertsDecrease')}
          />
          <Text variant="bodyStrong" accessibilityRole="header">
            {t('donorSettings.quietHours')}
          </Text>
          <View role="group" aria-label={t('donorSettings.quietHours')} className="flex-row flex-wrap gap-s3">
            <View className="min-w-40 flex-1">
              <TimeField
                label={t('donorSettings.quietFrom')}
                value={drafts.quietStart ?? donor.quietStart}
                onChange={changeQuiet('quietStart')}
              />
            </View>
            <View className="min-w-40 flex-1">
              <TimeField
                label={t('donorSettings.quietTo')}
                value={drafts.quietEnd ?? donor.quietEnd}
                onChange={changeQuiet('quietEnd')}
              />
            </View>
          </View>
          <SwitchRow
            label={t('donorSettings.urgentOverride')}
            value={donor.urgentOverride}
            onChange={(on) => void save({ urgentOverride: on })}
          />
          {verifiedOnlyOn ? (
            <SwitchRow
              label={t('donorSettings.verifiedOnly')}
              value={donor.verifiedRequestsOnly}
              onChange={(on) => void save({ verifiedRequestsOnly: on })}
            />
          ) : null}
        </Group>
      ) : null}

      <Group>
        <SwitchRow
          label={t('donorSettings.hide')}
          value={donor.hidden}
          {...(donor.hidden ? { helper: t('donorSettings.hideConfirm') } : {})}
          onChange={(on) => (on ? setHiding(true) : void save({ hidden: false }))}
        />
      </Group>

      <ListGroup>
        <ListRow label={t('donor.edit')} icon={Pencil} onPress={() => router.push('/donor/setup')} />
      </ListGroup>

      <Dialog
        open={hiding}
        onClose={() => setHiding(false)}
        title={t('donorSettings.hide')}
        footer={
          <>
            <Button
              block
              label={t('donorSettings.hide')}
              onPress={() => {
                setHiding(false);
                void save({ hidden: true });
              }}
            />
            <Button block variant="secondary" label={t('common.cancel')} onPress={() => setHiding(false)} />
          </>
        }
      >
        <Text>{t('donorSettings.hideConfirm')}</Text>
      </Dialog>
    </Screen>
  );
}
