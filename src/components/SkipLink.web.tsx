/**
 * "Skip to main content", the first stop of the Tab key on a page (WCAG 2.4.1, Q-005). Out of sight until it has the
 * focus; following it moves the focus into the page's main area, past the header. A real `<a>`: React Native Web leaves
 * the Enter key of a link to the browser.
 */
import { useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { View } from 'react-native';

import type { MainArea } from './SkipLink';
import { Text } from './Text';

/** Props for the page's main area: it can take the focus, but isn't a stop of its own. */
export function useMainArea(): MainArea {
  const ref = useRef<View>(null);
  const id = useId();
  return { ref, id, role: 'main', tabIndex: -1 };
}

export function SkipLink({ main }: { main: MainArea }) {
  const { t } = useTranslation();
  return (
    <a
      href={`#${main.id}`}
      onClick={(event) => {
        // Move the focus only: the address stays as it is, so Back and shared links don't change.
        event.preventDefault();
        main.ref?.current?.focus();
      }}
      className="absolute left-s2 top-s2 z-50 flex min-h-touch -translate-y-[200px] items-center rounded-md border-2 border-brand-navy bg-app px-s4 focus:translate-y-0"
    >
      <Text variant="bodyStrong">{t('common.skipToContent')}</Text>
    </a>
  );
}
