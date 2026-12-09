import { createContext, createSignal, onMount, useContext, type JSX } from "solid-js";
import { isServer } from "solid-js/web";
import type { User } from "./types";
import { MOCK_USER } from "./accountData";
import { createDialogOpenState } from "./focusRestore";
import { crmMemberByLine, crmMemberByPhone, lookupCrmMember, MOCK_LINE_PROFILE, type CrmMember, type SignInIdentity } from "./crm";
import { findCustomerByPhone, findMemberCustomerCode, recordMemberPhone, recordMemberProfile, recordMemberSignIn } from "./memberRegistry";

/** What sign-in found: an existing Charmiss Club (CRM) member whose coins were carried over, or a brand-new member. */
export type SignInResult = {
  member: "crm" | "new";
  coinsTransferred: number;
  name: string;
  /** Profile fields neither the CRM nor this member's saved profile has — the Auth Modal asks for these ("ข้อมูลเพิ่มเติม"). */
  missingProfile: ProfileExtraField[];
  /**
   * Signed in with LINE / Google and no phone number yet. Charmiss Club points belong to the LINE account
   * and the phone number, so the Auth Modal asks for the phone (with OTP) before anything else.
   */
  needsPhone: boolean;
};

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
  linkPhone: (phone: string) => Promise<SignInResult>;
  /** "เปลี่ยนเบอร์" on the profile, after OTP on the new number. Throws `PhoneTakenError` if another member has it. */
  changePhone: (phone: string) => Promise<void>;
  /** "เชื่อมบัญชี LINE" on the profile (mock: the LINE login comes back at once). */
  linkLine: () => Promise<void>;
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
/**
 * Profile edits per account (keyed by `accountKey`), so signing out and back in
 * as the same member keeps what they saved — e.g. a skipped "ข้อมูลเพิ่มเติม"
 * step is asked again only if birth date / gender are still missing.
 */
const PROFILES_KEY = "charmiss:auth:profiles";

/**
 * LINE / Google sign-ins → the phone number the member verified for them (stands in for the backend's
 * identity link), so the next LINE / Google sign-in lands on the same member without asking again.
 */
const LINKED_PHONES_KEY = "charmiss:auth:linked-phones";
/** The LINE account linked to this phone, if a LINE sign-in was linked to it. */
function readLinkedLine(phone: string): string | undefined {
  const d = phone.replace(/\D/g, "");
  const key = Object.entries(readLinkedPhones()).find(([k, p]) => k.startsWith("line:") && p.replace(/\D/g, "") === d)?.[0];
  return key?.slice("line:".length);
}
// Emails match case-insensitively; LINE user ids are case-sensitive.
const identityKey = (identity: Pick<SignInIdentity, "method" | "value">) =>
  `${identity.method}:${identity.method === "line" ? identity.value.trim() : identity.value.trim().toLowerCase()}`;

