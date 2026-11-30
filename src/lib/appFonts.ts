/**
 * The six Noto faces (theme tokens `fontFamily`), Android: they come inside the app, so the splash waits for them —
 * at most `FONT_WAIT_MS`, then system fonts (gate G2, specs §1.5). The web version is appFonts.web.ts.
 */
import { NotoSans_400Regular, NotoSans_600SemiBold, NotoSans_700Bold } from '@expo-google-fonts/noto-sans';
import {
  NotoSansBengali_400Regular,
  NotoSansBengali_600SemiBold,
  NotoSansBengali_700Bold,
} from '@expo-google-fonts/noto-sans-bengali';
import { useFonts } from 'expo-font';

export const FONT_WAIT_MS: number = 2000;

/** `[loaded, error]`, as `useFonts`. Loading starts at once (`start` matters only on the web). */
export function useAppFonts(_start: boolean): [boolean, Error | null] {
  return useFonts({
    NotoSans_400Regular,
    NotoSans_600SemiBold,
    NotoSans_700Bold,
    NotoSansBengali_400Regular,
    NotoSansBengali_600SemiBold,
    NotoSansBengali_700Bold,
  });
}
