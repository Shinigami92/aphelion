/** Number formatting shared by the panels and the page title. */

import { AU_KM, DAYS_PER_YEAR } from '../../core/constants.ts';

/**
 * One formatter per digit count, built on first use. `toLocaleString` builds
 * a fresh one on every call, and the live readouts call it dozens of times a
 * frame.
 */
const formatters = new Map<number, Intl.NumberFormat>();

function formatter(digits: number): Intl.NumberFormat {
  let found = formatters.get(digits);
  if (found === undefined) {
    found = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    formatters.set(digits, found);
  }
  return found;
}

/**
 * Fixed decimals with thousands separators.
 *
 * A value that rounds to zero is written as zero, without a sign: JPL gives
 * Earth's inclination to the ecliptic of J2000 as −0.0000153°, which
 * `toLocaleString` would show as "-0.000°".
 */
export function fmt(value: number, digits = 0): string {
  const rounded = Number(value.toFixed(digits)) === 0 ? 0 : value;
  return formatter(digits).format(rounded);
}

const SUPERSCRIPT = '⁰¹²³⁴⁵⁶⁷⁸⁹';

/** Integer exponent in superscript digits, with a true minus sign. */
function superscript(n: number): string {
  const digits = String(Math.abs(n)).replaceAll(/\d/gu, (d) => SUPERSCRIPT[Number(d)]);
  return n < 0 ? `⁻${digits}` : digits;
}

/**
 * Scientific notation as written on paper, `5.683 × 10²⁶`, rather than the
 * `5.683e+26` of `toExponential`. The mantissa always lies in [1, 10): fixed
 * steps of 10³ used to give Saturn "568.340 × 10²⁴ kg".
 */
export function formatScientific(value: number, digits = 3): string {
  if (value === 0 || !Number.isFinite(value)) {
    return fmt(value, digits);
  }
  // toExponential does the rounding, including the carry that turns
  // 9.9996 into 1.000 × 10¹ instead of 10.000 × 10⁰.
  const [mantissa, exponent] = value.toExponential(digits).split('e');
  const sign = mantissa.startsWith('-') ? '−' : '';
  return `${sign}${mantissa.replace('-', '')} × 10${superscript(Number(exponent))}`;
}

/** Distance with a unit that suits its magnitude. */
export function formatDistance(km: number): string {
  const abs = Math.abs(km);
  if (abs < 1) {
    return `${fmt(km * 1000, 0)} m`;
  }
  if (abs < 10_000) {
    return `${fmt(km, 1)} km`;
  }
  if (abs < 1_000_000) {
    return `${fmt(km, 0)} km`;
  }
  if (abs < 0.05 * AU_KM) {
    // Not "thousand km", which reads "1,000 thousand km" right where this
    // branch starts.
    return `${fmt(km / 1_000_000, 3)} million km`;
  }
  return `${fmt(km / AU_KM, abs / AU_KM < 10 ? 4 : 3)} AU`;
}

export function formatMass(kg: number): string {
  return `${formatScientific(kg, 3)} kg`;
}

export function formatDuration(days: number): string {
  const abs = Math.abs(days);
  const sign = days < 0 ? '−' : '';
  if (abs < 1 / 24) {
    return `${sign}${fmt(abs * 1440, 1)} min`;
  }
  if (abs < 2) {
    return `${sign}${fmt(abs * 24, 2)} hours`;
  }
  if (abs < 800) {
    return `${sign}${fmt(abs, abs < 30 ? 3 : 2)} days`;
  }
  return `${sign}${fmt(abs / DAYS_PER_YEAR, 2)} years`;
}

export function formatHours(hours: number): string {
  const abs = Math.abs(hours);
  const retro = hours < 0 ? ' (retrograde)' : '';
  if (abs < 48) {
    return `${fmt(abs, 3)} h${retro}`;
  }
  return `${fmt(abs / 24, 2)} days${retro}`;
}

export function formatLightTime(km: number): string {
  const seconds = km / 299_792.458;
  if (seconds < 90) {
    return `${seconds.toFixed(1)} s`;
  }
  if (seconds < 5400) {
    return `${(seconds / 60).toFixed(1)} min`;
  }
  if (seconds < 172_800) {
    return `${(seconds / 3600).toFixed(2)} h`;
  }
  return `${(seconds / 86_400).toFixed(2)} days`;
}
