/**
 * SCR-O02 practice sign-in (D-R4): a small link, shown only while the practice area is on, opens a sheet with the
 * Practice ID and 6-digit PIN printed on the practice card (VAL-27). It signs in through Better Auth email + password
 * with the account's synthetic address; the server hook accepts only practice accounts and locks an ID after 5 wrong
 * PINs in 15 minutes.
 */
import { parsePracticeSignIn, practiceEmail } from '@convex/rules/practice';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Banner, Button, Input, Sheet, Text } from '@/components';
import { useAppConfig } from '@/lib/appConfig';
import { authClient } from '@/lib/convex';

import { FAILURE_KEY, practiceFailure, type Failure } from './practiceFailure';

export function PracticeSignIn() {
  const { t } = useTranslation();
  const config = useAppConfig();
  const [open, setOpen] = useState(false);
  const [id, setId] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);

  if (!config?.practiceAreaEnabled) return null;

  const close = () => {
    setOpen(false);
    setPin('');
    setFailure(null);
  };

  const submit = async () => {
    const parsed = parsePracticeSignIn(id, pin);
    if (!parsed) {
      setFailure('invalid');
      return;
    }
    setFailure(null);
    setBusy(true);
    try {
      const result = await authClient.signIn.email({ email: practiceEmail(parsed.practiceId), password: parsed.pin });
      // Success: the sign-in screen redirects once Convex sees the session.
      setFailure(practiceFailure(result.error));
    } catch {
      setFailure('error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button
        label={t('signin.practice')}
        variant="ghost"
        size="sm"
        className="self-center"
        onPress={() => setOpen(true)}
      />
      <Sheet
        open={open}
        onClose={close}
        title={t('signin.practice')}
        footer={
          <View className="gap-s2">
            <Button label={t('signin.title')} block loading={busy} onPress={() => void submit()} />
            <Button label={t('common.cancel')} variant="ghost" block onPress={close} />
          </View>
        }
      >
        <View className="gap-s4">
          <Text variant="small" tone="muted">
            {t('signin.practiceNote')}
          </Text>
          <Input
            label={t('signin.practiceId')}
            value={id}
            onChangeText={setId}
            autoCapitalize="characters"
            autoCorrect={false}
            autoComplete="off"
          />
          <Input
            label={t('signin.practicePin')}
            value={pin}
            onChangeText={setPin}
            keyboardType="number-pad"
            secureTextEntry
            autoComplete="off"
            onSubmitEditing={() => void submit()}
          />
          {failure ? <Banner kind="error" text={t(FAILURE_KEY[failure])} /> : null}
        </View>
      </Sheet>
    </>
  );
}
