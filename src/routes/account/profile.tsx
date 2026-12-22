import { mockLineName } from "~/lib/crm";
import { Dialog } from "@kobalte/core/dialog";
import { createEffect, createSignal, createUniqueId, For, on, onMount, Show, type JSX } from "solid-js";
import { useLocation, useNavigate } from "@solidjs/router";
import type { LineLinkReturn } from "./link-line";
import { AccountShell, AccountPanel } from "~/components/account/AccountShell";
import { TextField } from "~/components/shared/TextField";
import { Button } from "~/components/shared/Button";
import { useAuth } from "~/lib/auth";
import { pushToast } from "~/lib/toast";
import { focusFirstInvalid, formatThaiPhone } from "~/lib/validators";
import { ChangePhoneDialog } from "~/components/account/ChangePhoneDialog";
import { LinkEmailDialog } from "~/components/account/LinkEmailDialog";
import { SOCIAL_LINKS } from "~/lib/siteInfo";
import { AccountMergeStep, createMergeFlow, Phrases } from "~/components/shared/AccountMergeStep";
import { formatBirthDate } from "~/lib/adminCustomers";
import { birthDateBounds, birthDateError, needsParentalConsent, PARENTAL_CONSENT_NOTE } from "~/lib/birthDate";
import { CheckBadge, CloseMark } from "~/components/shared/icons";
import { ThaiPhonePrefix } from "~/components/shared/PhoneField";
import lineIcon from "~/assets/icons/social-line-green.svg";
import type { User } from "~/lib/types";

const GENDERS: { value: NonNullable<User["gender"]>; label: string }[] = [
  { value: "female", label: "หญิง" },
  { value: "male", label: "ชาย" },
  { value: "unspecified", label: "ไม่ระบุ" },
];

type FieldKey = "firstName" | "lastName";

/** ข้อมูลส่วนตัว — same TextField/Button set as Checkout's forms; saved through `auth.updateProfile` (mock, this browser only). */
export default function AccountProfilePage() {
  return (
    <AccountShell>
      {/* Two cards, like ที่อยู่จัดส่ง. Not keyed: verifying a new phone / linking LINE updates the user, and the form keeps what is being typed. */}
      <Show when={useAuth().user()}>
        {(user) => (
          <>
            <AccountPanel title="บัญชีสะสมคะแนน Charmiss Club" headingId="member-identity-heading">
              <div class="flex max-w-[640px] flex-col">
                <MemberIdentity user={user()} />
              </div>
            </AccountPanel>
            <AccountPanel title="ข้อมูลส่วนตัว" headingId="account-profile-heading">
              <div class="flex max-w-[640px] flex-col">
                <ProfileForm user={user()} />
              </div>
            </AccountPanel>
          </>
        )}
      </Show>
    </AccountShell>
  );
}

