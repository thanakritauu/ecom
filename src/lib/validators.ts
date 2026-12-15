/*
 * Thai phone fields (one rule site-wide): "+66" sits in front of the box, so the shopper types the
 * 9-digit mobile number WITHOUT the leading 0 ("81-234-5678"). Whatever they type or paste
 * ("081-234-5678", "0812345678", "+66 81 234 5678", "66812345678") is cut down to those 9 digits.
 * Stored and matched in the local form ("081-234-5678"), as the CRM, admin and order data hold it.
 */
export const THAI_PHONE_DIGITS = 9;
export const THAI_PHONE_PLACEHOLDER = "8X-XXX-XXXX";
/** Example number with non-breaking hyphens, so an error line never splits it ("81-234-" / "5678"). */
const EXAMPLE = "81\u2011234\u20115678";
export const THAI_PHONE_REQUIRED = "กรุณากรอกเบอร์โทรศัพท์";
export const THAI_PHONE_ERROR = `กรุณากรอกเบอร์มือถือให้ครบ 9 หลัก เช่น ${EXAMPLE}`;
export const THAI_PHONE_PREFIX_ERROR = `เบอร์มือถือต้องขึ้นต้นด้วย 6, 8 หรือ 9 เช่น ${EXAMPLE}`;

/** Digits after the country code: "+66"/"66" in front of a longer number and leading 0s are dropped. */
export function splitThaiPhone(raw: string): { digits: string; dropped: number } {
  const all = raw.replace(/\D/g, "");
  let d = all;
  // A national number never starts with 66 once its 0 is gone AND runs past 9 digits, so that is the country code.
  if (d.startsWith("66") && d.length > THAI_PHONE_DIGITS) d = d.slice(2);
  d = d.replace(/^0+/, "");
  return { digits: d.slice(0, THAI_PHONE_DIGITS), dropped: all.length - d.length };
}

/** "81-234-5678" grouping (2-3-4), built up as the shopper types. */
export function formatThaiPhone(raw: string): string {
  const d = splitThaiPhone(raw).digits;
  if (d.length <= 2) return d;
  if (d.length <= 5) return `${d.slice(0, 2)}-${d.slice(2)}`;
  return `${d.slice(0, 2)}-${d.slice(2, 5)}-${d.slice(5)}`;
}

/** 9 digits, starting 6, 8 or 9 (every Thai mobile prefix). */
export const isThaiMobile = (raw: string) => /^[689]\d{8}$/.test(splitThaiPhone(raw).digits);

/** The field's error, or undefined when the number is a valid Thai mobile. */
export function thaiPhoneError(raw: string): string | undefined {
  if (!raw.trim()) return THAI_PHONE_REQUIRED;
  if (isThaiMobile(raw)) return undefined;
  return splitThaiPhone(raw).digits.length < THAI_PHONE_DIGITS ? THAI_PHONE_ERROR : THAI_PHONE_PREFIX_ERROR;
}

/** Field value → stored local form "081-234-5678". */
export const toStoredThaiPhone = (raw: string) => (raw.trim() ? `0${formatThaiPhone(raw)}` : "");

/**
 * onInput for a Thai phone box: reformats the value in place and keeps the caret after the same digit,
 * so typing, pasting and fixing a digit mid-number all behave. Returns the new field value.
 */
export function applyThaiPhoneInput(el: HTMLInputElement): string {
  const raw = el.value;
  const caret = el.selectionStart ?? raw.length;
  const { digits, dropped } = splitThaiPhone(raw);
  const value = formatThaiPhone(raw);
  const digitsBefore = Math.min(digits.length, Math.max(0, raw.slice(0, caret).replace(/\D/g, "").length - dropped));
  let pos = 0;
  for (let seen = 0; pos < value.length && seen < digitsBefore; pos++) if (/\d/.test(value[pos])) seen++;
  el.value = value;
  if (document.activeElement === el) el.setSelectionRange(pos, pos);
  return value;
}

/*
 * Other country codes (address form picker): same idea as +66. The code already sits in front of the
 * box, so a pasted "+44 07911 123456" or "0044..." loses its country code, and the trunk 0 is dropped.
 * Lengths differ by country, so the rule stays a range. Dashes the shopper types are kept as typed.
 * Italy is the one country whose numbers keep their leading 0 after the code.
 */
