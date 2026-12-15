import { createContext, createSignal, onMount, useContext, type JSX } from "solid-js";
import { isServer } from "solid-js/web";
import type { User } from "./types";
import { MOCK_USER } from "./accountData";
import { createDialogOpenState } from "./focusRestore";
import { crmMemberById, crmMemberByLine, crmMemberByPhone, lookupCrmMember, needsExtraCheck, MOCK_GOOGLE_PROFILE, MOCK_LINE_PROFILE, type CrmMember, type SignInIdentity } from "./crm";
import { adoptProfile, digitsOf, moveAccount, readCoins, readLinked, readLinkedPhones, readProfiles, resolveAccountKey, saveCoins, saveLinkedPhone, writeProfiles } from "./memberAccountStore";
import { refreshCollectedCoupons } from "./collectedCoupons";
import { findCustomerByAccountKey, findCustomerByPhone, memberPoints, findMemberCustomerCode, findMemberRecord, mergeMemberRecords, recordMemberProfile, recordMemberSignIn } from "./memberRegistry";

/** What sign-in found: an existing Charmiss Club (CRM) member whose coins were carried over, or a brand-new member. */
export type SignInResult = {
  /** "merged" = the phone verified belonged to another web account and the member chose to make them one. */
  member: "crm" | "new" | "merged";
  coinsTransferred: number;
  name: string;
  /** Profile fields neither the CRM nor this member's saved profile has — the Auth Modal asks for these ("ข้อมูลเพิ่มเติม"). */
  missingProfile: ProfileExtraField[];
  /**
   * Signed in with LINE / Google and no phone number yet. Charmiss Club points belong to the LINE account
   * and the phone number, so the Auth Modal asks for the phone (with OTP) before anything else.
   */
  needsPhone: boolean;
  /**
   * Google sign-in whose email matches a Charmiss Club (CRM) member. Only a hint: CRM emails were typed in
   * by hand, so the points move over once the member verifies that member's phone by OTP.
   */
  crmHint?: boolean;
  /**
   * Phone sign-in to a dormant CRM member with many points, the first time on the website: the OTP alone
   * doesn't take the points over. Signed in without them; the Auth Modal runs the same extra check as
   * linking a phone (`checkPhone` → "ยืนยันตัวตนเพิ่มอีกขั้น") on this number.
   */
  needsCrmCheck?: boolean;
};

/** Who a sign-in channel row shows: phone, LINE, Google. */
export type MemberChannel = "phone" | "line" | "google";

/** One side of "พบบัญชีเดิมของคุณ": enough for the member to recognise the account. */
export type AccountSummary = {
  name: string;
  phone: string;
  coins: number;
  channels: MemberChannel[];
  googleEmail?: string;
  memberSince?: string;
};

/**
 * What verifying this phone (OTP passed) would do to the signed-in account. The OTP proves the member holds
 * the number; whether that is enough to join the account behind it depends on what else that account has:
 * - ok: the number is free, already theirs, or a CRM member not on the website yet (joins automatically).
 * - merge: another web account has it; ask before making the two one ("รวมเป็นบัญชีเดียว").
 * - needs-line: that account is linked to a LINE account this one isn't; sign in to that LINE first.
 * - needs-birthdate: a CRM member with many points and no activity for a long time (`needsExtraCheck`); the birth
 *   date on record proves it is still the same person.
 * - blocked: two CRM members, two different LINE accounts, or a risky account that can't be proven ("risk").
 *   The member can't merge these; Charmiss staff can (Admin "รวมบัญชี").
 */
export type PhoneCheck =
  | { kind: "ok" }
  | { kind: "merge"; current: AccountSummary; other: AccountSummary }
  | { kind: "needs-line"; current: AccountSummary; other: AccountSummary }
  | { kind: "needs-birthdate"; current: AccountSummary; other: AccountSummary }
  | { kind: "blocked"; reason: "two-crm" | "line" | "risk" };

/**
 * What the member proved besides the OTP: the LINE account they signed in to ("ยืนยันด้วย LINE"), or the
 * birth date they gave for a dormant high-points CRM member ("ยืนยันตัวตนเพิ่มอีกขั้น").
 */
export type PhoneProof = { line?: string; birthDate?: string };

