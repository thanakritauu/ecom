import { createUniqueId, Show } from "solid-js";
import { FieldError, FieldLabel } from "~/components/shared/TextField";
import { applyThaiPhoneInput, THAI_PHONE_PLACEHOLDER } from "~/lib/validators";

/** "🇹🇭 +66" in front of a Thai phone box: tells the shopper the 0 is already covered. */
export function ThaiPhonePrefix() {
  return (
    <span class="flex shrink-0 items-center gap-1 border-r border-border pl-3 pr-3 text-base text-ink" aria-hidden="true">
      <span>🇹🇭</span>
      <span>+66</span>
    </span>
  );
}

/**
 * The one Thai phone field (Login, Profile, Contact): "+66" box, 9 digits without the 0,
 * formatted "81-234-5678" as the shopper types or pastes (see `applyThaiPhoneInput`).
 * The address form keeps its own country-code picker but uses the same rule for +66.
 * `size="lg"` is the Login popup's taller field.
 */
export function PhoneField(props: {
  id?: string;
  /** Visible label; omit when the caller renders its own. */
  label?: string;
  /** Accessible name when there is no visible `label`. */
  ariaLabel?: string;
  required?: boolean;
  value: string;
  onValue: (value: string) => void;
  onBlur?: () => void;
  error?: string;
  size?: "md" | "lg";
  disabled?: boolean;
}) {
  const id = props.id ?? `phone-${createUniqueId()}`;
  const errorId = `${id}-error`;
  const lg = () => props.size === "lg";
  const border = () => (props.error ? "border-system-red" : lg() ? "border-surface-gray" : "border-border");
  return (
    <div class="flex w-full flex-col gap-1.5">
      <Show when={props.label}>
        <FieldLabel for={id} label={props.label!} required={props.required} />
      </Show>
      <div
        class={`flex w-full border transition-colors duration-150 focus-within:border-brand-pink ${border()} ${
          lg() ? "h-[54px] rounded-[16px] bg-white" : "h-11 rounded-card bg-surface-card"
        } ${props.disabled ? "cursor-not-allowed bg-surface-gray text-ink-gray" : ""}`}
      >
        <ThaiPhonePrefix />
        <input
          id={id}
          type="tel"
          inputMode="tel"
          autocomplete="tel-national"
          placeholder={THAI_PHONE_PLACEHOLDER}
          // No maxlength: the browser would cut a pasted "+66 081-234-5678" before onInput sees it;
          // `applyThaiPhoneInput` strips the extras and keeps 9 digits.
          aria-label={props.label ? undefined : props.ariaLabel}
          aria-required={props.required || undefined}
          aria-invalid={!!props.error}
          aria-describedby={props.error ? errorId : undefined}
          disabled={props.disabled}
          value={props.value}
          onInput={(e) => props.onValue(applyThaiPhoneInput(e.currentTarget))}
          onBlur={() => props.onBlur?.()}
          class={`min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-placeholder disabled:cursor-not-allowed ${
            lg() ? "rounded-r-[16px] px-[18px]" : "rounded-r-card px-3 sm:px-4"
          }`}
        />
      </div>
      <FieldError id={errorId} message={props.error} />
    </div>
  );
}
