import { createContext, createSignal, onMount, useContext, type JSX } from "solid-js";
import { isServer } from "solid-js/web";
import type { User } from "./types";
import { MOCK_USER } from "./accountData";
import { createDialogOpenState } from "./focusRestore";
import { crmMemberById, crmMemberByLine, crmMemberByPhone, mockLineName, type CrmMember, type SignInIdentity } from "./crm";
import { digitsOf, readCoins, readProfiles, recordMergedInto, resolveAccountKey, saveCoins, writeProfiles } from "./memberAccountStore";
import { refreshCollectedCoupons } from "./collectedCoupons";
import { customerById, findMemberCustomerCode, findMemberRecord, mergeMemberRecords, recordMemberProfile, recordMemberSignIn } from "./memberRegistry";
import { toStoredThaiPhone } from "./validators";

/** What sign-in / linking did: a Charmiss Club (CRM) member, a new member, or another account merged in. */
export type SignInResult = {
  /**
   * "crm" = a Charmiss Club member's first sign-in on the website (their points came over: the welcome-back popup).
   * "new" = a new member. "returning" = an account that has signed in here before. "merged" = another account
   * was linked in and its points added.
   */
  member: "crm" | "new" | "returning" | "merged";
  coinsTransferred: number;
  name: string;
  /** Profile fields neither the CRM nor this member's saved profile has — the Auth Modal asks for these ("ข้อมูลเพิ่มเติม"). */
  missingProfile: ProfileExtraField[];
};

/** What the member links on "ข้อมูลส่วนตัว": a phone (OTP), an email (OTP to the email) or LINE (LINE Login). */
export type LinkChannel = "phone" | "email" | "line";

/** The account a verified phone / email / LINE belongs to, as the confirm modal shows it (0 points when it has none). */
export type AccountSummary = { name: string; coins: number };

/**
 * After a phone / email / LINE is verified on "ข้อมูลส่วนตัว":
 * - merge: the confirm modal, every time. "บัญชี: <label> มี N คะแนน จะถูกนำมารวมกับคะแนนของ บัญชี: <currentLabel>"
 *   with that account's points (0 when it has no account yet).
 * - ok: it already belongs to this account (nothing to confirm).
 */
export type LinkCheck =
  | { kind: "ok" }
  | { kind: "merge"; channel: LinkChannel; label: string; currentLabel: string; other: AccountSummary };

/** The "ข้อมูลเพิ่มเติม" fields asked after sign-in when missing — same fields as `/account/profile`'s วันเกิด / เพศ. */
export type ProfileExtraField = "birthDate" | "gender";

type AuthContextValue = {
  user: () => User | null;
  isAuthenticated: () => boolean;
  /**
   * Stands in for a real sign-in (no auth backend): phone + OTP, LINE or Google. Each channel is an account of
   * its own until it is linked to another on "ข้อมูลส่วนตัว"; a linked one signs in to the account it joined.
   * A CRM member's phone or LINE signs in as that member, points carried over. Admin's record is written too.
   */
  login: (identity: SignInIdentity) => Promise<SignInResult>;
  logout: () => void;
  /** Stands in for `PATCH /me` — the account's "ข้อมูลส่วนตัว" page; kept in this browser only. */
  updateProfile: (patch: ProfilePatch) => Promise<void>;
  /** After the OTP on "เชื่อมเบอร์โทรศัพท์": what the confirm modal shows. */
  checkPhone: (phone: string) => Promise<LinkCheck>;
  /** "ยืนยันรวมบัญชี" for the phone: links it, merging the account it belonged to. */
  linkPhone: (phone: string) => Promise<SignInResult>;
  /** Mock LINE Login ("เชื่อมบัญชี LINE"): the LINE account picked comes back. */
  proveLine: (lineUserId: string) => Promise<string>;
  checkLine: (lineUserId: string) => Promise<LinkCheck>;
  linkLine: (lineUserId: string) => Promise<SignInResult>;
  /** After the OTP sent to the email on "เชื่อมอีเมล". */
  checkEmail: (email: string) => Promise<LinkCheck>;
  linkEmail: (email: string) => Promise<SignInResult>;
  /**
   * Auth Modal state lives here (not a separate store) since it's Auth UI state: `openAuthModal()` is callable
   * from any component, and the modal opens on top of whatever page the shopper is on.
   */
  isAuthModalOpen: () => boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;
};

export type ProfilePatch = Partial<Pick<User, "name" | "email" | "phone" | "birthDate" | "gender">>;

/** What an account keeps on this browser: its profile edits, the channels linked to it, its Admin record. */
type AccountRecord = ProfilePatch & Pick<User, "googleEmail" | "lineUserId"> & { crmMemberId?: string; customerId?: string };

