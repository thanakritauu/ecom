/**
 * Who can be a member, by age (sign-up and Profile use the same rule).
 *
 * - MIN_AGE 13: no Thai law sets an age for buying cosmetics; 13 is the common platform floor and keeps a
 *   margin above PDPA's line at 10 (under 10 always needs a parent's consent).
 * - PARENTAL_CONSENT_AGE 20: Thai majority. Members under it are minors: the Terms ask that a parent agrees,
 *   and the birth date step reminds them.
 * - MAX_AGE 100: the oldest year offered, so the year list stays short.
 *
 * Ages are counted from the full date (a 2556 birth year may still be 12 this year).
 */
export const MIN_AGE = 13;
export const MAX_AGE = 100;
export const PARENTAL_CONSENT_AGE = 20;

const parseIso = (iso: string): Date | undefined => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return undefined;
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return date.getDate() === Number(m[3]) && date.getMonth() === Number(m[2]) - 1 ? date : undefined;
};

/** Whole years old on `on` (today by default); undefined for an unreadable date. */
export function ageOn(iso: string, on = new Date()): number | undefined {
  const date = parseIso(iso);
  if (!date) return undefined;
  let age = on.getFullYear() - date.getFullYear();
  if (on.getMonth() < date.getMonth() || (on.getMonth() === date.getMonth() && on.getDate() < date.getDate())) age--;
  return age;
}

/** The message to show for a picked birth date, or undefined when it's fine. */
export function birthDateError(iso: string): string | undefined {
  const date = parseIso(iso);
  if (!date) return "วันเกิดไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง";
  if (date > new Date()) return "วันเกิดต้องไม่เป็นวันในอนาคต";
  const age = ageOn(iso)!;
  if (age < MIN_AGE) return `ต้องมีอายุ ${MIN_AGE} ปีขึ้นไป`;
  if (age > MAX_AGE) return "วันเกิดไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง";
  return undefined;
}

/** A valid member birth date that still makes them a minor. */
export const needsParentalConsent = (iso: string) => !birthDateError(iso) && ageOn(iso)! < PARENTAL_CONSENT_AGE;

/** Year options (ค.ศ.), youngest first: this year minus 13 back to this year minus 100. */
export function birthYearOptions(now = new Date()): number[] {
  const youngest = now.getFullYear() - MIN_AGE;
  return Array.from({ length: MAX_AGE - MIN_AGE + 1 }, (_, i) => youngest - i);
}

const isoOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** For a native date input: the latest and earliest birth dates allowed today. */
export function birthDateBounds(now = new Date()): { min: string; max: string } {
  const max = new Date(now.getFullYear() - MIN_AGE, now.getMonth(), now.getDate());
  const min = new Date(now.getFullYear() - MAX_AGE - 1, now.getMonth(), now.getDate() + 1);
  return { min: isoOf(min), max: isoOf(max) };
}

/** Shown under the birth date for members under 20. */
// U+2060 keeps "สั่งซื้อ" and "ผู้ปกครอง" from splitting across lines.
export const PARENTAL_CONSENT_NOTE = "อายุต่ำกว่า 20 ปี กรุณาขอความยินยอมจากผู้\u2060ปกครองก่อนสั่ง\u2060ซื้อสินค้า";