/** Linking a LINE / Google account that already belongs to a member with another phone number. */
export class IdentityTakenError extends Error {
  constructor() {
    super("identity-taken");
  }
}

/** Why a phone number can't be used: it already belongs to another member (their points live on it). */
export class PhoneTakenError extends Error {
  constructor() {
    super("phone-taken");
  }
}

/** The "ข้อมูลเพิ่มเติม" fields asked after sign-in when missing — same fields as `/account/profile`'s วันเกิด / เพศ. */
export type ProfileExtraField = "birthDate" | "gender";

type AuthContextValue = {
  user: () => User | null;
  isAuthenticated: () => boolean;
  /**
   * Stands in for a real sign-in / sign-up (no auth backend): one call for
   * every method (phone + OTP, email + OTP, LINE, Google). Looks the person up
   * in the Charmiss Club CRM — a match signs them in as that member with their
   * coins carried over automatically; otherwise a new member is created. Either
   * way the member's record (and where they came from) is written for Admin.
   */
  login: (identity: SignInIdentity) => Promise<SignInResult>;
  logout: () => void;
  /** Stands in for `PATCH /me` — the account's "ข้อมูลส่วนตัว" page; kept in this browser only. */
  updateProfile: (patch: ProfilePatch) => Promise<void>;
  /**
   * After LINE / Google sign-in: the phone number the member just verified by OTP. If it belongs to a
   * Charmiss Club (CRM) member, this account becomes that member (points carried over, LINE linked to it).
   */
  linkPhone: (phone: string, proof?: PhoneProof) => Promise<SignInResult>;
  /**
   * After the OTP on a number, before using it (sign-in's phone step and the profile's "เปลี่ยนเบอร์"):
   * whether it is free, joins a CRM member, needs the member's OK to merge two web accounts, or can't be merged here.
   * `proof` = what else the member just proved (the LINE they signed in to, the birth date they gave).
   */
  checkPhone: (phone: string, proof?: PhoneProof) => Promise<PhoneCheck>;
  /** "เปลี่ยนเบอร์" on the profile, after OTP on the new number and `checkPhone`. Same joining / merging as `linkPhone`. */
  changePhone: (phone: string, proof?: PhoneProof) => Promise<SignInResult>;
  /** Mock LINE login on the "ยืนยันด้วย LINE" step: the LINE user id it comes back with. */
  proveLine: () => Promise<string>;
  /** "เชื่อมบัญชี LINE" on the profile (mock: the LINE login comes back at once). Throws `IdentityTakenError`. */
  linkLine: () => Promise<void>;
  /** "เชื่อมบัญชี Google" on the profile (mock Google profile). Throws `IdentityTakenError`. */
  linkGoogle: () => Promise<void>;
  /**
   * Auth Modal state lives here (not a separate store) since it's Auth UI
   * state, not a new concept — `openAuthModal()` is callable from any
   * component (Header, ProductCard/ProductGallery's wishlist guest-block,
   * Account's guest prompt, ...), not owned by any single one of them.
   * There is no `returnContext`/`redirect` concept anymore: a modal opens
   * *on top of* whatever page the shopper is already on, so closing it
   * (on success or cancel) already "returns" them there — that mechanism
   * only existed because Login used to be a full page navigation.
   */
  isAuthModalOpen: () => boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;
};

export type ProfilePatch = Partial<Pick<User, "name" | "email" | "phone" | "birthDate" | "gender">>;

const AuthContext = createContext<AuthContextValue>();

const STORAGE_KEY = "charmiss:auth";
/** Pre-`accountKey` sessions kept one profile for "whoever is signed in" — still read for those. */
const PROFILE_KEY = "charmiss:auth:profile";
/** The LINE account linked to this phone, if a LINE sign-in was linked to it. */
function readLinkedLine(phone: string): string | undefined {
  return isServer ? undefined : readLinked("line", phone);
}
/** The Google account (email) linked to this phone, if a Google sign-in was linked to it. */
function readLinkedGoogle(phone: string): string | undefined {
  return isServer ? undefined : readLinked("google", phone);
}
// Emails match case-insensitively; LINE user ids are case-sensitive.
const identityKey = (identity: Pick<SignInIdentity, "method" | "value">) =>
  `${identity.method}:${identity.method === "line" ? identity.value.trim() : identity.value.trim().toLowerCase()}`;

