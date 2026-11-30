/**
 * `/` — SCR-P01. On the web a visitor without a sign-in in this browser sees the landing page at once (it waits for
 * nothing); a signed-in one goes to Home (Q-072) — while the session is checked they see the loading screen, never
 * the public page they could tap into. In the app there is no landing page: first open goes to the welcome screen
 * (SCR-O01), otherwise Home when signed in, sign-in when not.
 */
import { useConvexAuth } from 'convex/react';
import { Redirect } from 'expo-router';
import { Platform } from 'react-native';

import { LoadingScreen } from '@/features/account/Gate';
import { LEGAL_READY } from '@/features/legal/LegalDoc';
import { Landing } from '@/features/public/Landing';
import { useLocalConsentVersion } from '@/lib/consent';
import { hasStoredSession } from '@/lib/convex';

export default function Index() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const localConsent = useLocalConsentVersion();
  if (Platform.OS === 'web') {
    if (isAuthenticated) return <Redirect href="/home" />;
    if (isLoading && hasStoredSession()) return <LoadingScreen />;
    return <Landing />;
  }
  if (isLoading || localConsent === undefined) return <LoadingScreen />;
  if (LEGAL_READY && localConsent === null && !isAuthenticated) return <Redirect href="/welcome" />;
  return <Redirect href={isAuthenticated ? '/home' : '/sign-in'} />;
}
