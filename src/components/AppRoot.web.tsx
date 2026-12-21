/**
 * App root view (web): a plain view — gesture-handler (~230 KB) stays out of the web shell (specs §7.1).
 * React Native Web presses a checkbox, choice, switch or tab on Enter only; their usual key, Space, scrolls the page
 * instead. The root turns Space into a press for all of them (WCAG 2.1.1).
 */
import type { KeyboardEvent, ReactNode } from 'react';
import { View } from 'react-native';

const PRESSED_BY_SPACE = new Set(['checkbox', 'radio', 'switch', 'tab']);

function onKeyDown(event: KeyboardEvent<HTMLElement>) {
  const target = event.target as HTMLElement;
  // Inputs keep their own handling (the browser's date and time fields are real `<input>`s without these roles).
  if (event.key !== ' ' || !PRESSED_BY_SPACE.has(target.getAttribute('role') ?? '')) return;
  event.preventDefault();
  if (!event.repeat) target.click();
}

export function AppRoot({ children }: { children: ReactNode }) {
  const keys = { onKeyDown } as object;
  return (
    <View style={{ flex: 1 }} {...keys}>
      {children}
    </View>
  );
}
