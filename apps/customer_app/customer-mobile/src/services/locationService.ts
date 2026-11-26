import * as Location from 'expo-location';

export type CurrentLocation = {
  latitude: number;
  longitude: number;
  /** Radius in metres the phone is confident about (smaller = better). */
  accuracyMeters: number | null;
  /** True when the user only allowed "approximate" location (km-level). */
  approximate: boolean;
  /** Best-effort street description from reverse geocoding (may be empty). */
  description: string;
};

export class LocationPermissionError extends Error {}

/** Stop waiting once the fix is at least this precise. */
const GOOD_ENOUGH_METERS = 25;
/** Longest time to wait for GPS to settle. */
const MAX_WAIT_MS = 15_000;
/** Accept a cached position only if it is this fresh. */
const MAX_CACHED_AGE_MS = 2 * 60_000;

/**
 * Watches GPS for up to MAX_WAIT_MS and keeps the most accurate reading.
 * The first reading after switching GPS on is often a rough network/cell
 * estimate kilometres away, so taking it blindly gives the wrong suburb.
 */
async function bestPosition(): Promise<Location.LocationObject | null> {
  let best: Location.LocationObject | null = null;

  await new Promise<void>((resolve) => {
    let subscription: Location.LocationSubscription | null = null;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      subscription?.remove();
      resolve();
    };
    const timer = setTimeout(finish, MAX_WAIT_MS);

    Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.BestForNavigation,
        timeInterval: 1000,
        distanceInterval: 0,
        mayShowUserSettingsDialog: true,
      },
      (reading) => {
        const accuracy = reading.coords.accuracy ?? Infinity;
        if (!best || accuracy < (best.coords.accuracy ?? Infinity)) {
          best = reading;
        }
        if (accuracy <= GOOD_ENOUGH_METERS) finish();
      },
      () => finish(),
    )
      .then((sub) => {
        subscription = sub;
        if (finished) sub.remove();
      })
      .catch(() => finish());
  });

  if (best) return best;

  const cached = await Location.getLastKnownPositionAsync({
    maxAge: MAX_CACHED_AGE_MS,
  });
  return cached;
}

function describePlace(place: Location.LocationGeocodedAddress) {
  // Build from street-level parts. `name` / `formattedAddress` often contain a
  // nearby landmark or business (e.g. a bank) rather than the customer's street.
  const street = [place.streetNumber, place.street].filter(Boolean).join(' ');
  return [street, place.district, place.city]
    .filter((part, index, all) => part && all.indexOf(part) === index)
    .join(', ');
}

/**
 * Asks for location permission (once) and returns the phone's most accurate
 * GPS position, plus a readable street description when available.
 */
export async function getCurrentLocation(): Promise<CurrentLocation> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (permission.status !== 'granted') {
    throw new LocationPermissionError(
      'Location permission was not granted. You can allow it in your phone settings, or pick an area instead.',
    );
  }

  const approximate =
    permission.android?.accuracy === 'coarse' ||
    permission.ios?.accuracy === 'reduced';

  if (!(await Location.hasServicesEnabledAsync())) {
    throw new Error(
      'Location is switched off on this phone. Turn it on in quick settings and try again.',
    );
  }

  const position = await bestPosition();
  if (!position) {
    throw new Error(
      'Could not get a GPS fix. Step near a window or outside and try again.',
    );
  }

  const { latitude, longitude, accuracy } = position.coords;
  let description = '';

  try {
    const [place] = await Location.reverseGeocodeAsync({ latitude, longitude });
    if (place) description = describePlace(place);
  } catch {
    // Reverse geocoding is optional; coordinates are what matter.
  }

  return {
    latitude,
    longitude,
    accuracyMeters: accuracy ?? null,
    approximate,
    description,
  };
}
