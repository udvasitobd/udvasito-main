/**
 * Countdown words for CMP-CountdownChip (specs §1.3): "Next search in 3:40". Pure helpers; the chip updates every
 * second, while what a screen reader hears changes only once a minute.
 */

/** "4:05" for 4 min 5 s left — whole seconds rounded up, so it shows "0:00" only once the time is reached. */
export function clockText(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/** The same time to the minute ("4:00" from 4:00 down to 3:01 left), so a screen reader is told once a minute. */
export function spokenClockText(ms: number): string {
  return `${Math.max(0, Math.ceil(ms / 60_000))}:00`;
}
