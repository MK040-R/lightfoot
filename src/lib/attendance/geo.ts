import { RULES } from "@/config/rules";

/** Location check for app check-ins (decided 8 Dec 2026: within about 150 m of the gym, nothing else). */

export type Reading = { latitude: number; longitude: number; accuracy: number };
export type Pin = { latitude: number; longitude: number };

/** Great-circle distance in metres (haversine). Plenty accurate at gym scale. */
export function distanceM(a: Pin, b: Pin): number {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export type Verdict =
  | { ok: true; distanceM: number; accuracyM: number }
  | { ok: false; reason: "no_gym_pin" | "bad_reading" | "too_far"; distanceM?: number; accuracyM?: number };

/**
 * Inside if the reading could be within the radius once GPS error is allowed for:
 * distance − min(accuracy, allowance cap) ≤ radius. Indoors a phone may report 50 m accuracy;
 * the cap stops a reading with "accuracy 2 km" from passing from across town.
 */
export function checkInVerdict(gym: { latitude?: number | null; longitude?: number | null } | null, reading: Reading, rules = RULES.checkIn): Verdict {
  if (gym?.latitude == null || gym.longitude == null) return { ok: false, reason: "no_gym_pin" };
  const { latitude, longitude, accuracy } = reading;
  const valid = Number.isFinite(latitude) && Number.isFinite(longitude) && Number.isFinite(accuracy)
    && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 && accuracy >= 0;
  if (!valid) return { ok: false, reason: "bad_reading" };
  const d = Math.round(distanceM({ latitude: gym.latitude, longitude: gym.longitude }, reading));
  const acc = Math.round(accuracy);
  if (d - Math.min(acc, rules.gpsAllowanceMaxM) <= rules.radiusM) return { ok: true, distanceM: d, accuracyM: acc };
  return { ok: false, reason: "too_far", distanceM: d, accuracyM: acc };
}

export const VERDICT_TEXT: Record<Exclude<Verdict, { ok: true }>["reason"], string> = {
  no_gym_pin: "Your gym hasn't set its location in Lightfoot yet, so the app can't check you in. Ask your trainer to mark your visit.",
  bad_reading: "Couldn't read your location. Turn on location for this browser and try again, or ask your trainer to mark your visit.",
  too_far: "You don't seem to be at the gym yet. Check in when you're inside, or ask your trainer to mark your visit.",
};
