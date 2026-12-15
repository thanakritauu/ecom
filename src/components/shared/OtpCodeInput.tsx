import { For } from "solid-js";
import { FieldError } from "./TextField";

export const OTP_LENGTH = 6;

/**
 * The 6 OTP boxes (Login popup, and "เปลี่ยนเบอร์" on the profile): one hidden numeric input laid over
 * six boxes, the next box to fill outlined pink. Same look everywhere a code is asked.
 */
export function OtpCodeInput(props: { id: string; value: string; onInput: (digits: string) => void; error?: string }) {
  const active = () => Math.min(props.value.length, OTP_LENGTH - 1);
  return (
    <>
      <label for={props.id} class="relative block w-full">
        <span class="sr-only">รหัส OTP 6 หลัก</span>
        <div class="grid grid-cols-6 gap-2" aria-hidden="true">
          <For each={Array.from({ length: OTP_LENGTH })}>
            {(_, i) => (
              <span
                class="flex aspect-square items-center justify-center rounded-[14px] border text-2xl font-semibold text-ink transition-colors duration-150"
                classList={{
                  "border-brand-pink bg-surface-pink/40": i() === active(),
                  "border-system-red": !!props.error && i() !== active(),
                  "border-surface-gray": !props.error && i() !== active(),
                }}
              >
                {props.value[i()] ?? ""}
              </span>
            )}
          </For>
        </div>
        <input
          id={props.id}
          type="text"
          inputMode="numeric"
          autocomplete="one-time-code"
          maxlength={OTP_LENGTH}
          value={props.value}
          onInput={(e) => props.onInput(e.currentTarget.value.replace(/\D/g, "").slice(0, OTP_LENGTH))}
          aria-invalid={!!props.error}
          aria-describedby={props.error ? `${props.id}-error` : undefined}
          // A tap on any box types at the end (the next empty box), not mid-code. 16px so phones don't zoom in.
          onFocus={(e) => {
            const el = e.currentTarget;
            requestAnimationFrame(() => el.setSelectionRange(el.value.length, el.value.length));
          }}
          onPointerUp={(e) => e.currentTarget.setSelectionRange(e.currentTarget.value.length, e.currentTarget.value.length)}
          class="absolute inset-0 z-10 size-full cursor-text text-base caret-transparent opacity-0"
        />
      </label>
      <div class="-mt-4 w-full empty:hidden">
        <FieldError id={`${props.id}-error`} message={props.error} />
      </div>
    </>
  );
}
