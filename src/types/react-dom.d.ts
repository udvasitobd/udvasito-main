/** The one part of react-dom the web map uses (`MapCanvas.web.tsx`); the rest comes through React Native Web. */
declare module 'react-dom' {
  import type { ReactNode, ReactPortal } from 'react';

  export function createPortal(children: ReactNode, container: Element, key?: string | null): ReactPortal;
}