function readProfile(accountKey: string | undefined): ProfilePatch {
  try {
    if (accountKey) return readProfiles<ProfilePatch>()[accountKey] ?? {};
    return JSON.parse(localStorage.getItem(PROFILE_KEY) ?? "{}") as ProfilePatch;
  } catch {
    return {};
  }
}

type StoredSession = Pick<User, "name" | "email" | "phone" | "coinBalance" | "memberSource" | "birthDate" | "gender" | "lineUserId" | "googleEmail"> & {
  /** Which member this is across sign-ins: the CRM member id, else the phone digits / email signed in with. */
  accountKey?: string;
  crmMemberId?: string;
};

/** `accountKey` for a sign-in — the CRM member id when matched, so phone/LINE/email all land on the same profile. */
function accountKeyFor(identity: SignInIdentity, crmMemberId: string | undefined): string {
  if (crmMemberId) return crmMemberId;
  return identity.method === "phone" ? `phone:${identity.value.replace(/\D/g, "")}` : `${identity.method}:${identity.value.trim().toLowerCase()}`;
}

/** The member's formal customer code ("CM-000002") — the number on their Admin Customer record, the same on every sign-in. */
function memberCodeFor(member: { crmMemberId?: string; phone: string; email: string }): string | undefined {
  return findMemberCustomerCode(member);
}

function readInitial(): User | null {
  if (isServer) return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    // "1" = a session from before sign-in carried member details — the original mock persona.
    const session: Partial<StoredSession> = raw === "1" ? {} : (JSON.parse(raw) as StoredSession);
    const u: User = { ...MOCK_USER, ...session, ...readProfile(session.accountKey) };
    return { ...u, memberCode: memberCodeFor({ crmMemberId: session.crmMemberId, phone: u.phone, email: u.email }) };
  } catch {
    return null;
  }
}

