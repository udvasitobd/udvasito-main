/**
 * SCR-P06 / SCR-P07 body: the version line (`legal.version`, Q-012) and the team's Markdown in the app language.
 * Used by /privacy, /terms and the welcome screen's sheets. Renders nothing until the legal files exist (Q-009).
 * The texts load on demand (src/content/generated): a skeleton shows meanwhile, and "Try again" if the network
 * dropped. A text loaded once stays for the session, in both languages.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ErrorState, Markdown, SkeletonCard, Text, useLanguage } from '@/components';
import { content } from '@/content/generated';
import { legalId, legalReady, type ContentDoc, type LegalPage } from '@/lib/content';
import { formatCalendarDate } from '@/lib/dates';
import { trackLoad } from '@/lib/pendingLoads';

/** True once the four legal files are in the build. */
export const LEGAL_READY = legalReady(content);

// The texts loaded so far, read through useSyncExternalStore: the React Compiler memoises plain reads of
// module state during render, so a text that arrived later would never show.
const loaded = new Map<string, ContentDoc>();
const pending = new Map<string, Promise<ContentDoc>>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** One fetch per text, however many screens ask; a failed one is tried again on the next ask. */
function loadDoc(id: string): Promise<ContentDoc> {
  const load = content[id];
  if (!load) return Promise.reject(new Error(`No content ${id}`));
  let promise = pending.get(id);
  if (!promise) {
    promise = trackLoad(load()).then(
      (doc) => {
        loaded.set(id, doc);
        pending.delete(id);
        listeners.forEach((listener) => listener());
        return doc;
      },
      (error: unknown) => {
        pending.delete(id);
        throw error;
      },
    );
    pending.set(id, promise);
  }
  return promise;
}

export type LegalDocState = { doc: ContentDoc | undefined; failed: boolean; retry: () => void };

/** `page` null: nothing is loaded yet (a sheet that is closed). */
export function useLegalDoc(page: LegalPage | null): LegalDocState {
  const language = useLanguage();
  const id = page ? legalId(page, language) : null;
  const read = () => (LEGAL_READY && id ? loaded.get(id) : undefined);
  const doc = useSyncExternalStore(subscribe, read, read);
  const [failedId, setFailedId] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!LEGAL_READY || !id || loaded.has(id)) return;
    let live = true;
    loadDoc(id).catch(() => {
      if (live) setFailedId(id);
    });
    return () => {
      live = false;
    };
  }, [id, attempt]);

  return {
    doc,
    failed: !doc && id !== null && failedId === id,
    retry: () => {
      setFailedId(null);
      setAttempt((n) => n + 1);
    },
  };
}

export function LegalDoc({ page, showTitle = true }: { page: LegalPage; showTitle?: boolean }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { doc, failed, retry } = useLegalDoc(page);
  if (!LEGAL_READY) return null;
  if (failed) return <ErrorState small onRetry={retry} />;
  if (!doc) {
    return (
      <View aria-busy className="gap-s4">
        <SkeletonCard />
        <SkeletonCard />
      </View>
    );
  }
  const { version, effective } = doc.meta ?? {};
  return (
    <View className="gap-s4">
      {showTitle ? (
        <Text variant="title" accessibilityRole="header">
          {doc.title}
        </Text>
      ) : null}
      {version && effective ? (
        <Text variant="small" tone="muted">
          {t('legal.version', { version, date: formatCalendarDate(effective, language) })}
        </Text>
      ) : null}
      <Markdown doc={doc} hideTitle />
    </View>
  );
}
