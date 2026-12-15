/**
 * Mock Charmiss Club CRM (prototype — no real CRM connection). The old loyalty
 * program's members, looked up by phone, email or LINE when someone signs in on
 * the website. A match means "existing Charmiss Club member": their coins are
 * carried over to the web account automatically. A real integration replaces
 * `lookupCrmMember` with the CRM's member-lookup API; nothing else changes.
 *
 * QA: phone 081-234-5678, email kamolchanok@example.com or the mock LINE account
 * are existing members; so is the mock persona Nutcha S. (`accountData.ts`
 * `MOCK_USER`, 089-123-4567 / nutcha.s@example.com — Admin's cust-2), whose
 * 3,500 coins are the carry-over her `/account/points` history starts from.
 * Any other phone/email (and Google) signs up as new.
 * Birth date / gender: กมลชนก (phone 081 / LINE) already has both in the CRM, so
 * she skips the Auth Modal's "ข้อมูลเพิ่มเติม" step; the others don't, so they get it.
 */
export type CrmMember = {
  crmMemberId: string;
  name: string;
  phone: string;
  email: string;
  lineUserId?: string;
  coins: number;
  /** ISO `YYYY-MM-DD` — same format as `User["birthDate"]`. */
  birthDate?: string;
  gender?: "female" | "male" | "unspecified";
  /** ISO date of the member's last purchase or point activity in the CRM. */
  lastActiveAt: string;
};

const CRM_MEMBERS: CrmMember[] = [
  { crmMemberId: "CRM-000071", name: "Nutcha S.", phone: "0891234567", email: "nutcha.s@example.com", coins: 3500, lastActiveAt: "2026-09-10" },
  { crmMemberId: "CRM-000182", name: "กมลชนก ใจดี", phone: "0812345678", email: "kamolchanok@example.com", lineUserId: "U-line-kamolchanok", coins: 3500, birthDate: "1996-08-21", gender: "female", lastActiveAt: "2026-08-02" },
  { crmMemberId: "CRM-000245", name: "พิมพ์ชนก ส.", phone: "0898765432", email: "pimchanok@example.com", coins: 1280, lastActiveAt: "2026-05-18" },
  // QA: many points and no activity for years, so taking it over asks for the birth date on record (12 เม.ย. 2531).
  { crmMemberId: "CRM-000318", name: "สมศรี มีสุข", phone: "0865554444", email: "somsri.m@example.com", coins: 12400, birthDate: "1988-04-12", gender: "female", lastActiveAt: "2022-11-03" },
];

/** The profile our mock "Continue with LINE" returns — linked to a CRM member, so LINE demonstrates the carry-over. */
export const MOCK_LINE_PROFILE = { lineUserId: "U-line-kamolchanok", name: "กมลชนก ใจดี" };
/** The profile our mock "Continue with Google" returns — not in the CRM, so Google demonstrates a new sign-up. */
export const MOCK_GOOGLE_PROFILE = { email: "mint.p@gmail.com", name: "มิ้นท์ ป." };

export type SignInMethod = "phone" | "email" | "line" | "google";
export type SignInIdentity = { method: SignInMethod; value: string; name?: string };

const digits = (s: string) => s.replace(/\D/g, "");

export async function lookupCrmMember(identity: SignInIdentity): Promise<CrmMember | undefined> {
  await new Promise((resolve) => setTimeout(resolve, 900)); // stands in for the CRM API round-trip
  const v = identity.value.trim().toLowerCase();
  return CRM_MEMBERS.find((m) => {
    if (identity.method === "phone") return digits(m.phone) === digits(v);
    if (identity.method === "line") return m.lineUserId === identity.value;
    return m.email.toLowerCase() === v; // email + Google both match on email
  });
}

/** The CRM member who owns this phone number (no round-trip: used to stop one number landing on two members). */
export function crmMemberByPhone(phone: string): CrmMember | undefined {
  const d = digits(phone);
  return d ? CRM_MEMBERS.find((m) => digits(m.phone) === d) : undefined;
}

/** The CRM member with this id. */
export function crmMemberById(crmMemberId: string): CrmMember | undefined {
  return CRM_MEMBERS.find((m) => m.crmMemberId === crmMemberId);
}

/** At or above this many points, taking over a dormant CRM member asks for one more proof. */
export const HIGH_POINTS = 5000;
/** No CRM activity for this long counts as dormant (the number may have changed hands since). */
export const DORMANT_DAYS = 365;
/** A CRM member whose points are worth an extra check before anyone takes them over by phone OTP alone. */
export function needsExtraCheck(member: CrmMember, now = new Date()): boolean {
  const idleDays = (now.getTime() - new Date(member.lastActiveAt).getTime()) / 86_400_000;
  return member.coins >= HIGH_POINTS && idleDays >= DORMANT_DAYS;
}

/** The CRM member linked to this LINE account. */
export function crmMemberByLine(lineUserId: string): CrmMember | undefined {
  return CRM_MEMBERS.find((m) => m.lineUserId === lineUserId);
}

/** "5 ต.ค. 2569" — the Thai date-label format every Admin date already uses. */
export function todayThaiLabel(date = new Date()): string {
  const months = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
  return `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear() + 543}`;
}