function ProfileForm(props: { user: User }) {
  const auth = useAuth();
  const id = createUniqueId();
  const fieldId = (key: string) => `${id}-${key}`;
  const [first = "", ...rest] = props.user.name.trim().split(/\s+/);
  const [values, setValues] = createSignal<Record<FieldKey, string>>({ firstName: first, lastName: rest.join(" ") });
  const [birthDate, setBirthDate] = createSignal(props.user.birthDate ?? "");
  const [gender, setGender] = createSignal<User["gender"]>(props.user.gender);
  // Signing in on this page (the sign-up popup asks for gender) updates the user after the form is built.
  createEffect(on(() => props.user.gender, (g) => setGender(g), { defer: true }));
  const [touched, setTouched] = createSignal<Partial<Record<FieldKey, boolean>>>({});
  const [submitted, setSubmitted] = createSignal(false);
  const [saving, setSaving] = createSignal(false);

  const v = (key: FieldKey) => values()[key].trim();
  const set = (key: FieldKey, value: string) => setValues((prev) => ({ ...prev, [key]: value }));
  const touch = (key: FieldKey) => setTouched((prev) => ({ ...prev, [key]: true }));
  const errorFor = (key: FieldKey): string | undefined => {
    switch (key) {
      case "firstName":
        return v(key) ? undefined : "กรุณากรอกชื่อ";
      case "lastName":
        return undefined;
    }
  };
  const shownError = (key: FieldKey) => (submitted() || touched()[key] ? errorFor(key) : undefined);
  // Same 13-100 rule as sign-up; optional here, so only a picked date is checked.
  const birthBounds = birthDateBounds();
  // Set once: after it is saved the member can't change it (it unlocks birthday rewards); staff change it in Admin.
  const birthLocked = () => Boolean(props.user.birthDate);
  const birthError = () => (!birthLocked() && birthDate() ? birthDateError(birthDate()) : undefined);

  const submit = async (e: SubmitEvent) => {
    e.preventDefault();
    setSubmitted(true);
    // Every invalid field now shows its error at once; jump to the first.
    if (errorFor("firstName") || birthError()) {
      focusFirstInvalid(e.currentTarget as HTMLFormElement);
      return;
    }
    setSaving(true);
    try {
      await auth.updateProfile({
        name: [v("firstName"), v("lastName")].filter(Boolean).join(" "),
        birthDate: birthLocked() ? props.user.birthDate : birthDate() || undefined,
        gender: gender(),
      });
      pushToast("บันทึกข้อมูลส่วนตัวแล้ว");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} novalidate class="flex flex-col gap-4">
      <div class="grid grid-cols-2 gap-3 sm:gap-4">
        <TextField
          id={fieldId("firstName")}
          label="ชื่อ"
          required
          autocomplete="given-name"
          value={values().firstName}
          onInput={(e) => set("firstName", e.currentTarget.value)}
          onBlur={() => touch("firstName")}
          error={shownError("firstName")}
        />
        <TextField
          id={fieldId("lastName")}
          label="นามสกุล"
          autocomplete="family-name"
          value={values().lastName}
          onInput={(e) => set("lastName", e.currentTarget.value)}
        />
      </div>
      <Show
        when={birthLocked()}
        fallback={
          <TextField
            id={fieldId("birthDate")}
            label="ระบุวันเกิด และเพศ เพื่อรับสิทธิพิเศษจากเรา"
            type="date"
            min={birthBounds.min}
            max={birthBounds.max}
            autocomplete="bday"
            value={birthDate()}
            onInput={(e) => setBirthDate(e.currentTarget.value)}
            error={submitted() ? birthError() : undefined}
          />
        }
      >
        <div class="flex flex-col gap-1.5">
          <span id={fieldId("birthDate")} class="text-sm font-medium text-ink">
            ระบุวันเกิด และเพศ เพื่อรับสิทธิพิเศษจากเรา
          </span>
          <p
            aria-labelledby={fieldId("birthDate")}
            class="flex min-h-11 items-center rounded-card border border-border bg-surface-gray/60 px-4 text-base text-ink-gray"
          >
            {formatBirthDate(props.user.birthDate)}
          </p>
          <p class="text-xs leading-[1.75] text-ink-gray">
            <Phrases text="หากต้องการแก้ไขวันเกิด กรุณาติดต่อ LINE Official:" />{" "}
            <a href={SOCIAL_LINKS.line.href} target="_blank" rel="noopener noreferrer" class="inline-block font-medium text-brand-pink underline">
              @Charmiss Cosmetics
            </a>
          </p>
        </div>
      </Show>
      <Show when={needsParentalConsent(birthLocked() ? props.user.birthDate ?? "" : birthDate())}>
        <p class="-mt-2 text-xs leading-[1.75] text-ink-gray">{PARENTAL_CONSENT_NOTE}</p>
      </Show>
      <fieldset class="flex flex-col gap-1.5">
        <legend class="mb-1.5 text-sm font-medium text-ink">เพศ</legend>
        <div class="flex flex-wrap gap-2">
          <For each={GENDERS}>
            {(g) => (
              <label
                class="flex min-h-11 cursor-pointer items-center gap-2 rounded-pill border px-4 text-sm text-ink transition-colors duration-150"
                classList={{ "border-brand-pink bg-surface-pink": gender() === g.value, "border-surface-gray bg-white": gender() !== g.value }}
              >
                <input type="radio" name={fieldId("gender")} value={g.value} checked={gender() === g.value} onChange={() => setGender(g.value)} class="size-4 accent-brand-pink" />
                {g.label}
              </label>
            )}
          </For>
        </div>
      </fieldset>

      <Button type="submit" variant="primary" class="mt-2 w-full" loading={saving()}>
        บันทึกข้อมูล
      </Button>
    </form>
  );
}