const AuthContext = createContext<AuthContextValue>();

const STORAGE_KEY = "charmiss:auth";
/** Pre-`accountKey` sessions kept one profile for "whoever is signed in" — still read for those. */
const PROFILE_KEY = "charmiss:auth:profile";

function readAccount(accountKey: string | undefined): AccountRecord {
  try {
    if (accountKey) return readProfiles<AccountRecord>()[accountKey] ?? {};
    return JSON.parse(localStorage.getItem(PROFILE_KEY) ?? "{}") as AccountRecord;
  } catch {
    return {};
  }
}
function saveAccount(accountKey: string, patch: AccountRecord) {
  const all = readProfiles<AccountRecord>();
  const clean = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
  writeProfiles({ ...all, [accountKey]: { ...all[accountKey], ...clean } });
}
/** The member's own edits shown over the session (never the bookkeeping fields). */
function shownOf(saved: AccountRecord): ProfilePatch {
  const { name, email, phone, birthDate, gender } = saved;
  return Object.fromEntries(Object.entries({ name, email, phone, birthDate, gender }).filter(([, v]) => v !== undefined));
}

type StoredSession = Pick<User, "name" | "email" | "phone" | "coinBalance" | "memberSource" | "birthDate" | "gender" | "lineUserId" | "googleEmail" | "signInMethod"> & {
  /** Which account this is: a CRM member id, else the channel it started with (`phone:…`, `google:…`, `line:…`). */
  accountKey?: string;
  crmMemberId?: string;
};

/** A channel's own account key, before any linking: `phone:<digits>`, `google:<email>`, `line:<id>`. */
const channelKey = (method: SignInIdentity["method"] | LinkChannel, value: string) =>
  method === "phone" ? `phone:${digitsOf(value)}` : method === "line" ? `line:${value.trim()}` : `google:${value.trim().toLowerCase()}`;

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
    const u: User = { ...MOCK_USER, ...session, ...shownOf(readAccount(session.accountKey)) };
    return { ...u, memberCode: memberCodeFor({ crmMemberId: session.crmMemberId, phone: u.phone, email: u.email }) };
  } catch {
    return null;
  }
}

