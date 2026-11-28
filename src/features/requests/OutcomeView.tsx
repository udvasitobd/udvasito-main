/**
 * SCR-M09 body (specs §3.2, F-502, G-19, Q-033): the family answers about each donor who held a confirmed place; a
 * donor answers about themselves, with `confirm.cooldownNote` (only their own "Yes, donated" pauses their alerts). A
 * final answer shows with **Change** while it can still be changed (S-18 days); "Not yet" keeps the three answers open.
 * No phone numbers here. The route (`app/(app)/confirm/[requestId].tsx`) loads `responses.outcomeView`.
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import type { FunctionReturnType } from 'convex/server';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Banner, Button, Text, useLanguage } from '@/components';
import { CircleCheck } from '@/components/icons';
import { requestLine } from '@/features/alerts/words';
import { errorMessage, errorText } from '@/lib/errors';
import { colors } from '@/theme/tokens';

export type OutcomeScreen = FunctionReturnType<typeof api.responses.outcomeView>;
export type Outcome = 'donated' | 'did_not_donate' | 'not_yet';

const ANSWERS = [
  { value: 'donated', key: 'confirm.yes', variant: 'primary' },
  { value: 'did_not_donate', key: 'confirm.no', variant: 'secondary' },
  { value: 'not_yet', key: 'confirm.notYet', variant: 'ghost' },
] as const;

const answerKey = (outcome: Outcome) => ANSWERS.find((a) => a.value === outcome)!.key;

/**
 * One question: the three answers, or — once settled — the answer with "Change" (while allowed). `who` names the donor
 * for screen readers on the family's list of several donors.
 */
function Question({
  outcome,
  canChange,
  who,
  onAnswer,
}: {
  outcome: Outcome | null;
  canChange: boolean;
  who?: string;
  onAnswer: (outcome: Outcome) => Promise<void>;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<Outcome | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const settled = outcome === 'donated' || outcome === 'did_not_donate';

  const answer = async (value: Outcome) => {
    setBusy(value);
    setFailure(null);
    try {
      await onAnswer(value);
      setEditing(false);
    } catch (error) {
      setFailure(errorText(errorMessage(error), t, language));
    } finally {
      setBusy(null);
    }
  };

  if (settled && !editing) {
    return (
      <View className="flex-row flex-wrap items-center gap-s3">
        <View className="min-h-touch flex-1 flex-row items-center gap-s2">
          <CircleCheck size={22} color={colors.status.success} aria-hidden />
          <Text variant="bodyStrong">{t(answerKey(outcome))}</Text>
        </View>
        {canChange ? (
          <Button
            label={t('common.change')}
            variant="ghost"
            size="sm"
            accessibilityLabel={who ? `${t('common.change')}, ${who}` : undefined}
            onPress={() => setEditing(true)}
          />
        ) : null}
      </View>
    );
  }

  return (
    <View className="gap-s2">
      {failure ? <Banner kind="error" text={failure} /> : null}
      {ANSWERS.map((a) => (
        <Button
          key={a.value}
          label={t(a.key)}
          variant={a.variant}
          block
          loading={busy === a.value}
          disabled={busy !== null && busy !== a.value}
          accessibilityLabel={who ? `${t(a.key)}, ${who}` : undefined}
          accessibilityState={{ selected: outcome === a.value }}
          onPress={() => void answer(a.value)}
        />
      ))}
    </View>
  );
}

/** The question(s) for the caller; `onAnswer` records one answer (`responses.recordOutcome`). */
export function OutcomeView({
  view,
  onAnswer,
}: {
  view: OutcomeScreen;
  onAnswer: (responseId: Id<'responses'>, outcome: Outcome) => Promise<void>;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const place = view.request.place[language] || view.request.area[language];

  return (
    <>
      <View className="gap-s1">
        <Text variant="heading" accessibilityRole="header">
          {t('confirm.title')}
        </Text>
        <Text tone="muted">{requestLine(view.request, place, t)}</Text>
      </View>
      {view.as === 'donor' ? (
        <View className="gap-s4">
          {view.mine.outcome === 'donated' ? <Banner kind="success" text={t('confirm.thanks')} /> : null}
          <Question
            outcome={view.mine.outcome}
            canChange={view.mine.canChange}
            onAnswer={(outcome) => onAnswer(view.mine.responseId, outcome)}
          />
          <Text tone="muted">{t('confirm.cooldownNote')}</Text>
        </View>
      ) : (
        view.donors.map((donor) => (
          <View key={donor.responseId} className="gap-s3 rounded-md border border-line bg-app p-s4">
            <Text variant="bodyStrong">{donor.firstName}</Text>
            <Question
              outcome={donor.outcome}
              canChange={donor.canChange}
              who={donor.firstName}
              onAnswer={(outcome) => onAnswer(donor.responseId, outcome)}
            />
          </View>
        ))
      )}
    </>
  );
}