/**
 * What the member's Charmiss Club points belong to, and every way to sign in to them: the phone number, a
 * verified email and LINE. The channel this session signed in with is locked (shown, never changed here).
 * Each of the others is linked only once verified: the phone by OTP (`ChangePhoneDialog`), the email by an OTP
 * sent to it (`LinkEmailDialog`), LINE by LINE Login. One that leads to another account asks the member to
 * confirm the merge first ("ยืนยันการรวมบัญชี", with that account's points); Cordy gets a merge request.
 */
function MemberIdentity(props: { user: User }) {
  const auth = useAuth();
  const signedInWith = () => props.user.signInMethod ?? "phone";
  const [changingPhone, setChangingPhone] = createSignal(false);
  const [linkingEmail, setLinkingEmail] = createSignal(false);
  const [lineBusy, setLineBusy] = createSignal(false);
  const [lineUserId, setLineUserId] = createSignal("");
  const lineFlow = createMergeFlow({
    check: () => auth.checkLine(lineUserId()),
    save: async () => {
      const res = await auth.linkLine(lineUserId());
      setLineUserId("");
      if (res.member === "merged") pushToast("เชื่อมบัญชี LINE แล้ว", "success", `รวมคะแนนแล้ว คะแนนรวม ${(auth.user()?.coinBalance ?? 0).toLocaleString("th-TH")} คะแนน`);
      else pushToast("เชื่อมบัญชี LINE แล้ว", "success");
    },
    failed: () => {
      setLineUserId("");
      lineFlow.reset();
      pushToast("เชื่อมบัญชี LINE ไม่สำเร็จ กรุณาลองอีกครั้ง", "error");
    },
  });
  // "เชื่อมบัญชี LINE" leaves for LINE Login (`/account/link-line`); back here with the LINE account, the same
  // check / confirm as the phone and email.
  const navigate = useNavigate();
  const location = useLocation<LineLinkReturn>();
  onMount(() => {
    const back = location.state;
    if (!back?.lineUserId && !back?.cancelled) return;
    navigate(location.pathname, { replace: true, state: {} }); // a refresh doesn't link it again
    if (back.cancelled) return pushToast("ยกเลิกการเชื่อมบัญชี LINE");
    setLineUserId(back.lineUserId!);
    setLineBusy(true);
    void lineFlow.start().finally(() => setLineBusy(false));
  });
  const linkLine = () => {
    setLineBusy(true);
    navigate("/account/link-line");
  };
  const cancelLine = () => {
    lineFlow.reset();
    setLineUserId("");
  };

  return (
    <div class="flex flex-col gap-4">
      <p class="-mt-2 text-sm leading-[1.75] text-ink-gray">
        <Phrases text="เชื่อมเบอร์โทรศัพท์ LINE และอีเมล ไว้ด้วยกัน เพื่อรวมคะแนน Charmiss Club" />
      </p>

      <IdentityRow
        label="เบอร์โทรศัพท์"
        value={props.user.phone ? formatThaiPhone(props.user.phone) : undefined}
        icon={<MobileIcon />}
        prefix={<ThaiPhonePrefix />}
        locked={signedInWith() === "phone"}
        emptyLabel="ยังไม่ได้เชื่อม"
        actionLabel="เชื่อมเบอร์โทรศัพท์"
        onAction={() => setChangingPhone(true)}
      />
      <IdentityRow
        label="บัญชี LINE"
        icon={<img src={lineIcon} alt="" class="size-5" />}
        value={props.user.lineUserId ? mockLineName(props.user.lineUserId) || "บัญชี LINE" : undefined}
        locked={signedInWith() === "line"}
        emptyLabel="ยังไม่ได้เชื่อม"
        actionLabel="เชื่อมบัญชี LINE"
        busy={lineBusy()}
        onAction={linkLine}
      />
      <IdentityRow
        label="อีเมล"
        value={props.user.googleEmail || (signedInWith() === "google" || signedInWith() === "email" ? props.user.email : undefined)}
        locked={signedInWith() === "google" || signedInWith() === "email"}
        icon={<MailIcon />}
        emptyLabel="ยังไม่ได้เชื่อม"
        actionLabel="เชื่อมอีเมล"
        onAction={() => setLinkingEmail(true)}
      />

      <ChangePhoneDialog open={changingPhone()} onOpenChange={setChangingPhone} />
      <LinkEmailDialog open={linkingEmail()} onOpenChange={setLinkingEmail} />
      <Dialog open={!!lineFlow.check()} onOpenChange={(open) => !open && !lineFlow.busy() && cancelLine()}>
        <Dialog.Portal>
          <Dialog.Overlay class="fixed inset-0 z-40 bg-black/50 motion-reduce:animate-none data-[expanded]:animate-overlay-in data-[closed]:animate-overlay-out" />
          <div class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4">
            <Dialog.Content class="relative flex max-h-[90vh] w-full max-w-[429px] flex-col items-center gap-6 overflow-y-auto rounded-[32px] bg-white p-6 shadow-card outline-none motion-reduce:animate-none data-[expanded]:animate-modal-in data-[closed]:animate-modal-out sm:max-w-[500px] sm:p-10">
              <Dialog.CloseButton aria-label="ปิด" class="group absolute right-3 top-3 flex size-11 shrink-0 items-center justify-center">
                <CloseMark />
              </Dialog.CloseButton>
              <Show when={lineFlow.check()}>
                {(check) => <AccountMergeStep check={check()} busy={lineFlow.busy()} onConfirm={() => void lineFlow.confirm().then(() => lineFlow.reset())} onCancel={cancelLine} />}
              </Show>
            </Dialog.Content>
          </div>
        </Dialog.Portal>
      </Dialog>
    </div>
  );
}

