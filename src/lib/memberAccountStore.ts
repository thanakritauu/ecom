import { isServer } from "solid-js/web";

/**
 * The member service's per-account data, kept in this browser (prototype: no backend). Shared by the
 * storefront's sign-in (`auth.tsx`) and Admin's "รวมบัญชี" tool, so a merge made on either side moves
 * the same things: points balance, profile edits, LINE / Google links and collected coupons.
 * Accounts are keyed by `accountKey`: the CRM member id, else `phone:<digits>`.
 */

/** Profile edits per account, so signing out and back in as the same member keeps what they saved. */
export const PROFILES_KEY = "charmiss:auth:profiles";
/** LINE / Google sign-ins → the phone number the member verified for them (the backend's identity link). */
const LINKED_PHONES_KEY = "charmiss:auth:linked-phones";
/** Points balance per account after a merge (stands in for the backend's balance). */
const COINS_KEY = "charmiss:auth:coins";
/** Coupons collected per account ("เก็บเลย"). */
export const COLLECTED_COUPONS_KEY = "charmiss:collected-coupons:v2";

export const digitsOf = (s: string) => s.replace(/\D/g, "");

function readJson<T>(key: string, fallback: T): T {
  if (isServer) return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function writeJson(key: string, value: unknown) {
  if (isServer) return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

/** The account a Customer record is, on the storefront side. */
export function accountKeyOfMember(member: { crmMemberId?: string; phone: string }): string | undefined {
  if (member.crmMemberId) return member.crmMemberId;
  const d = digitsOf(member.phone);
  return d ? `phone:${d}` : undefined;
}

export function readProfiles<T extends Record<string, unknown>>(): Record<string, T> {
  return readJson<Record<string, T>>(PROFILES_KEY, {});
}
export function writeProfiles(profiles: Record<string, unknown>) {
  writeJson(PROFILES_KEY, profiles);
}
/** The account key changed (joined a CRM member, merged, got a phone): what was saved under the old key comes along. */
export function adoptProfile(from: string | undefined, to: string) {
  // A "pending:" session (phone sign-in waiting on the extra check) was never an account: nothing to redirect.
  if (!from || from === to || from.startsWith("pending:")) return;
  const profiles = readProfiles();
  if (!profiles[from]) return;
  const { phone: _phone, ...rest } = profiles[from];
  writeProfiles({ ...profiles, [to]: { ...rest, ...profiles[to] } });
}

export function readLinkedPhones(): Record<string, string> {
  return readJson<Record<string, string>>(LINKED_PHONES_KEY, {});
}
export function saveLinkedPhone(keys: string[], phone: string) {
  writeJson(LINKED_PHONES_KEY, { ...readLinkedPhones(), ...Object.fromEntries(keys.map((k) => [k, phone])) });
}
/** The LINE user id / Google email linked to this phone, if any. */
export function readLinked(method: "line" | "google", phone: string): string | undefined {
  const d = digitsOf(phone);
  if (!d) return undefined;
  const key = Object.entries(readLinkedPhones()).find(([k, p]) => k.startsWith(`${method}:`) && digitsOf(p) === d)?.[0];
  return key?.slice(method.length + 1);
}

export function readCoins(): Record<string, number> {
  return readJson<Record<string, number>>(COINS_KEY, {});
}
export function saveCoins(accountKey: string, coins: number) {
  writeJson(COINS_KEY, { ...readCoins(), [accountKey]: coins });
}

export function readCollectedCoupons(): Record<string, string[]> {
  return readJson<Record<string, string[]>>(COLLECTED_COUPONS_KEY, {});
}
export function writeCollectedCoupons(all: Record<string, string[]>) {
  writeJson(COLLECTED_COUPONS_KEY, all);
}

/**
 * Two accounts became one: everything kept under `from` (profile edits, collected coupons, the LINE /
 * Google links to its phone) now belongs to `to`, and `to` holds the merged points balance.
 */
export function moveAccount(from: { key?: string; phone: string }, to: { key: string; phone: string }, coins: number) {
  recordMergedInto(from.key, to.key);
  const fromPhoneKey = digitsOf(from.phone) ? `phone:${digitsOf(from.phone)}` : undefined;
  if (fromPhoneKey !== from.key) recordMergedInto(fromPhoneKey, to.key);
  if (from.key && from.key !== to.key) {
    adoptProfile(from.key, to.key);
    const coupons = readCollectedCoupons();
    if (coupons[from.key]) {
      const { [from.key]: moved, ...rest } = coupons;
      writeCollectedCoupons({ ...rest, [to.key]: [...new Set([...(coupons[to.key] ?? []), ...moved])] });
    }
    const balances = readCoins();
    delete balances[from.key];
    writeJson(COINS_KEY, balances);
  }
  saveCoins(to.key, coins);
  const fromDigits = digitsOf(from.phone);
  if (fromDigits && fromDigits !== digitsOf(to.phone)) {
    const links = readLinkedPhones();
    const moved = Object.keys(links).filter((k) => digitsOf(links[k]) === fromDigits);
    if (moved.length) saveLinkedPhone(moved, to.phone);
  }
}

/**
 * Accounts merged away → the account they became. Signing in with a merged-away phone (or its CRM
 * member's LINE) lands on the kept account, and that CRM member's points can never be claimed again.
 */
const MERGED_INTO_KEY = "charmiss:auth:merged-into";
export function readMergedInto(): Record<string, string> {
  return readJson<Record<string, string>>(MERGED_INTO_KEY, {});
}
export function recordMergedInto(from: string | undefined, to: string) {
  // A "pending:" session (phone sign-in waiting on the extra check) was never an account: nothing to redirect.
  if (!from || from === to || from.startsWith("pending:")) return;
  writeJson(MERGED_INTO_KEY, { ...readMergedInto(), [from]: to });
}
/** The account this key is now (follows merges). */
export function resolveAccountKey(key: string): string {
  const map = readMergedInto();
  let k = key;
  for (let i = 0; i < 10 && map[k]; i++) k = map[k];
  return k;
}

/** Fired on `window` after a merge rewrote stored customers / orders, so open Admin stores reload. */
export const MEMBER_MERGED_EVENT = "charmiss:member-merged";
export function announceMemberMerged() {
  if (!isServer) window.dispatchEvent(new Event(MEMBER_MERGED_EVENT));
}
