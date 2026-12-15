import { createSignal, createUniqueId, For, Show } from "solid-js";
import { AccountShell, AccountPanel } from "~/components/account/AccountShell";
import { TextField } from "~/components/shared/TextField";
import { Button } from "~/components/shared/Button";
import { IdentityTakenError, useAuth } from "~/lib/auth";
import { pushToast } from "~/lib/toast";
import { EMAIL_PATTERN, focusFirstInvalid, formatThaiPhone } from "~/lib/validators";
import { ChangePhoneDialog } from "~/components/account/ChangePhoneDialog";
import { birthDateBounds, birthDateError, needsParentalConsent, PARENTAL_CONSENT_NOTE } from "~/lib/birthDate";
import { ThaiPhonePrefix } from "~/components/shared/PhoneField";
import { CheckBadge } from "~/components/shared/icons";
import lineIcon from "~/assets/icons/social-line.svg";
import googleIcon from "~/assets/icons/social-google.svg";
import type { User } from "~/lib/types";

const GENDERS: { value: NonNullable<User["gender"]>; label: string }[] = [
  { value: "female", label: "หญิง" },
  { value: "male", label: "ชาย" },
  { value: "unspecified", label: "ไม่ระบุ" },
];

type FieldKey = "firstName" | "lastName" | "email";

/** ข้อมูลส่วนตัว — same TextField/Button set as Checkout's forms; saved through `auth.updateProfile` (mock, this browser only). */
export default function AccountProfilePage() {
  return (
    <AccountShell>
      <AccountPanel title="ข้อมูลส่วนตัว" headingId="account-profile-heading">
        {/* Not keyed: verifying a new phone / linking LINE updates the user, and the form keeps what is being typed. */}
        <Show when={useAuth().user()}>
          {(user) => (
            <div class="flex max-w-[640px] flex-col gap-6">
              <MemberIdentity user={user()} />
              <ProfileForm user={user()} />
            </div>
          )}
        </Show>
      </AccountPanel>
    </AccountShell>
  );
}

