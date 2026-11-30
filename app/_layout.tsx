/**
 * Root layout — specs §1.2 / §1.5: providers (Convex + Better Auth, i18n, fonts, safe area, toasts), the G2 splash
 * (fonts + i18n, at most 2 s, then system fonts; on the web the first screen does not wait for the fonts:
 * src/lib/appFonts.web.ts) and the update checks (CMP-UpdateBanner). Gates G1, G3–G7 run in the group layouts
 * (src/features/account/Gate).
 */
import '../global.css';

import { ConvexBetterAuthProvider } from '@convex-dev/better-auth/react';
import { Stack, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { ErrorState, FontsLoadedContext, ToastProvider, UpdateWatcher } from '@/components';
import { AppRoot } from '@/components/AppRoot';
import { LanguageSync } from '@/features/account/LanguageSync';
import { useCampaignCapture } from '@/lib/campaign';
import { FONT_WAIT_MS, useAppFonts } from '@/lib/appFonts';
import { authClient, convex } from '@/lib/convex';
import { i18n, initI18n } from '@/lib/i18n';
import { appFontsLoaded } from '@/lib/fonts';
import { captureInstallOffer } from '@/lib/installPrompt';
import { initSentry, reportError } from '@/lib/sentry';
import { hideWebSplash } from '@/lib/webSplash';
import { colors } from '@/theme/tokens';

initSentry();
captureInstallOffer();
void SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  const [i18nReady, setI18nReady] = useState(false);
  const [fontsLoaded, fontError] = useAppFonts(i18nReady);
  useCampaignCapture();
  const [fontWaitOver, setFontWaitOver] = useState(FONT_WAIT_MS === 0);

  useEffect(() => {
    void initI18n().finally(() => setI18nReady(true));
    if (FONT_WAIT_MS === 0) return;
    const timer = setTimeout(() => setFontWaitOver(true), FONT_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);

  const ready = i18nReady && (fontsLoaded || Boolean(fontError) || fontWaitOver);

  useEffect(() => {
    if (!ready) return;
    void SplashScreen.hideAsync().catch(() => undefined);
    hideWebSplash();
  }, [ready]);

  if (!ready) return null;

  return (
    <AppRoot>
      <ConvexBetterAuthProvider client={convex} authClient={authClient}>
        <I18nextProvider i18n={i18n}>
          <FontsLoadedContext.Provider value={fontsLoaded}>
            <SafeAreaProvider>
              <ToastProvider>
                <StatusBar style="dark" />
                <LanguageSync />
                <UpdateWatcher />
                <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg.app } }} />
              </ToastProvider>
            </SafeAreaProvider>
          </FontsLoadedContext.Provider>
        </I18nextProvider>
      </ConvexBetterAuthProvider>
    </AppRoot>
  );
}

/**
 * Any render error lands here: CMP-ErrorState with Try again (and the helpline when it is set). It renders outside
 * RootLayout's providers, so it reads the font state itself (src/lib/fonts.ts).
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => reportError(error), [error]);
  useEffect(() => hideWebSplash(), []);
  return (
    <FontsLoadedContext.Provider value={appFontsLoaded()}>
      <SafeAreaProvider>
        <SafeAreaView className="flex-1 items-center justify-center bg-app">
          <ErrorState error={error} onRetry={() => void retry()} showHelp={false} />
        </SafeAreaView>
      </SafeAreaProvider>
    </FontsLoadedContext.Provider>
  );
}
