/**
 * SCR-M05 · Share request · `/request/[id]/share` (F-1005, R11, Q-077) — the owner's appeal: the text to share
 * (editable) and the link, at once (`requests.shareInfo`); the picture (`requests.shareCard`, Cloudinary; **no phone
 * number** on it) when it is ready; "Add my number" (off; the owner's own number from their profile, added on this
 * device only — never sent anywhere by us) and Share / Copy link / Copy text. Every share or copy calls
 * `requests.markShared` (event `request_shared{how, withNumber}` — never the number). Only while the request still asks
 * for help: all bags arranged → `requestStatus.covered`, closed → `errors.ERR_REQUEST_CLOSED`; `features.sharedLinks`
 * off or not their own → "not found". No picture (Cloudinary not set up, or it failed) → `share.cardFailed`, and the
 * text and the link still work.
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { useAction, useMutation, useQuery } from 'convex/react';
import { useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Image, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Banner, Button, Input, Screen, Skeleton, SwitchRow, Text, useLanguage, useToast } from '@/components';
import { Copy } from '@/components/icons';
import { LinkIcon, Share } from '@/components/lazyIcons';
import { displayPhone } from '@/lib/phone';
import { copyText, shareOrCopy } from '@/lib/share';

type How = 'share' | 'copyLink' | 'copyText';
/** The picture for one language: its URL, or null when there is none (`share.cardFailed`). */
type Picture = { language: string; imageUrl: string | null };

/** The card's shape (1200 × 630, the size link previews use). */
const CARD_RATIO = 1200 / 630;

export function ShareScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const toast = useToast();
  const params = useLocalSearchParams<{ id: string }>();
  const requestId = params.id as Id<'requests'>;
  // Errors (not found, offline) go to the route's error screen.
  const info = useQuery(api.requests.shareInfo, { requestId, lang: language });
  const makeCard = useAction(api.requests.shareCard);
  const markShared = useMutation(api.requests.markShared);
  const me = useQuery(api.profiles.me);
  const [picture, setPicture] = useState<Picture | null>(null);
  // The text as the owner edited it, in the language it was made in (a new language starts from the new text).
  const [edited, setEdited] = useState<{ language: string; text: string } | null>(null);
  const [withNumber, setWithNumber] = useState(false);
  // A picture that would not load (the URL, so a new language's picture gets its own chance).
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const back = `/request/${requestId}` as Href;
  const live = info?.state === 'live';

  useEffect(() => {
    if (!live) return;
    let current = true;
    makeCard({ requestId, lang: language }).then(
      ({ imageUrl }) => {
        if (current) setPicture({ language, imageUrl });
      },
      // Covered or closed meanwhile (the query shows it), or no connection: no picture, the text still works.
      () => {
        if (current) setPicture({ language, imageUrl: null });
      },
    );
    return () => {
      current = false;
    };
  }, [makeCard, requestId, language, live]);

  const practice = me?.profile?.isDemo ?? false;
  const shell = (children: ReactNode, footer?: ReactNode) => (
    <Screen title={t('share.title')} backHref={back} practice={practice} footer={footer}>
      {children}
    </Screen>
  );

  if (info === undefined) {
    return shell(
      <View className="gap-s6">
        <Skeleton className="w-full rounded-md" style={{ aspectRatio: CARD_RATIO }} />
        <Skeleton className="h-24 w-full" />
      </View>,
    );
  }
  if (info.state !== 'live') {
    const reason = info.state === 'covered' ? t('requestStatus.covered') : t('errors.ERR_REQUEST_CLOSED');
    return shell(<Banner kind="info" text={reason} />);
  }

  const phone = me?.profile?.phone ?? null;
  const numberLine = phone ? t('share.myNumber', { phone: displayPhone(phone) }) : null;
  const text = edited?.language === language ? edited.text : info.text;
  const numberOn = withNumber && numberLine !== null;
  const finalText = numberOn ? `${text.trimEnd()}\n${numberLine}` : text;
  const canSendText = text.trim() !== '';
  const card = picture?.language === language ? picture : null;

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

  let image = <Skeleton className="w-full rounded-md" style={{ aspectRatio: CARD_RATIO }} />;
  if (card && (card.imageUrl === null || card.imageUrl === brokenUrl)) {
    image = <Banner kind="info" text={t('share.cardFailed')} />;
  } else if (card?.imageUrl) {
    image = (
      <Image
        source={{ uri: card.imageUrl }}
        accessibilityLabel={t('share.cardAlt')}
        accessibilityIgnoresInvertColors
        resizeMode="contain"
        onError={() => setBrokenUrl(card.imageUrl)}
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
            onPress={() => void copy('copyLink', info.link, false)}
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

  return shell(
    <View className="gap-s6">
      {image}
      <View className="gap-s4">
        <Input
          label={t('share.textLabel')}
          value={text}
          onChangeText={(value) => setEdited({ language, text: value })}
          multiline
        />
        {numberLine ? (
          <View className="gap-s1">
            <SwitchRow label={t('share.addMyNumber')} value={withNumber} onChange={setWithNumber} />
            {withNumber ? <Text variant="small">{numberLine}</Text> : null}
          </View>
        ) : null}
      </View>
    </View>,
    footer,
  );
}
