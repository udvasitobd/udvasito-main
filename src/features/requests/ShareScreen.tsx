/**
 * SCR-M05 · Share request · `/request/[id]/share` (F-1005, R11, Q-077) — the owner's appeal: the picture
 * (`requests.shareCard`, Cloudinary; **no phone number** on it), the text to share (editable), "Add my number" (off;
 * the owner's own number from their profile, added on this device only — never sent anywhere by us) and
 * Share / Copy link / Copy text. Every share or copy calls `requests.markShared` (event `request_shared{how,
 * withNumber}` — never the number). Only while the request is open and `features.sharedLinks` is on: otherwise
 * "not found" (ERR_NOT_FOUND) or the closed text (ERR_REQUEST_CLOSED). No picture (Cloudinary not set up, or it
 * failed) → `share.cardFailed`, and the text and the link still work.
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { useAction, useMutation, useQuery } from 'convex/react';
import { useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  Banner,
  Button,
  ErrorState,
  Input,
  Screen,
  Skeleton,
  SwitchRow,
  Text,
  useLanguage,
  useToast,
} from '@/components';
import { NotFound } from '@/components/NotFound';
import { Copy } from '@/components/icons';
import { LinkIcon, Share } from '@/components/lazyIcons';
import { errorMessage } from '@/lib/errors';
import { displayPhone } from '@/lib/phone';
import { copyText, shareOrCopy } from '@/lib/share';

type Card = { imageUrl: string | null; text: string; link: string };
type How = 'share' | 'copyLink' | 'copyText';
/** One answer from `shareCard`, for the language and attempt it was asked for. */
type Made = { key: string; card: Card } | { key: string; error: unknown };

/** The card's shape (1200 × 630, the size link previews use). */
const CARD_RATIO = 1200 / 630;

export function ShareScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const toast = useToast();
  const params = useLocalSearchParams<{ id: string }>();
  const requestId = params.id as Id<'requests'>;
  const makeCard = useAction(api.requests.shareCard);
  const markShared = useMutation(api.requests.markShared);
  const me = useQuery(api.profiles.me);
  const [attempt, setAttempt] = useState(0);
  const [made, setMade] = useState<Made | null>(null);
  // The text as the owner edited it, for the card it was edited on (a new language starts from the new text).
  const [edited, setEdited] = useState<{ key: string; text: string } | null>(null);
  const [withNumber, setWithNumber] = useState(false);
  const [pictureBroken, setPictureBroken] = useState(false);
  const back = `/request/${requestId}` as Href;
  const key = `${language}:${attempt}`;

  useEffect(() => {
    let live = true;
    makeCard({ requestId, lang: language }).then(
      (card) => {
        if (live) setMade({ key, card });
      },
      (error: unknown) => {
        if (live) setMade({ key, error });
      },
    );
    return () => {
      live = false;
    };
  }, [makeCard, requestId, language, key]);

  const current = made?.key === key ? made : null;
  const card = current && 'card' in current ? current.card : null;
  const failure = current && 'error' in current ? errorMessage(current.error) : null;
  if (failure?.code === 'ERR_NOT_FOUND') return <NotFound />;

  const practice = me?.profile?.isDemo ?? false;
  const phone = me?.profile?.phone ?? null;
  const numberLine = phone ? t('share.myNumber', { phone: displayPhone(phone) }) : null;
  const text = edited?.key === key ? edited.text : (card?.text ?? '');
  const numberOn = withNumber && numberLine !== null;
  const finalText = numberOn ? `${text.trimEnd()}\n${numberLine}` : text;
  const canSendText = card !== null && text.trim() !== '';

  // Only a share or copy that happened is counted; the event never carries the number itself.
  const record = (how: How, number: boolean) => {
    markShared({ requestId, how, withNumber: number }).catch(() => undefined);
  };
  const share = async () => {
    const outcome = await shareOrCopy(finalText);
    if (outcome === 'copied') toast.show(t('common.copied'));
    if (outcome === 'shared') record('share', numberOn);
    if (outcome === 'copied') record('copyText', numberOn);
  };
  const copy = async (how: Exclude<How, 'share'>, value: string, number: boolean) => {
    if (!(await copyText(value))) return;
    toast.show(t('common.copied'));
    record(how, number);
  };

  if (failure) {
    return (
      <Screen title={t('share.title')} backHref={back} practice={practice}>
        {failure.code === 'ERR_REQUEST_CLOSED' ? (
          <Banner kind="info" text={t('errors.ERR_REQUEST_CLOSED')} />
        ) : (
          <ErrorState
            error={current && 'error' in current ? current.error : null}
            onRetry={() => setAttempt((n) => n + 1)}
          />
        )}
      </Screen>
    );
  }

  let picture = <Skeleton className="w-full rounded-md" style={{ aspectRatio: CARD_RATIO }} />;
  if (card && (card.imageUrl === null || pictureBroken)) {
    picture = <Banner kind="info" text={t('share.cardFailed')} />;
  } else if (card?.imageUrl) {
    picture = (
      <Image
        source={{ uri: card.imageUrl }}
        accessibilityLabel={t('share.cardAlt')}
        accessibilityIgnoresInvertColors
        resizeMode="contain"
        onError={() => setPictureBroken(true)}
        className="w-full rounded-md bg-surface"
        style={{ aspectRatio: CARD_RATIO }}
      />
    );
  }

  const footer = (
    <View className="gap-s2">
      <Button label={t('share.share')} icon={Share} block disabled={!canSendText} onPress={() => void share()} />
      <View className="flex-row flex-wrap gap-s2">
        <View className="min-w-[140px] flex-1">
          <Button
            label={t('share.copyLink')}
            icon={LinkIcon}
            variant="secondary"
            block
            disabled={card === null}
            onPress={() => {
              if (card) void copy('copyLink', card.link, false);
            }}
          />
        </View>
        <View className="min-w-[140px] flex-1">
          <Button
            label={t('share.copyText')}
            icon={Copy}
            variant="secondary"
            block
            disabled={!canSendText}
            onPress={() => void copy('copyText', finalText, numberOn)}
          />
        </View>
      </View>
    </View>
  );

  return (
    <Screen title={t('share.title')} backHref={back} practice={practice} footer={footer}>
      <View className="gap-s6">
        {picture}
        {card ? (
          <View className="gap-s4">
            <Input
              label={t('share.textLabel')}
              value={text}
              onChangeText={(value) => setEdited({ key, text: value })}
              multiline
            />
            {numberLine ? (
              <View className="gap-s1">
                <SwitchRow label={t('share.addMyNumber')} value={withNumber} onChange={setWithNumber} />
                {withNumber ? <Text variant="small">{numberLine}</Text> : null}
              </View>
            ) : null}
          </View>
        ) : (
          <View className="gap-s3">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-6 w-3/4" />
          </View>
        )}
      </View>
    </Screen>
  );
}
