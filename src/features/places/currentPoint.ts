/**
 * One foreground location fix on this device. `expo-location` loads on the first tap, not with the app (on the web it
 * is its own chunk — specs §7.1 first-load budget). Nothing here sends or stores the point.
 */
export type Point = { lat: number; lng: number };

/** A phone that cannot get a fix in this time is told so. */
const LOCATION_TIMEOUT_MS = 20_000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

/** Where this device is, `refused` without the permission, or `notFound` (no fix in time, location turned off). */
export async function currentPoint(precise = false): Promise<Point | 'refused' | 'notFound'> {
  try {
    const Location = await import('expo-location');
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== Location.PermissionStatus.GRANTED) return 'refused';
    const accuracy = precise ? Location.Accuracy.High : Location.Accuracy.Balanced;
    const position = await withTimeout(Location.getCurrentPositionAsync({ accuracy }), LOCATION_TIMEOUT_MS);
    if (!position) return 'notFound';
    return { lat: position.coords.latitude, lng: position.coords.longitude };
  } catch {
    return 'notFound';
  }
}
