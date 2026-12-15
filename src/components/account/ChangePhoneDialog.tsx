import { Dialog } from "@kobalte/core/dialog";
import { createSignal, onCleanup, Show } from "solid-js";
import { PhoneTakenError, useAuth, type PhoneProof } from "~/lib/auth";
import { AccountMergeStep, createMergeFlow } from "../shared/AccountMergeStep";
import { pushToast } from "~/lib/toast";
import { formatThaiPhone, isThaiMobile, thaiPhoneError, toStoredThaiPhone } from "~/lib/validators";
import { Button } from "../shared/Button";
import { ChevronIcon } from "../shared/ChevronIcon";
import { CloseMark } from "../shared/icons";
import { OTP_LENGTH, OtpCodeInput } from "../shared/OtpCodeInput";
import { PhoneField } from "../shared/PhoneField";

const RESEND_SECONDS = 60;

/**
 * "เปลี่ยนเบอร์" on the profile. Charmiss Club points belong to the LINE account and the phone number,
 * so a new number is only saved after an OTP to it (prototype: any 6 digits), and never one that
 * another member already holds without the member's OK: a number on another web account offers to
 * merge the two ("พบบัญชีเดิมของคุณ"), same step as the Login popup's.
 */
export function ChangePhoneDialog(props: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const auth = useAuth();
  const current = () => auth.user()?.phone ?? "";
  const [step, setStep] = createSignal<"phone" | "otp" | "merge">("phone");

  const [phone, setPhone] = createSignal("");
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

  const same = () => !!current() && toStoredThaiPhone(phone()).replace(/\D/g, "") === current().replace(/\D/g, "");
  const phoneError = () => {
    if (!tried()) return undefined;
    return thaiPhoneError(phone()) ?? (same() ? "เบอร์นี้คือเบอร์ปัจจุบันของคุณ" : undefined);
  };
  const phoneValid = () => isThaiMobile(phone()) && !same();
  const otpError = () => (otpTried() && otp().length < OTP_LENGTH ? `กรุณากรอกรหัส OTP ให้ครบ ${OTP_LENGTH} หลัก` : undefined);
  const masked = () => {
    const d = formatThaiPhone(phone()).replace(/\D/g, "");
    return `+66 ${d.slice(0, 2)}-•••-${d.slice(5)}`;
  };

  const reset = () => {
    clearInterval(timer);
    setStep("phone");
    setPhone("");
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
    if (!phoneValid()) return document.getElementById("change-phone-number")?.focus();
    setFormError(undefined);
    setOtp("");
    setOtpTried(false);
    setStep("otp");
    startTimer();
    setTimeout(() => document.getElementById("change-phone-otp")?.focus(), 50);
  };

  // Saves the number (joining / merging as `checkPhone` said) and says what happened.
  const save = async (proof: PhoneProof) => {
    const res = await auth.changePhone(toStoredThaiPhone(phone()), proof);
    if (res.member === "merged") pushToast("รวมบัญชีเรียบร้อย", "success", `คะแนนรวม ${(auth.user()?.coinBalance ?? 0).toLocaleString("th-TH")} คะแนน`);
    else pushToast(current() ? "เปลี่ยนเบอร์โทรศัพท์แล้ว" : "เพิ่มเบอร์โทรศัพท์แล้ว", "success", "คะแนน Charmiss Club อยู่กับเบอร์นี้");
    close();
  };
  const mergeFlow = createMergeFlow({
    phone: () => toStoredThaiPhone(phone()),
    save,
    failed: (err) => {
      setFormError(err instanceof PhoneTakenError ? "เบอร์นี้ผูกกับสมาชิกคนอื่นแล้ว กรุณาใช้เบอร์อื่น" : "เปลี่ยนเบอร์ไม่สำเร็จ กรุณาลองอีกครั้ง");
      mergeFlow.reset();
      setStep("phone");
    },
  });

  const confirm = async () => {
    setOtpTried(true);
    if (otp().length < OTP_LENGTH) return document.getElementById("change-phone-otp")?.focus();
    setSaving(true);
    const outcome = await mergeFlow.start();
    setSaving(false);
    if (outcome === "open") setStep("merge");
  };

  const useOther = () => {
    mergeFlow.reset();
    setPhone("");
    setTried(false);
    setStep("phone");
    setTimeout(() => document.getElementById("change-phone-number")?.focus(), 50);
  };

  return (
    <Dialog
      open={props.open}
      onOpenChange={(open) => {
        if (open) return props.onOpenChange(true);
        if (!saving()) close();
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
              <AccountMergeStep flow={mergeFlow} onUseOther={useOther} />
            </Show>
            <Show
              when={step() === "otp"}
              fallback={
                step() === "phone" && 
                <>
                  <div class="mt-4 flex flex-col items-center gap-2 text-center">
                    <Dialog.Title as="h2" class="text-2xl font-semibold text-ink">
                      {current() ? "เปลี่ยนเบอร์โทรศัพท์" : "เพิ่มเบอร์โทรศัพท์"}
                    </Dialog.Title>
                    <Dialog.Description class="text-base text-ink-gray">คะแนน Charmiss Club ผูกกับเบอร์นี้ ยืนยันเบอร์ด้วยรหัส OTP</Dialog.Description>
                  </div>

                  <Show when={formError()}>
                    <p class="w-full rounded-card bg-danger-soft px-4 py-2 text-center text-sm text-danger-strong" role="alert">
                      {formError()}
                    </p>
                  </Show>

                  <form onSubmit={requestOtp} novalidate class="flex w-full flex-col gap-2">
                    <Show when={current()}>
                      <p class="text-sm text-ink-gray">
                        เบอร์ปัจจุบัน <span class="font-medium text-ink">+66 {formatThaiPhone(current())}</span>
                      </p>
                    </Show>
                    <label for="change-phone-number" class="text-base font-medium text-ink">
                      {current() ? "เบอร์โทรศัพท์ใหม่" : "เบอร์โทรศัพท์"}
                    </label>
                    <PhoneField id="change-phone-number" size="lg" value={phone()} onValue={setPhone} error={phoneError()} />
                    <button
                      type="submit"
                      class="flex min-h-[44px] w-full items-center justify-center rounded-pill px-4 py-2.5 text-base font-medium transition-colors duration-150"
                      classList={{ "bg-brand-pink text-white lg:hover:bg-brand-pink/90": phoneValid(), "bg-surface-gray text-ink-gray": !phoneValid() }}
                    >
                      ขอรหัส OTP
                    </button>
                  </form>
                </>
              }
            >
              <button
                type="button"
                onClick={() => setStep("phone")}
                class="absolute left-4 top-4 flex min-h-11 items-center gap-1 rounded-pill px-3 text-sm font-medium text-ink-gray transition-colors duration-150 hover:bg-surface-gray"
              >
                <ChevronIcon direction="left" class="size-5" />
                เปลี่ยนเบอร์
              </button>
              <div class="mt-8 flex flex-col items-center gap-2 text-center">
                <Dialog.Title as="h2" class="text-2xl font-semibold text-ink">
                  กรอกรหัส OTP
                </Dialog.Title>
                <p class="text-base text-ink-gray">
                  เราส่งรหัส 6 หลักไปที่ <span class="font-medium text-ink">{masked()}</span>
                </p>
              </div>

              <OtpCodeInput
                id="change-phone-otp"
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
                      pushToast("ส่งรหัส OTP ใหม่แล้ว");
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
