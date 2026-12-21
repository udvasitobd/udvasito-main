/**
 * The team's written pages (src/content/generated), loaded on demand: the legal texts and the learn pages. A text
 * loaded once stays for the session, in both languages.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';

import { content } from '@/content/generated';
import type { ContentDoc } from '@/lib/content';
import { trackLoad } from '@/lib/pendingLoads';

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

export type ContentDocState = { doc: ContentDoc | undefined; failed: boolean; retry: () => void };

/** The page with this id; `null`: nothing is loaded yet. */
export function useContentDoc(id: string | null): ContentDocState {
  const read = () => (id ? loaded.get(id) : undefined);
  const doc = useSyncExternalStore(subscribe, read, read);
  const [failedId, setFailedId] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!id || loaded.has(id)) return;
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