function readLinkedPhones(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(LINKED_PHONES_KEY) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

function saveLinkedPhone(keys: string[], phone: string) {
  try {
    localStorage.setItem(LINKED_PHONES_KEY, JSON.stringify({ ...readLinkedPhones(), ...Object.fromEntries(keys.map((k) => [k, phone])) }));
  } catch {}
}

function readProfiles(): Record<string, ProfilePatch> {
  try {
    return JSON.parse(localStorage.getItem(PROFILES_KEY) ?? "{}") as Record<string, ProfilePatch>;
  } catch {
    return {};
  }
}

function readProfile(accountKey: string | undefined): ProfilePatch {
  try {
    if (accountKey) return readProfiles()[accountKey] ?? {};
    return JSON.parse(localStorage.getItem(PROFILE_KEY) ?? "{}") as ProfilePatch;
  } catch {
    return {};
  }
}

type StoredSession = Pick<User, "name" | "email" | "phone" | "coinBalance" | "memberSource" | "birthDate" | "gender" | "lineUserId"> & {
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
    coinsTransferred: crm?.coins ?? 0,
    name: signedIn.name,
    missingProfile: (["birthDate", "gender"] as const).filter((field) => !signedIn[field]),
    needsPhone: !signedIn.phone,
  });

  const login: AuthContextValue["login"] = async (identity) => {
    // A LINE / Google account linked to a phone before: that phone's member.
    const linkedPhone = identity.method === "line" || identity.method === "google" ? (isServer ? undefined : readLinkedPhones()[identityKey(identity)]) : undefined;
    const crm = (await lookupCrmMember(identity)) ?? (linkedPhone ? crmMemberByPhone(linkedPhone) : undefined);
    const next: StoredSession = {
      name: crm?.name ?? identity.name ?? MOCK_USER.name,
      phone: identity.method === "phone" ? identity.value : (crm?.phone ?? linkedPhone ?? ""),
      email: identity.method === "email" || identity.method === "google" ? identity.value : (crm?.email ?? ""),
      // CRM members start with the coins carried over; a new member starts at 0.
      coinBalance: crm?.coins ?? 0,
      memberSource: crm ? "crm" : "new",
      birthDate: crm?.birthDate,
      gender: crm?.gender,
      accountKey: accountKeyFor(identity, crm?.crmMemberId),
      crmMemberId: crm?.crmMemberId,
      lineUserId: identity.method === "line" ? identity.value : (crm?.lineUserId ?? (identity.method === "phone" ? readLinkedLine(identity.value) : undefined)),
    };
    lastIdentity = identity;
    recordMemberSignIn(identity, crm, next);
    // What this member saved before (on this browser) wins over the CRM copy.
    return resultFor(applySession(next), crm);
  };

  const linkPhone: AuthContextValue["linkPhone"] = async (phone) => {
    const current = session;
    if (!current) throw new Error("not-signed-in");
    const crm = await lookupCrmMember({ method: "phone", value: phone });
    // A CRM member already linked to a different LINE account: this number isn't this person's to claim.
    if (crm?.lineUserId && current.lineUserId && crm.lineUserId !== current.lineUserId) throw new PhoneTakenError();
    const holder = findCustomerByPhone(phone);
    if (!crm && holder && holder.email.trim().toLowerCase() !== current.email.trim().toLowerCase()) throw new PhoneTakenError();
    const next: StoredSession = crm
      ? {
          // This is that Charmiss Club member: their points, name and profile; the LINE / Google sign-in is linked to them.
          ...current,
          name: crm.name,
          phone,
          email: current.email || crm.email,
          coinBalance: crm.coins,
          memberSource: "crm",
          birthDate: crm.birthDate,
          gender: crm.gender,
          accountKey: crm.crmMemberId,
          crmMemberId: crm.crmMemberId,
        }
      : { ...current, phone };
    recordMemberSignIn({ method: "phone", value: phone, name: next.name }, crm, next);
    if (!crm) recordMemberPhone({ phone: "", email: current.email }, phone);
    saveLinkedPhone([lastIdentity, current.lineUserId ? { method: "line" as const, value: current.lineUserId } : undefined].filter((i) => !!i).map((i) => identityKey(i!)), phone);
    return resultFor(applySession(next), crm);
  };

  const changePhone: AuthContextValue["changePhone"] = async (phone) => {
    await new Promise((resolve) => setTimeout(resolve, 600));
    const current = session;
    const u = user();
    if (!current || !u) throw new Error("not-signed-in");
    const crm = crmMemberByPhone(phone);
    const holder = findCustomerByPhone(phone);
    const mine = (id?: string) => !!id && id === current.crmMemberId;
    if ((crm && !mine(crm.crmMemberId)) || (holder && !mine(holder.crmMemberId) && holder.email.trim().toLowerCase() !== u.email.trim().toLowerCase())) {
      throw new PhoneTakenError();
    }
    recordMemberPhone({ crmMemberId: current.crmMemberId, phone: u.phone, email: u.email }, phone);
    // Profile edits sit on top of the session, so the new number goes in both.
    const profiles = readProfiles();
    if (current.accountKey && profiles[current.accountKey]?.phone) {
      try {
        localStorage.setItem(PROFILES_KEY, JSON.stringify({ ...profiles, [current.accountKey]: { ...profiles[current.accountKey], phone } }));
      } catch {}
    }
    // Its LINE / Google sign-ins now lead to the new number.
    const links = readLinkedPhones();
    const moved = Object.keys(links).filter((k) => links[k].replace(/\D/g, "") === u.phone.replace(/\D/g, ""));
    if (current.lineUserId) moved.push(identityKey({ method: "line", value: current.lineUserId }));
    if (moved.length) saveLinkedPhone(moved, phone);
    applySession({ ...current, phone });
  };

  const linkLine: AuthContextValue["linkLine"] = async () => {
    await new Promise((resolve) => setTimeout(resolve, 600));
    const current = session;
    if (!current) throw new Error("not-signed-in");
    // Mock LINE login: the demo LINE account belongs to its CRM member; anyone else gets a LINE account of their own.
    const owner = crmMemberByLine(MOCK_LINE_PROFILE.lineUserId);
    const lineUserId = owner && owner.crmMemberId === current.crmMemberId ? MOCK_LINE_PROFILE.lineUserId : `U-line-${current.accountKey ?? Date.now()}`;
    if (current.phone) saveLinkedPhone([identityKey({ method: "line", value: lineUserId })], current.phone);
    applySession({ ...current, lineUserId });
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
      if (account.accountKey) localStorage.setItem(PROFILES_KEY, JSON.stringify({ ...readProfiles(), [account.accountKey]: next }));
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
        changePhone,
        linkLine,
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