export function AuthProvider(props: { children: JSX.Element }) {
  // Same SSR-safe hydration fix as CartProvider/WishlistProvider: start `null`
  // on both server and client, then read the real (persisted) session in
  // `onMount`, strictly after hydration — reading localStorage synchronously
  // here would make the client's initial render disagree with SSR's and
  // freeze the Header's logged-in state at "guest" forever after a hard
  // refresh, the exact bug already fixed once for Cart and Wishlist.
  const [user, setUser] = createSignal<User | null>(null);
  // The signed-in member's `accountKey` / CRM id — where `updateProfile` saves, and how Admin's record is found.
  let account: Pick<StoredSession, "accountKey" | "crmMemberId"> = {};
  // The whole signed-in session (who this member is), so linking a phone / LINE can rewrite it.
  let session: StoredSession | undefined;
  // The LINE / Google sign-in a phone gets linked to (`linkPhone`).
  let lastIdentity: SignInIdentity | undefined;
  onMount(() => {
    setUser(readInitial());
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw && raw !== "1") {
        session = JSON.parse(raw) as StoredSession;
        account = { accountKey: session.accountKey, crmMemberId: session.crmMemberId };
      }
    } catch {}
  });

  /** Signs this session in (memory + storage) with what this member saved before on top. */
  const applySession = (next: StoredSession): User => {
    session = next;
    account = { accountKey: next.accountKey, crmMemberId: next.crmMemberId };
    const saved = isServer ? {} : readProfile(next.accountKey);
    const signedIn: User = { ...MOCK_USER, ...next, ...saved, memberCode: memberCodeFor(next) };
    setUser(signedIn);
    if (!isServer) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        localStorage.removeItem(PROFILE_KEY); // legacy single profile — belonged to the previous account
      } catch {
        // storage can be unavailable (private mode / quota) — session just stays in-memory for this tab.
      }
    }
    return signedIn;
  };
  const resultFor = (signedIn: User, crm: CrmMember | undefined): SignInResult => ({
    member: crm ? "crm" : "new",
    coinsTransferred: crm ? signedIn.coinBalance : 0,
    name: signedIn.name,
    missingProfile: (["birthDate", "gender"] as const).filter((field) => !signedIn[field]),
    needsPhone: !signedIn.phone,
  });

  /**
   * Who holds this number now, following merges: the CRM member (only while its points are still its own) and
   * the web Customer record. A number merged away leads to the account it was merged into (`redirected`).
   */
  const ownerOf = (phone: string) => {
    const rawCrm = crmMemberByPhone(phone);
    const key = rawCrm?.crmMemberId ?? `phone:${digitsOf(phone)}`;
    const resolved = isServer ? key : resolveAccountKey(key);
    if (resolved !== key) {
      return { crm: resolved.startsWith("phone:") ? undefined : crmMemberById(resolved), holder: findCustomerByAccountKey(resolved), key: resolved, redirected: true };
    }
    return { crm: rawCrm, holder: findCustomerByPhone(phone), key, redirected: false };
  };

  const login: AuthContextValue["login"] = async (identity) => {
    // A LINE / Google account linked to a phone before: that phone's member.
    const linkedPhone = identity.method === "line" || identity.method === "google" ? (isServer ? undefined : readLinkedPhones()[identityKey(identity)]) : undefined;
    const found = await lookupCrmMember(identity);
    const signInPhone = identity.method === "phone" ? identity.value : linkedPhone;
    const owner = signInPhone ? ownerOf(signInPhone) : undefined;
    // LINE: the CRM member found by LINE, unless its points were already merged into another account.
    const lineCrm = identity.method === "line" && found && (isServer || resolveAccountKey(found.crmMemberId) === found.crmMemberId) ? found : undefined;
    // Google: an email the CRM has is only a hint. The points move once that member's phone is verified by OTP.
    const crm = owner ? (owner.crm ?? lineCrm) : identity.method === "google" ? undefined : identity.method === "line" ? lineCrm : found;
    // LINE / Google the first time: no phone until the member verifies one (OTP), even for a CRM member found by LINE.
    // A number merged into another account signs in to that account (and its number).
    const phone = owner ? (owner.redirected && owner.holder ? owner.holder.phone : signInPhone!) : identity.method === "email" ? (crm?.phone ?? "") : "";
    const accountKey = crm?.crmMemberId ?? (phone ? `phone:${digitsOf(phone)}` : accountKeyFor(identity, undefined));
    if (!isServer) adoptProfile(accountKeyFor(identity, undefined), accountKey); // sessions from before phone-keyed accounts
    const next: StoredSession = {
      name: crm?.name ?? (owner?.redirected && owner.holder ? `${owner.holder.firstName} ${owner.holder.lastName}`.trim() : undefined) ?? identity.name ?? MOCK_USER.name,
      phone,
      // A Google account linked to a member keeps that member's email; a new one brings its own.
      email: identity.method === "email" ? identity.value : identity.method === "google" ? crm?.email || identity.value : (crm?.email ?? ""),
      // CRM members start with the coins carried over; a new member starts at 0. A merged account keeps its total.
      coinBalance: (isServer ? undefined : readCoins()[accountKey]) ?? crm?.coins ?? 0,
      memberSource: crm ? "crm" : "new",
      birthDate: crm?.birthDate,
      gender: crm?.gender,
      accountKey,
      crmMemberId: crm?.crmMemberId,
      lineUserId: identity.method === "line" ? identity.value : (crm?.lineUserId ?? (phone ? readLinkedLine(phone) : undefined)),
      googleEmail: identity.method === "google" ? identity.value : phone ? readLinkedGoogle(phone) : undefined,
    };
    lastIdentity = identity;
    // A dormant high-points CRM member not on the website yet: no points (and no number) until the extra check passes.
    if (identity.method === "phone" && crm && !isServer && needsExtraCheck(crm) && !findCustomerByAccountKey(crm.crmMemberId)) {
      const pending: StoredSession = { name: identity.name ?? MOCK_USER.name, phone: "", email: "", coinBalance: 0, memberSource: "new", accountKey: `pending:${digitsOf(phone)}` };
      return { ...resultFor(applySession(pending), undefined), needsPhone: true, needsCrmCheck: true };
    }
    recordMemberSignIn(identity, crm, next);
    // What this member saved before (on this browser) wins over the CRM copy.
    return { ...resultFor(applySession(next), crm), crmHint: identity.method === "google" && !linkedPhone && !!found };
  };

  const summaryOf = (s: StoredSession): AccountSummary => ({
    name: user()?.name ?? s.name,
    phone: s.phone,
    coins: s.coinBalance,
    channels: [s.phone && "phone", s.lineUserId && "line", s.googleEmail && "google"].filter((c): c is MemberChannel => !!c),
    googleEmail: s.googleEmail,
  });

  const checkPhoneFor = (current: StoredSession, phone: string, proof: PhoneProof = {}): PhoneCheck => {
    const { crm, holder, key: otherKey } = ownerOf(phone);
    const own = findMemberRecord({ crmMemberId: current.crmMemberId, phone: current.phone, email: current.email });
    const otherCrmId = crm?.crmMemberId ?? holder?.crmMemberId;
    const mine = otherKey === current.accountKey || (!!otherCrmId && otherCrmId === current.crmMemberId) || (!!holder && !!own && holder.id === own.id);
    if ((!crm && !holder) || mine) return { kind: "ok" };
    // Two Charmiss Club members: maybe one person with two old cards, maybe not. Staff merge these, not the member.
    if (otherCrmId && current.crmMemberId) return { kind: "blocked", reason: "two-crm" };
    const otherPhone = holder?.phone || phone;
    const otherLine = crm?.lineUserId ?? readLinkedLine(otherPhone);
    // One account can't hold two LINE accounts.
    if (otherLine && current.lineUserId && otherLine !== current.lineUserId) return { kind: "blocked", reason: "line" };
    const otherGoogle = readLinkedGoogle(otherPhone);
    const other: AccountSummary = {
      name: holder ? `${holder.firstName} ${holder.lastName}`.trim() : (crm?.name ?? ""),
      phone: otherPhone,
      coins: holder ? memberPoints(holder) : (crm?.coins ?? 0),
      channels: ["phone", ...(otherLine ? (["line"] as const) : []), ...(otherGoogle ? (["google"] as const) : [])],
      googleEmail: otherGoogle,
      memberSince: holder?.memberSince,
    };
    const lineProven = !!otherLine && (otherLine === proof.line || otherLine === current.lineUserId);
    // The number may have changed hands since: the LINE on that account proves it is the same person.
    if (otherLine && !lineProven) return { kind: "needs-line", current: summaryOf(current), other };
    // Many points, no activity for a long time: the OTP alone isn't enough. LINE already proved it, else the birth date on record.
    if (crm && needsExtraCheck(crm) && !lineProven) {
      if (!crm.birthDate) return { kind: "blocked", reason: "risk" };
      if (proof.birthDate !== crm.birthDate) return { kind: "needs-birthdate", current: summaryOf(current), other };
    }
    // A CRM member not on the website yet: joins automatically ("ยินดีต้อนรับกลับ").
    if (!holder) return { kind: "ok" };
    return { kind: "merge", current: summaryOf(current), other };
  };

  const checkPhone: AuthContextValue["checkPhone"] = async (phone, proof) => {
    await new Promise((resolve) => setTimeout(resolve, 600)); // stands in for the member service round-trip
    if (!session) throw new Error("not-signed-in");
    return checkPhoneFor(session, phone, proof);
  };

  /**
   * The phone just verified by OTP goes on the signed-in account: a free number is simply added; a CRM member's
   * number joins that member (their points come over); another web account's number merges the two into one
   * (points added up, LINE / Google / phone all lead to it). The UI has run `checkPhone` and asked first.
   * Every join / merge is written to Admin's merge log.
   */
  const attachPhone = (phone: string, proof: PhoneProof = {}): SignInResult => {
    const current = session;
    if (!current) throw new Error("not-signed-in");
    const check = checkPhoneFor(current, phone, proof);
    if (check.kind !== "ok" && check.kind !== "merge") throw new PhoneTakenError();
    const { crm, holder, redirected } = ownerOf(phone);
    // A number merged into another account: the member lands on that account, with its number.
    const accountPhone = redirected && holder ? holder.phone : phone;
    const own = findMemberRecord({ crmMemberId: current.crmMemberId, phone: current.phone, email: current.email });
    const joinsCrm = crm && crm.crmMemberId !== current.crmMemberId ? crm : undefined;
    const merging = check.kind === "merge";
    const added = merging ? check.other.coins : (joinsCrm?.coins ?? 0);
    const crmMemberId = current.crmMemberId ?? crm?.crmMemberId ?? holder?.crmMemberId;
    const accountKey = crmMemberId ?? `phone:${digitsOf(accountPhone)}`;
    const next: StoredSession = {
      ...current,
      name: joinsCrm?.name ?? (merging && check.other.name ? check.other.name : current.name),
      phone: accountPhone,
      email: current.email || joinsCrm?.email || holder?.email || "",
      coinBalance: current.coinBalance + added,
      memberSource: crmMemberId ? "crm" : current.memberSource,
      birthDate: current.birthDate ?? joinsCrm?.birthDate ?? holder?.birthDate,
      gender: current.gender ?? joinsCrm?.gender ?? holder?.gender,
      accountKey,
      crmMemberId,
      lineUserId: current.lineUserId ?? crm?.lineUserId ?? readLinkedLine(accountPhone),
      googleEmail: current.googleEmail ?? readLinkedGoogle(accountPhone),
    };
    if (merging || joinsCrm) {
      // Profile edits, coupons and sign-in links of this account move to the one it became; its key leads there from now on.
      moveAccount({ key: current.accountKey, phone: current.phone }, { key: accountKey, phone: accountPhone }, next.coinBalance);
    } else {
      adoptProfile(current.accountKey, accountKey);
      saveCoins(accountKey, next.coinBalance);
    }

    // Admin's Customer list: one record for the member. A merge drops this account's own record into the other's.
    const how = proof.line ? "ลูกค้ายืนยัน OTP และ LINE" : proof.birthDate ? "ลูกค้ายืนยัน OTP และวันเกิด" : "ลูกค้ายืนยันเบอร์ด้วย OTP";
    const target = merging && holder ? holder : own;
    if (target) {
      mergeMemberRecords(
        target.id,
        merging && own && own.id !== target.id ? own.id : undefined,
        {
          phone: accountPhone,
          email: target.email || next.email,
          crmMemberId,
          ...(joinsCrm && { source: "crm_migrated" as const, crmCoinsTransferred: joinsCrm.coins }),
          loyaltyPoints: next.coinBalance,
          birthDate: target.birthDate ?? next.birthDate,
          gender: target.gender ?? next.gender,
        },
        merging || joinsCrm
          ? {
              by: "customer",
              how,
              keptPointsBefore: merging ? check.other.coins : current.coinBalance,
              droppedFallback: joinsCrm ? { name: joinsCrm.name, phone: joinsCrm.phone, email: joinsCrm.email, crmMemberId: joinsCrm.crmMemberId, points: joinsCrm.coins } : undefined,
            }
          : undefined,
      );
    } else {
      const record = recordMemberSignIn({ method: "phone", value: accountPhone, name: next.name }, joinsCrm, next);
      if (record && joinsCrm) {
        mergeMemberRecords(record.id, undefined, {}, {
          by: "customer",
          how,
          keptPointsBefore: current.coinBalance,
          droppedFallback: { name: joinsCrm.name, phone: joinsCrm.phone, email: joinsCrm.email, crmMemberId: joinsCrm.crmMemberId, points: joinsCrm.coins },
        });
      }
    }

    // Every way in (LINE, Google, the old number's links) now leads to this number.
    const links = readLinkedPhones();
    const moved = current.phone ? Object.keys(links).filter((k) => digitsOf(links[k]) === digitsOf(current.phone)) : [];
    const keys = [
      ...moved,
      ...[lastIdentity, next.lineUserId ? { method: "line" as const, value: next.lineUserId } : undefined, next.googleEmail ? { method: "google" as const, value: next.googleEmail } : undefined]
        .filter((i) => !!i && i.method !== "phone")
        .map((i) => identityKey(i!)),
    ];
    if (keys.length) saveLinkedPhone(keys, accountPhone);

    const signedIn = applySession(next);
    refreshCollectedCoupons();
    const crmMember = !!crmMemberId && (!!joinsCrm || current.memberSource === "crm");
    return {
      member: merging ? "merged" : crmMember ? "crm" : "new",
      coinsTransferred: merging || joinsCrm ? added : crmMember ? next.coinBalance : 0,
      name: signedIn.name,
      missingProfile: (["birthDate", "gender"] as const).filter((field) => !signedIn[field]),
      needsPhone: false,
    };
  };

  const linkPhone: AuthContextValue["linkPhone"] = async (phone, proof) => attachPhone(phone, proof);

  const changePhone: AuthContextValue["changePhone"] = async (phone, proof) => {
    await new Promise((resolve) => setTimeout(resolve, 600));
    if (!session || !user()) throw new Error("not-signed-in");
    return attachPhone(phone, proof);
  };

  const proveLine: AuthContextValue["proveLine"] = async () => {
    await new Promise((resolve) => setTimeout(resolve, 600)); // mock LINE login
    return MOCK_LINE_PROFILE.lineUserId;
  };

  /** A LINE / Google account already leading to another member's number can't be linked here. */
  const assertFree = (method: "line" | "google", value: string, current: StoredSession) => {
    const linked = readLinkedPhones()[identityKey({ method, value })];
    if (linked && digitsOf(linked) !== digitsOf(current.phone)) throw new IdentityTakenError();
  };

  const linkLine: AuthContextValue["linkLine"] = async () => {
    await new Promise((resolve) => setTimeout(resolve, 600));
    const current = session;
    if (!current) throw new Error("not-signed-in");
    // Mock LINE login: the demo LINE account belongs to its CRM member; anyone else gets a LINE account of their own.
    const owner = crmMemberByLine(MOCK_LINE_PROFILE.lineUserId);
    const lineUserId = owner && owner.crmMemberId === current.crmMemberId ? MOCK_LINE_PROFILE.lineUserId : `U-line-${current.accountKey ?? Date.now()}`;
    assertFree("line", lineUserId, current);
    if (current.phone) saveLinkedPhone([identityKey({ method: "line", value: lineUserId })], current.phone);
    applySession({ ...current, lineUserId });
  };

  const linkGoogle: AuthContextValue["linkGoogle"] = async () => {
    await new Promise((resolve) => setTimeout(resolve, 600));
    const current = session;
    if (!current) throw new Error("not-signed-in");
    const googleEmail = MOCK_GOOGLE_PROFILE.email; // mock Google login
    assertFree("google", googleEmail, current);
    if (current.phone) saveLinkedPhone([identityKey({ method: "google", value: googleEmail })], current.phone);
    applySession({ ...current, googleEmail, email: current.email || googleEmail });
  };

  const logout = () => {
    setUser(null);
    account = {};
    session = undefined;
    if (!isServer) {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {}
    }
  };

  const updateProfile: AuthContextValue["updateProfile"] = async (patch) => {
    await new Promise((resolve) => setTimeout(resolve, 500));
    const next = { ...readProfile(account.accountKey), ...patch };
    try {
      if (account.accountKey) writeProfiles({ ...readProfiles(), [account.accountKey]: next });
      else localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
    } catch {}
    setUser((u) => (u ? { ...u, ...next } : u));
    const u = user();
    if (u && ("birthDate" in patch || "gender" in patch)) {
      recordMemberProfile({ crmMemberId: account.crmMemberId, phone: u.phone, email: u.email }, {
        ...("birthDate" in patch && { birthDate: patch.birthDate ?? "" }), // cleared on the profile page → cleared in Admin too
        ...("gender" in patch && { gender: patch.gender }),
      });
    }
  };

  // `createDialogOpenState` (not a plain signal) — this modal is controlled
  // externally (a plain button calls `openAuthModal()`, not Kobalte's own
  // `<Dialog.Trigger>`), so Kobalte has no trigger reference to restore
  // focus to on close; this utility remembers `document.activeElement` at
  // open time and restores it, same as CartDrawer/MobileMenu already do.
  const [authModalOpen, setAuthModalOpen] = createDialogOpenState();

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: () => user() !== null,
        login,
        logout,
        updateProfile,
        linkPhone,
        checkPhone,
        changePhone,
        proveLine,
        linkLine,
        linkGoogle,
        isAuthModalOpen: authModalOpen,
        openAuthModal: () => setAuthModalOpen(true),
        closeAuthModal: () => setAuthModalOpen(false),
      }}
    >
      {props.children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
