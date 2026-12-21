/**
 * Gate G2's splash (logo on white) on the web is plain HTML in public/index.html, so it shows as soon as the page
 * arrives — before the app's code has downloaded. The app removes it once its first screen (or the error screen) is
 * ready.
 */
export function hideWebSplash(): void {
  document.getElementById('splash')?.remove();
}
