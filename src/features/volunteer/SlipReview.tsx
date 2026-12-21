/**
 * The slip check (SCR-V04, SCR-V03 item 5, US-V05, Q-081): the photo from `GET /slip/<requestId>` with the person's
 * sign-in — never a public link, and every view by a volunteer or admin is audited on the server — shown in the app,
 * fitted to the screen with **Zoom in** / **Fit to screen**, the watermark across it and no download or share; then
 * **Looks genuine — verify** or **Can't verify** with a reason (VAL-18) the family sees. The photo is loaded only
 * when this is on screen, and kept only in memory.
 */
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { useMutation } from 'convex/react';
import { useEffect, useState } from 'react';
import { Image, ScrollView, View, type LayoutChangeEvent } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, ErrorState, SkeletonCard, Text, useLanguage, useToast } from '@/components';
import { BadgeCheck } from '@/components/icons';
import { ReasonSheet } from '@/features/admin/ReasonSheet';
import { authClient, CONVEX_SITE_URL } from '@/lib/convex';
import { errorMessage, errorText } from '@/lib/errors';
import { colors } from '@/theme/tokens';

type Photo = { state: 'loading' } | { state: 'failed'; code: string } | { state: 'shown'; uri: string; ratio: number };

/** A slip that can't be measured is shown as a portrait page. */
const PAGE_RATIO = 3 / 4;
const ZOOM = 2;
const WATERMARK_LINES = 4;

const asDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('read failed'));
    reader.readAsDataURL(blob);
  });

const sizeOf = (uri: string) =>
  new Promise<number>((resolve) => {
    Image.getSize(
      uri,
      (width, height) => resolve(width > 0 && height > 0 ? width / height : PAGE_RATIO),
      () => resolve(PAGE_RATIO),
    );
  });

/** The photo, or the error code the server sent (`{ error: "ERR_…" }`). */
async function loadPhoto(requestId: Id<'requests'>): Promise<Photo> {
  try {
    const { data } = await authClient.convex.token({ fetchOptions: { throw: false } });
    if (!data?.token) return { state: 'failed', code: 'ERR_UNAUTHENTICATED' };
    const response = await fetch(`${CONVEX_SITE_URL}/slip/${requestId}`, {
      headers: { Authorization: `Bearer ${data.token}` },
      cache: 'no-store',
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: unknown } | null;
      const code = typeof body?.error === 'string' && /^ERR_[A-Z_]+$/.test(body.error) ? body.error : 'ERR_INTERNAL';
      return { state: 'failed', code };
    }
    const uri = await asDataUrl(await response.blob());
    return { state: 'shown', uri, ratio: await sizeOf(uri) };
  } catch {
    return { state: 'failed', code: 'ERR_INTERNAL' };
  }
}

/** The watermark across the photo; it scales with it and never takes a touch. */
function Watermark() {
  const { t } = useTranslation();
  return (
    <View pointerEvents="none" className="absolute inset-0 justify-around overflow-hidden" aria-hidden>
      {Array.from({ length: WATERMARK_LINES }, (_, index) => (
        <Text
          key={index}
          variant="bodyStrong"
          numberOfLines={1}
          className="text-center"
          style={{
            transform: [{ rotate: '-24deg' }],
            opacity: 0.5,
            color: colors.brand.primary,
            textShadowColor: colors.text.inverse,
            textShadowRadius: 3,
          }}
        >
          {t('admin.slips.watermark')}
        </Text>
      ))}
    </View>
  );
}

export function SlipReview({ requestId, onDone }: { requestId: Id<'requests'>; onDone?: () => void }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const toast = useToast();
  const review = useMutation(api.slips.review);
  const [photo, setPhoto] = useState<Photo>({ state: 'loading' });
  const [width, setWidth] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let shown = true;
    void loadPhoto(requestId).then((result) => {
      if (shown) setPhoto(result);
    });
    return () => {
      shown = false;
    };
  }, [requestId, attempt]);
  const retry = () => {
    setPhoto({ state: 'loading' });
    setAttempt(attempt + 1);
  };

  const done = () => {
    toast.show(t('audit.slip_reviewed'));
    onDone?.();
  };
  const approve = async () => {
    setBusy(true);
    try {
      await review({ requestId, decision: 'approve' });
      done();
    } catch (error) {
      toast.show(errorText(errorMessage(error), t, language));
    } finally {
      setBusy(false);
    }
  };
  const reject = async (reason: string) => {
    await review({ requestId, decision: 'reject', reason });
    setRejecting(false);
    done();
  };

  let picture;
  if (photo.state === 'loading') picture = <SkeletonCard />;
  else if (photo.state === 'failed') picture = <ErrorState code={photo.code} onRetry={retry} small />;
  else {
    const shownWidth = width * (zoomed ? ZOOM : 1);
    const frame = { width: shownWidth, height: shownWidth / photo.ratio };
    picture = (
      <View className="gap-s2">
        <ScrollView horizontal scrollEnabled={zoomed} className="rounded-md border border-line bg-surface">
          <View style={frame}>
            <Image
              source={{ uri: photo.uri }}
              style={frame}
              resizeMode="contain"
              accessibilityLabel={t('admin.slips.photoAlt')}
            />
            <Watermark />
          </View>
        </ScrollView>
        <Button
          label={zoomed ? t('admin.slips.fit') : t('admin.slips.zoomIn')}
          variant="ghost"
          onPress={() => setZoomed(!zoomed)}
          block
        />
      </View>
    );
  }

  return (
    <View className="gap-s3" onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}>
      {width > 0 ? picture : null}
      <Button
        label={t('slips.approve')}
        icon={BadgeCheck}
        loading={busy}
        disabled={photo.state !== 'shown'}
        onPress={() => void approve()}
        block
      />
      <Button
        label={t('slips.reject')}
        variant="secondary"
        disabled={busy || photo.state !== 'shown'}
        onPress={() => setRejecting(true)}
        block
      />
      <ReasonSheet
        open={rejecting}
        title={t('slips.reject')}
        confirmLabel={t('slips.reject')}
        note={t('admin.slips.rejectNote')}
        onClose={() => setRejecting(false)}
        onConfirm={reject}
        danger
      />
    </View>
  );
}