export function AuthProvider(props: { children: JSX.Element }) {
  // Same SSR-safe hydration fix as CartProvider/WishlistProvider: start `null` on both server and client, then
  // read the persisted session in `onMount`, strictly after hydration.
  const [user, setUser] = createSignal<User | null>(null);
  // The whole signed-in session (who this member is), so linking a phone / email / LINE can rewrite it.
  let session: StoredSession | undefined;
  onMount(() => {
    setUser(readInitial());
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw && raw !== "1") session = JSON.parse(raw) as StoredSession;
    } catch {}
  });

  /** Signs this session in (memory + storage), with the member's own edits on top. */
  const applySession = (next: StoredSession): User => {
    session = next;
    const shown = isServer ? {} : shownOf(readAccount(next.accountKey));
    const u: User = { ...MOCK_USER, ...next, ...shown };
    const signedIn: User = { ...u, memberCode: memberCodeFor({ crmMemberId: next.crmMemberId, phone: u.phone, email: u.email }) };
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
  const missingOf = (u: User) => (["birthDate", "gender"] as const).filter((field) => !u[field]);

  /**
   * The account a phone / email / LINE belongs to now: its CRM member (a CRM phone or LINE), else its own
   * channel key, followed through every link / merge since. Points: what it saved, else the CRM balance, else 0.
   */
  const accountOf = (channel: SignInIdentity["method"] | LinkChannel, value: string) => {
    const rawCrm = channel === "phone" ? crmMemberByPhone(value) : channel === "line" ? crmMemberByLine(value) : undefined;
    const start = rawCrm?.crmMemberId ?? channelKey(channel, value);
    const key = isServer ? start : resolveAccountKey(start);
    const crm = key.startsWith("CRM-") ? crmMemberById(key) : undefined;
    const saved = isServer ? {} : readAccount(key);
    const coins = (isServer ? undefined : readCoins()[key]) ?? crm?.coins ?? 0;
    return { key, crm, saved, coins };
  };

  const login: AuthContextValue["login"] = async (identity) => {
    const { key, crm, saved, coins } = accountOf(identity.method, identity.value);
    const crmMemberId = crm?.crmMemberId ?? saved.crmMemberId;
    const next: StoredSession = {
      name: saved.name ?? crm?.name ?? identity.name ?? MOCK_USER.name,
      phone: saved.phone ?? crm?.phone ?? (identity.method === "phone" ? identity.value : ""),
      email: identity.method === "google" ? identity.value : (saved.email ?? crm?.email ?? ""),
      coinBalance: coins,
      memberSource: crmMemberId ? "crm" : "new",
      birthDate: saved.birthDate ?? crm?.birthDate,
      gender: saved.gender ?? crm?.gender,
      accountKey: key,
      crmMemberId,
      lineUserId: saved.lineUserId ?? crm?.lineUserId ?? (identity.method === "line" ? identity.value : undefined),
      googleEmail: saved.googleEmail ?? (identity.method === "google" ? identity.value : undefined),
      signInMethod: identity.method,
    };
    if (!isServer) {
      // Admin's Customer record for this account, remembered so an account without a phone finds it again.
      const record = customerById(saved.customerId) ?? recordMemberSignIn(identity, crm, next);
      saveAccount(key, {
        name: saved.name ?? next.name,
        phone: next.phone || undefined,
        googleEmail: next.googleEmail,
        lineUserId: next.lineUserId,
        crmMemberId,
        customerId: record?.id,
      });
      saveCoins(key, coins);
    }
    const signedIn = applySession(next);
    // First time on the website: this account has no record here yet (it gets one above).
    const first = !saved.customerId;
    return {
      member: !first ? "returning" : crmMemberId ? "crm" : "new",
      coinsTransferred: first && crmMemberId ? signedIn.coinBalance : 0,
      name: signedIn.name,
      missingProfile: missingOf(signedIn),
    };
  };

  /** "บัญชี: 081-234-5678" / the Gmail / "LINE …": how the member knows the signed-in account in the confirm modal. */
  const labelOf = (s: StoredSession) =>
    s.phone ? toStoredThaiPhone(s.phone) : s.googleEmail || s.email || (s.lineUserId ? `LINE ${user()?.name ?? s.name}`.trim() : s.name);
  const labelFor = (channel: LinkChannel, value: string, name: string) =>
    channel === "phone" ? toStoredThaiPhone(value) : channel === "email" ? value : `LINE ${name}`.trim();

  const checkFor = (channel: LinkChannel, value: string): LinkCheck => {
    const current = session;
    if (!current?.accountKey) throw new Error("not-signed-in");
    const other = accountOf(channel, value);
    if (other.key === current.accountKey) return { kind: "ok" };
    const name = other.saved.name ?? other.crm?.name ?? (channel === "line" ? mockLineName(value) : "");
    return { kind: "merge", channel, label: labelFor(channel, value, name), currentLabel: labelOf(current), other: { name, coins: other.coins } };
  };

  /**
   * "ยืนยันรวมบัญชี": the verified phone / email / LINE joins the signed-in account, and only the points of the
   * account it had come with it. That account's orders, coupons and addresses stay where they are (its points go
   * to 0). Signing in with the verified channel (or the CRM member's) lands here from now on, and Cordy gets a
   * Request Merge Customer (Admin's merge log).
   */
  const attach = (channel: LinkChannel, value: string): SignInResult => {
    const current = session;
    if (!current?.accountKey) throw new Error("not-signed-in");
    const keep = current.accountKey;
    const other = accountOf(channel, value);
    const separate = other.key !== keep;
    const merging = separate && (other.coins > 0 || !!other.crm || !!other.saved.customerId);
    const added = separate ? other.coins : 0;
    const total = current.coinBalance + added;
    // A CRM member's points can only be claimed once: this account now holds them.
    const crmMemberId = current.crmMemberId ?? (separate ? other.crm?.crmMemberId : undefined);
    const currentRecord = readAccount(keep);

    const next: StoredSession = {
      ...current,
      coinBalance: total,
      crmMemberId,
      memberSource: crmMemberId ? "crm" : current.memberSource,
      phone: current.phone || (channel === "phone" ? value : ""),
      email: current.email || (channel === "email" ? value : ""),
      googleEmail: current.googleEmail ?? (channel === "email" ? value : undefined),
      lineUserId: current.lineUserId ?? (channel === "line" ? value : undefined),
    };

    // Points only: the other account keeps everything else, with 0 points.
    if (separate) {
      saveCoins(other.key, 0);
      if (other.crm) recordMergedInto(other.key, keep); // the CRM member (and its phone / LINE) is this account now
    }
    recordMergedInto(channelKey(channel, value), keep); // signing in with it later lands here
    saveCoins(keep, total);

    // Admin: this account's record gets the points (and the channel); the other record stays, at 0 points
    // and without the channel. The log carries the Cordy request.
    const keepCustomer =
      customerById(currentRecord.customerId) ??
      findMemberRecord({ crmMemberId: current.crmMemberId, phone: current.phone, email: current.email }) ??
      recordMemberSignIn({ method: current.signInMethod ?? "phone", value: current.phone, name: current.name }, undefined, current);
    const found = !separate
      ? undefined
      : (customerById(other.saved.customerId) ??
        (other.crm ? findMemberRecord({ crmMemberId: other.crm.crmMemberId, phone: other.crm.phone, email: "" }) : undefined) ??
        (channel === "phone" ? findMemberRecord({ phone: value, email: "" }) : undefined));
    const otherCustomer = found && found.id !== keepCustomer?.id ? found : undefined;
    if (otherCustomer) {
      mergeMemberRecords(otherCustomer.id, undefined, {
        loyaltyPoints: 0,
        ...(other.crm && { crmMemberId: undefined }), // the CRM member's points live on this account now
        ...(channel === "phone" && { phone: "" }),
        ...(channel === "email" && { email: "" }),
      });
    }
    if (keepCustomer) {
      mergeMemberRecords(
        keepCustomer.id,
        undefined,
        {
          crmMemberId,
          loyaltyPoints: total,
          ...(!keepCustomer.phone && next.phone && { phone: next.phone }),
          ...(!keepCustomer.email && next.email && { email: next.email }),
        },
        merging
          ? {
              by: "customer",
              how: channel === "phone" ? "ลูกค้าเชื่อมเบอร์โทรศัพท์ ยืนยันด้วย OTP" : channel === "email" ? "ลูกค้าเชื่อมอีเมล ยืนยันด้วย OTP ทางอีเมล" : "ลูกค้าเชื่อม LINE ผ่าน LINE Login",
              keptPointsBefore: current.coinBalance,
              droppedFallback: otherCustomer
                ? {
                    id: otherCustomer.id,
                    name: `${otherCustomer.firstName} ${otherCustomer.lastName}`.trim(),
                    phone: otherCustomer.phone,
                    email: otherCustomer.email,
                    crmMemberId: otherCustomer.crmMemberId,
                    points: added,
                  }
                : other.crm
                  ? { name: other.crm.name, phone: other.crm.phone, email: other.crm.email, crmMemberId: other.crm.crmMemberId, points: added }
                  : { name: labelFor(channel, value, other.saved.name ?? ""), phone: channel === "phone" ? value : "", points: added },
            }
          : undefined,
      );
    }
    saveAccount(keep, {
      name: currentRecord.name ?? current.name,
      phone: next.phone || undefined,
      email: currentRecord.email ?? (next.email || undefined),
      googleEmail: next.googleEmail,
      lineUserId: next.lineUserId,
      crmMemberId,
      customerId: keepCustomer?.id,
    });

    const signedIn = applySession(next);
    refreshCollectedCoupons();
    return { member: merging ? "merged" : crmMemberId ? "crm" : "new", coinsTransferred: added, name: signedIn.name, missingProfile: missingOf(signedIn) };
  };

  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms)); // stands in for the member service

  const logout = () => {
    setUser(null);
    session = undefined;
    if (!isServer) {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {}
    }
  };

  const updateProfile: AuthContextValue["updateProfile"] = async (patch) => {
    await wait(500);
    const key = session?.accountKey;
    if (key) saveAccount(key, patch);
    else {
      try {
        localStorage.setItem(PROFILE_KEY, JSON.stringify({ ...readAccount(undefined), ...patch }));
      } catch {}
    }
    setUser((u) => (u ? { ...u, ...patch } : u));
    const u = user();
    if (u && ("birthDate" in patch || "gender" in patch)) {
      recordMemberProfile({ crmMemberId: session?.crmMemberId, phone: u.phone, email: u.email }, {
        ...("birthDate" in patch && { birthDate: patch.birthDate ?? "" }), // cleared on the profile page → cleared in Admin too
        ...("gender" in patch && { gender: patch.gender }),
      });
    }
  };

  // `createDialogOpenState` (not a plain signal): the modal is opened by plain buttons, so this remembers the
  // focused element at open time and restores it on close, same as CartDrawer/MobileMenu.
  const [authModalOpen, setAuthModalOpen] = createDialogOpenState();

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: () => user() !== null,
        login,
        logout,
        updateProfile,
        checkPhone: async (phone) => (await wait(600), checkFor("phone", phone)),
        linkPhone: async (phone) => (await wait(600), attach("phone", phone)),
        proveLine: async (id) => (await wait(600), id), // mock LINE Login: the account picked on its page
        checkLine: async (id) => (await wait(400), checkFor("line", id)),
        linkLine: async (id) => (await wait(600), attach("line", id)),
        checkEmail: async (email) => (await wait(600), checkFor("email", email.trim().toLowerCase())),
        linkEmail: async (email) => (await wait(600), attach("email", email.trim().toLowerCase())),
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

export type { CrmMember };
