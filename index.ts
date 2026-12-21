/**
 * Where the app starts (package.json "main"). The Android trip task is defined first, so Android can run it after the
 * app was closed (SCR-D08); on the web that file is empty. Then the screens (expo-router).
 */
import './src/features/map/tripTask';
import 'expo-router/entry';