function ProfileForm(props: { user: User }) {
  const auth = useAuth();
  const id = createUniqueId();
  const fieldId = (key: string) => `${id}-${key}`;
  const [first = "", ...rest] = props.user.name.trim().split(/\s+/);
  const [values, setValues] = createSignal<Record<FieldKey, string>>({ firstName: first, lastName: rest.join(" "), email: props.user.email });
  const [birthDate, setBirthDate] = createSignal(props.user.birthDate ?? "");
  const [gender, setGender] = createSignal<User["gender"]>(props.user.gender);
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
      case "email":
        if (!v(key)) return "กรุณากรอกอีเมล";
        return EMAIL_PATTERN.test(v(key)) ? undefined : "รูปแบบอีเมลไม่ถูกต้อง เช่น name@example.com";
    }
  };
  const shownError = (key: FieldKey) => (submitted() || touched()[key] ? errorFor(key) : undefined);
  // Same 13-100 rule as sign-up; optional here, so only a picked date is checked.
  const birthBounds = birthDateBounds();
  const birthError = () => (birthDate() ? birthDateError(birthDate()) : undefined);

  const submit = async (e: SubmitEvent) => {
    e.preventDefault();
    setSubmitted(true);
    // Every invalid field now shows its error at once; jump to the first.
    if ((["firstName", "email"] as FieldKey[]).some((k) => errorFor(k)) || birthError()) {
      focusFirstInvalid(e.currentTarget as HTMLFormElement);
      return;
    }
    setSaving(true);
    try {
      await auth.updateProfile({
        name: [v("firstName"), v("lastName")].filter(Boolean).join(" "),
        email: v("email"),
        birthDate: birthDate() || undefined,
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
      <TextField
        id={fieldId("email")}
        label="อีเมล"
        required
        type="email"
        inputMode="email"
        autocomplete="email"
        value={values().email}
        onInput={(e) => set("email", e.currentTarget.value)}
        onBlur={() => touch("email")}
        error={shownError("email")}
      />
      <p class="mt-2 border-t border-surface-gray pt-4 text-sm font-medium text-ink">ระบุวันเกิด และเพศ เพื่อรับสิทธิพิเศษจากเรา</p>
      <TextField
        id={fieldId("birthDate")}
        label="วันเกิด"
        type="date"
        min={birthBounds.min}
        max={birthBounds.max}
        autocomplete="bday"
        value={birthDate()}
        onInput={(e) => setBirthDate(e.currentTarget.value)}
        error={submitted() ? birthError() : undefined}
      />
      <Show when={needsParentalConsent(birthDate())}>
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

      <Button type="submit" variant="primary" class="w-full sm:w-fit" loading={saving()}>
        บันทึกข้อมูล
      </Button>
    </form>
  );
}

/**
 * What the member's Charmiss Club points belong to: the phone number, and the LINE / Google accounts that
 * lead to it. None is typed into the form: the phone changes only after an OTP to the new number
 * (`ChangePhoneDialog`, which also offers to merge an old account), LINE / Google are linked by signing in to them.
 */
function MemberIdentity(props: { user: User }) {
  const auth = useAuth();
  const [changing, setChanging] = createSignal(false);
  const [linking, setLinking] = createSignal<"line" | "google">();
  const link = async (channel: "line" | "google") => {
    const name = channel === "line" ? "LINE" : "Google";
    setLinking(channel);
    try {
      await (channel === "line" ? auth.linkLine() : auth.linkGoogle());
      pushToast(`เชื่อมบัญชี ${name} แล้ว`, "success");
    } catch (err) {
      if (err instanceof IdentityTakenError) pushToast(`บัญชี ${name} นี้เชื่อมกับสมาชิกคนอื่นแล้ว`, "error", "ติดต่อ Charmiss ทาง LINE เพื่อให้ทีมงานช่วยรวมบัญชี");
      else pushToast(`เชื่อมบัญชี ${name} ไม่สำเร็จ กรุณาลองอีกครั้ง`, "error");
    } finally {
      setLinking(undefined);
    }
  };
  return (
    <section aria-labelledby="member-identity-heading" class="flex flex-col gap-4 border-b border-surface-gray pb-6">
      <div class="flex flex-col gap-1">
        <h3 id="member-identity-heading" class="text-base font-semibold text-ink">
          บัญชีสะสมคะแนน
        </h3>
        <p class="text-sm leading-[1.75] text-ink-gray">คะแนน Charmiss Club ผูกกับเบอร์โทรศัพท์ เชื่อม LINE และ Google ไว้ เพื่อเข้าสู่ระบบได้ทุกช่องทาง</p>
      </div>

      <div class="flex flex-col gap-1.5">
        <span class="text-sm font-medium text-ink">เบอร์โทรศัพท์</span>
        <div class="flex min-h-11 items-center gap-2 rounded-card border border-border bg-surface-card pr-1.5">
          <Show
            when={props.user.phone}
            fallback={<span class="flex-1 px-4 text-base text-ink-placeholder">ยังไม่ได้ยืนยันเบอร์</span>}
          >
            <ThaiPhonePrefix />
            <span class="min-w-0 flex-1 whitespace-nowrap px-1 text-base text-ink">{formatThaiPhone(props.user.phone)}</span>
          </Show>
          <Button type="button" variant="outline" size="sm" class="shrink-0" onClick={() => setChanging(true)}>
            {props.user.phone ? "เปลี่ยนเบอร์" : "เพิ่มเบอร์"}
          </Button>
        </div>
        <Show when={props.user.phone}>
          <p class="flex items-center gap-1 text-sm text-success">
            <CheckBadge class="size-4 bg-success" />
            ยืนยันเบอร์แล้ว
          </p>
        </Show>
      </div>

      <LinkedChannel label="บัญชี LINE" icon={lineIcon} linked={!!props.user.lineUserId} busy={linking() === "line"} onLink={() => void link("line")} />
      <LinkedChannel
        label="บัญชี Google"
        icon={googleIcon}
        linked={!!props.user.googleEmail}
        detail={props.user.googleEmail}
        busy={linking() === "google"}
        onLink={() => void link("google")}
      />

      <ChangePhoneDialog open={changing()} onOpenChange={setChanging} />
    </section>
  );
}

/** One "เชื่อมบัญชี" row (LINE / Google): linked with a tick, or a button that signs in to it. */
function LinkedChannel(props: { label: string; icon: string; linked: boolean; detail?: string; busy: boolean; onLink: () => void }) {
  return (
    <div class="flex flex-col gap-1.5">
      <span class="text-sm font-medium text-ink">{props.label}</span>
      <div class="flex min-h-11 items-center gap-2 rounded-card border border-border bg-surface-card pl-4 pr-1.5">
        <img src={props.icon} alt="" class="size-5 shrink-0" />
        <Show
          when={props.linked}
          fallback={
            <>
              <span class="flex-1 text-base text-ink-placeholder">ยังไม่ได้เชื่อม</span>
              <Button type="button" variant="outline" size="sm" class="shrink-0" loading={props.busy} onClick={() => props.onLink()}>
                เชื่อม{props.label}
              </Button>
            </>
          }
        >
          <Show when={props.detail}>
            <span class="min-w-0 flex-1 truncate py-2 text-base text-ink">{props.detail}</span>
          </Show>
          <span class="flex shrink-0 items-center gap-1 py-2 pr-2.5 text-sm text-success" classList={{ "flex-1": !props.detail }}>
            <CheckBadge class="size-4 bg-success" />
            เชื่อมแล้ว
          </span>
        </Show>
      </div>
    </div>
  );
}
