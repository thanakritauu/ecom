import { Dialog } from "@kobalte/core/dialog";
import { createSignal, onCleanup, Show } from "solid-js";
import { useAuth } from "~/lib/auth";
import { pushToast } from "~/lib/toast";
import { EMAIL_PATTERN } from "~/lib/validators";
import { AccountMergeStep, createMergeFlow } from "../shared/AccountMergeStep";
import { Button } from "../shared/Button";
import { ChevronIcon } from "../shared/ChevronIcon";
import { CloseMark } from "../shared/icons";
import { OTP_LENGTH, OtpCodeInput } from "../shared/OtpCodeInput";
import { TextField } from "../shared/TextField";

const RESEND_SECONDS = 60;

/**
 * "เชื่อมอีเมล" on the profile: an OTP sent to the email (prototype: any 6 digits; Dev sends the real mail
 * and its resend), then the confirm modal with that email's account points ("ยืนยันการรวมบัญชี"), same as a
 * phone or LINE. Once linked the email is read only.
 */
export function LinkEmailDialog(props: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const auth = useAuth();
  const current = () => auth.user()?.googleEmail ?? "";
  const [step, setStep] = createSignal<"email" | "otp" | "merge">("email");
  const [email, setEmail] = createSignal("");
  const [tried, setTried] = createSignal(false);
  const [otp, setOtp] = createSignal("");
  const [otpTried, setOtpTried] = createSignal(false);
  const [formError, setFormError] = createSignal<string>();
  const [saving, setSaving] = createSignal(false);
  const [resendIn, setResendIn] = createSignal(0);

  let timer: ReturnType<typeof setInterval> | undefined;
  const startTimer = () => {
    clearInterval(timer);
    setResendIn(RESEND_SECONDS);
    timer = setInterval(() => setResendIn((n) => (n <= 1 ? (clearInterval(timer), 0) : n - 1)), 1000);
  };
  onCleanup(() => clearInterval(timer));

  const value = () => email().trim().toLowerCase();
  const same = () => !!current() && value() === current().toLowerCase();
  const emailError = () => {
    if (!tried()) return undefined;
    if (!value()) return "กรุณากรอกอีเมล";
    if (!EMAIL_PATTERN.test(value())) return "รูปแบบอีเมลไม่ถูกต้อง เช่น name@example.com";
    return same() ? "อีเมลนี้เชื่อมกับบัญชีของคุณอยู่แล้ว" : undefined;
  };
  const otpError = () => (otpTried() && otp().length < OTP_LENGTH ? `กรุณากรอกรหัส OTP ให้ครบ ${OTP_LENGTH} หลัก` : undefined);

  const reset = () => {
    clearInterval(timer);
    setStep("email");
    setEmail("");
    setTried(false);
    setOtp("");
    setOtpTried(false);
    setFormError(undefined);
    setSaving(false);
    mergeFlow.reset();
  };
  const close = () => {
    props.onOpenChange(false);
    setTimeout(reset, 200); // after the close animation
  };

  const requestOtp = (e: SubmitEvent) => {
    e.preventDefault();
    setTried(true);
    if (emailError()) return document.getElementById("link-email-address")?.focus();
    setFormError(undefined);
    setOtp("");
    setOtpTried(false);
    setStep("otp");
    startTimer();
    setTimeout(() => document.getElementById("link-email-otp")?.focus(), 50);
  };

  const mergeFlow = createMergeFlow({
    check: () => auth.checkEmail(value()),
    save: async () => {
      const res = await auth.linkEmail(value());
      pushToast("เชื่อมอีเมลแล้ว", "success", res.member === "merged" ? `รวมคะแนนแล้ว คะแนนรวม ${(auth.user()?.coinBalance ?? 0).toLocaleString("th-TH")} คะแนน` : undefined);
      close();
    },
    failed: () => {
      setFormError("เชื่อมอีเมลไม่สำเร็จ กรุณาลองอีกครั้ง");
      mergeFlow.reset();
      setStep("email");
    },
  });

  const confirm = async () => {
    setOtpTried(true);
    if (otp().length < OTP_LENGTH) return document.getElementById("link-email-otp")?.focus();
    setSaving(true);
    const outcome = await mergeFlow.start();
    setSaving(false);
    if (outcome === "open") setStep("merge");
  };

  return (
    <Dialog
      open={props.open}
      onOpenChange={(open) => {
        if (open) return props.onOpenChange(true);
        if (!saving() && !mergeFlow.busy()) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay class="fixed inset-0 z-40 bg-black/50 motion-reduce:animate-none data-[expanded]:animate-overlay-in data-[closed]:animate-overlay-out" />
        <div class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4">
          <Dialog.Content class="relative flex max-h-[90vh] w-full max-w-[429px] flex-col items-center gap-6 overflow-y-auto rounded-[32px] bg-white p-6 shadow-card outline-none motion-reduce:animate-none data-[expanded]:animate-modal-in data-[closed]:animate-modal-out sm:max-w-[500px] sm:p-10">
            <Dialog.CloseButton aria-label="ปิด" class="group absolute right-3 top-3 flex size-11 shrink-0 items-center justify-center">
              <CloseMark />
            </Dialog.CloseButton>

            <Show when={step() === "merge" && mergeFlow.check()}>
              {(check) => <AccountMergeStep check={check()} busy={mergeFlow.busy()} onConfirm={() => void mergeFlow.confirm()} onCancel={close} />}
            </Show>

            <Show when={step() === "email"}>
              <div class="mt-4 flex flex-col items-center gap-2 text-center">
                <Dialog.Title as="h2" class="text-2xl font-semibold text-ink">
                  เชื่อมอีเมล
                </Dialog.Title>
                <Dialog.Description class="text-base leading-[1.75] text-ink-gray">เราจะส่งรหัส OTP ไปที่อีเมล เพื่อยืนยันว่าเป็นอีเมลของคุณ</Dialog.Description>
              </div>
              <Show when={formError()}>
                <p class="w-full rounded-card bg-danger-soft px-4 py-2 text-center text-sm text-danger-strong" role="alert">
                  {formError()}
                </p>
              </Show>
              <form onSubmit={requestOtp} novalidate class="flex w-full flex-col gap-4">
                <TextField
                  id="link-email-address"
                  label="อีเมล"
                  type="email"
                  inputMode="email"
                  autocomplete="email"
                  placeholder="name@example.com"
                  value={email()}
                  onInput={(e) => setEmail(e.currentTarget.value)}
                  error={emailError()}
                />
                <Button type="submit" variant="primary" class="w-full">
                  ขอรหัส OTP
                </Button>
              </form>
            </Show>

            <Show when={step() === "otp"}>
              <button
                type="button"
                onClick={() => setStep("email")}
                class="absolute left-4 top-4 flex min-h-11 items-center gap-1 rounded-pill px-3 text-sm font-medium text-ink-gray transition-colors duration-150 lg:hover:bg-surface-gray"
              >
                <ChevronIcon direction="left" class="size-5" />
                เปลี่ยนอีเมล
              </button>
              <div class="mt-8 flex flex-col items-center gap-2 text-center">
                <Dialog.Title as="h2" class="text-2xl font-semibold text-ink">
                  กรอกรหัส OTP
                </Dialog.Title>
                <p class="text-base leading-[1.75] text-ink-gray">
                  เราส่งรหัส 6 หลักไปที่ <span class="inline-block max-w-full break-all font-medium text-ink">{value()}</span>
                </p>
              </div>
              <OtpCodeInput
                id="link-email-otp"
                value={otp()}
                onInput={(digits) => {
                  setOtp(digits);
                  if (digits.length === OTP_LENGTH && !saving()) void confirm();
                }}
                error={otpError()}
              />
              <Button type="button" variant="primary" class="w-full" loading={saving()} onClick={() => void confirm()}>
                ยืนยัน
              </Button>
              <p class="text-sm text-ink-gray">
                ไม่ได้รับรหัส?{" "}
                <Show when={resendIn() === 0} fallback={<span>ส่งอีกครั้งได้ใน {resendIn()} วินาที</span>}>
                  <button
                    type="button"
                    onClick={() => {
                      startTimer();
                      pushToast("ส่งรหัส OTP ไปที่อีเมลอีกครั้งแล้ว");
                    }}
                    class="min-h-11 font-medium text-brand-pink underline"
                  >
                    ส่งรหัสอีกครั้ง
                  </button>
                </Show>
              </p>
            </Show>
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog>
  );
}
