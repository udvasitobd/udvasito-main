/** `/privacy` and `/terms` (SCR-P06 / SCR-P07): public pages; "not found" until the legal files exist (Q-009). */
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components';
import { NotFound } from '@/components/NotFound';
import type { LegalPage } from '@/lib/content';

import { LEGAL_READY, LegalDoc, useLegalDoc } from './LegalDoc';

export function LegalScreen({ page }: { page: LegalPage }) {
  const { t } = useTranslation();
  const { doc } = useLegalDoc(page);
  if (!LEGAL_READY) return <NotFound />;
  // The footer link's name stands in for the title while the text loads.
  const title = doc?.title ?? t(page === 'privacy' ? 'landing.privacy' : 'landing.terms');
  return (
    <Screen title={title} backHref="/">
      <LegalDoc page={page} showTitle={false} />
    </Screen>
  );
}