/**
 * One "บัญชีสะสมคะแนน Charmiss Club" row: the channel's value with a green tick inside the field ("ใช้เข้าสู่ระบบ" for the
 * sign-in channel, else "เชื่อมแล้ว"; both read only), or "ยังไม่ได้เชื่อม" with the add / link button.
 */
function IdentityRow(props: {
  label: string;
  value?: string;
  icon?: JSX.Element;
  locked: boolean;
  /** Shown in place of the icon once the field has a value (the phone's +66 box). */
  prefix?: JSX.Element;
  emptyLabel: string;
  actionLabel: string;
  busy?: boolean;
  onAction: () => void;
}) {
  // Once linked (or used to sign in) a channel is read only: no change button.
  const showAction = () => !props.locked && !props.value;
  return (
    <div class="flex flex-col gap-1.5">
      <span class="text-sm font-medium text-ink">{props.label}</span>
      <div
        class="flex min-h-11 items-center gap-2 rounded-card border border-border pr-1.5"
        classList={{ "bg-surface-gray/60": props.locked, "bg-surface-card": !props.locked, "pl-4": !(props.value && props.prefix) }}
      >
        <Show
          when={props.value && props.prefix}
          fallback={
            <Show when={props.icon}>
              <span class="flex size-5 shrink-0 items-center justify-center text-ink-gray">{props.icon}</span>
            </Show>
          }
        >
          {props.prefix}
        </Show>
        <Show when={props.value} fallback={<span class="flex-1 text-base text-ink-placeholder">{props.emptyLabel}</span>}>
          <span class="min-w-0 flex-1 truncate py-2 text-base" classList={{ "text-ink": !props.locked, "text-ink-gray": props.locked }}>
            {props.value}
          </span>
        </Show>
        {/* Verified / linked: the tick sits inside the field, with "ใช้เข้าสู่ระบบ" for the sign-in channel. */}
        <Show when={props.value}>
          <span
            class="flex shrink-0 items-center gap-1 rounded-pill bg-success/10 px-2 py-0.5 text-xs font-medium text-success"
          >
            <CheckBadge class="size-3.5 bg-success" />
            {props.locked ? "ใช้เข้าสู่ระบบ" : "เชื่อมแล้ว"}
          </span>
        </Show>
        <Show when={showAction()}>
          <Button type="button" variant="outline" size="sm" class="!h-8 !min-h-0 shrink-0 !border-0 !bg-transparent !px-3 !py-0 lg:hover:!bg-surface-pink" loading={props.busy} onClick={() => props.onAction()}>
            {props.actionLabel}
          </Button>
        </Show>
      </div>
    </div>
  );
}

/** The mobile phone mark on the "เบอร์โทรศัพท์" row (same stroke style as the site's line icons). */
function MobileIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" class="size-5" aria-hidden="true">
      <rect x="5" y="1.75" width="10" height="16.5" rx="2.25" stroke="currentColor" stroke-width="1.5" />
      <path d="M8.5 15.25h3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
    </svg>
  );
}

/** The envelope mark on the "อีเมล" row (same stroke style as MobileIcon). */
function MailIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" class="size-5" aria-hidden="true">
      <rect x="2" y="4" width="16" height="12" rx="2.25" stroke="currentColor" stroke-width="1.5" />
      <path d="m2.75 5.5 7.25 5.25 7.25-5.25" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  );
}