export const FOREIGN_PHONE_MIN = 6;
export const FOREIGN_PHONE_MAX = 12;
// U+2060 keeps "ข้างหน้า" whole when the line wraps on a phone.
export const FOREIGN_PHONE_ERROR = `กรุณากรอกเบอร์โทร ${FOREIGN_PHONE_MIN}-${FOREIGN_PHONE_MAX} หลัก ไม่ต้องใส่ 0 ข้าง\u2060หน้า`;
const KEEPS_LEADING_ZERO = new Set(["+39"]);

function cleanForeignPhone(raw: string, code: string): { value: string; dropped: number } {
  const codeDigits = code.replace(/\D/g, "");
  const kept = raw.replace(/[^\d-]/g, "");
  const all = kept.replace(/\D/g, "");
  // The country code is stripped only when it is clearly there: typed with "+" or "00", or a number too long to be national.
  const explicit = /^\s*(\+|00)/.test(raw);
  let drop = 0;
  const afterIntl = raw.trim().startsWith("00") ? 2 : 0;
  if ((explicit || all.length > FOREIGN_PHONE_MAX) && all.slice(afterIntl).startsWith(codeDigits)) drop = afterIntl + codeDigits.length;
  if (!KEEPS_LEADING_ZERO.has(code)) while (all[drop] === "0") drop++;
  // Remove the first `drop` digits (and the dashes around them), then cap the digit count.
  let seen = 0;
  let out = "";
  for (const ch of kept) {
    if (/\d/.test(ch)) {
      seen++;
      if (seen > drop && seen - drop <= FOREIGN_PHONE_MAX) out += ch;
    } else if (seen >= drop && out && !out.endsWith("-")) out += ch;
  }
  return { value: out, dropped: drop };
}

export function foreignPhoneError(raw: string): string | undefined {
  if (!raw.trim()) return THAI_PHONE_REQUIRED;
  const n = raw.replace(/\D/g, "").length;
  return n >= FOREIGN_PHONE_MIN && n <= FOREIGN_PHONE_MAX ? undefined : FOREIGN_PHONE_ERROR;
}

/** Field value → stored: no dash left hanging at the end. */
export const toStoredForeignPhone = (raw: string) => raw.trim().replace(/-+$/, "");

/** Field value after switching country code (no caret to keep). */
export const formatForeignPhone = (raw: string, code: string) => cleanForeignPhone(raw, code).value;

/** onInput for a non-Thai phone box: cleans the value in place and keeps the caret after the same digit. */
export function applyForeignPhoneInput(el: HTMLInputElement, code: string): string {
  const raw = el.value;
  const caret = el.selectionStart ?? raw.length;
  const { value, dropped } = cleanForeignPhone(raw, code);
  const digitsBefore = Math.max(0, raw.slice(0, caret).replace(/\D/g, "").length - dropped);
  let pos = 0;
  for (let seen = 0; pos < value.length && seen < digitsBefore; pos++) if (/\d/.test(value[pos])) seen++;
  // Caret right after a dash the shopper just typed stays after it.
  if (value[pos] === "-" && raw[caret - 1] === "-") pos++;
  el.value = value;
  if (document.activeElement === el) el.setSelectionRange(pos, pos);
  return value;
}

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

let validationFocusAt = 0;
/** True right after `focusFirstInvalid` moved focus (so a focus-in handler shouldn't scroll again). */
export const isValidationFocus = () => Date.now() - validationFocusAt < 500;

/**
 * Submit with errors → bring the first invalid field (DOM order = reading order) into view and focus it.
 * Every field marks itself `aria-invalid` (see `TextField`), so this works for any form without a field list.
 * Scrolls to the field's label, clear of the sticky header (which slides back in on an upward scroll).
 * Returns false when nothing in `root` is invalid.
 */
export function focusFirstInvalid(root: ParentNode = document): boolean {
  const invalid = Array.from(root.querySelectorAll<HTMLElement>('[aria-invalid="true"]'));
  if (invalid.length === 0) return false;
  // A disabled select (e.g. อำเภอ before จังหวัด) can't take focus — scroll to it, focus the next one that can.
  const target = invalid[0];
  const focusable = invalid.find((el) => !(el as HTMLInputElement).disabled);
  const anchor = (target.id && document.querySelector<HTMLElement>(`label[for="${CSS.escape(target.id)}"]`)) || target;
  const headerHeight = document.querySelector("header")?.getBoundingClientRect().height ?? 0;
  const top = anchor.getBoundingClientRect().top + window.scrollY - headerHeight - 16;
  window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  // Flag for focus-in scroll helpers (the address form's keyboard nudge) — this scroll already placed the field.
  validationFocusAt = Date.now();
  focusable?.focus({ preventScroll: true });
  return true;
}
