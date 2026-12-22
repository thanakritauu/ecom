import { Dialog } from "@kobalte/core/dialog";
import { Show, type Component, type JSX } from "solid-js";
import { Dynamic } from "solid-js/web";
import { CloseMark } from "./icons";

/**
 * Design system rule — the ONE modal frame (DSL baseline: the Product Option
 * Modal). Bottom sheet with a grab handle on phones, centered 668px dialog
 * from `sm`; pinned header (title + description, × close) with a full-bleed
 * divider, a body that is the only thing that scrolls (24px side padding),
 * and an optional pinned footer. Any new modal should be this component, not
 * a fresh Kobalte Dialog.
 *
 * - `height="fixed"` (default, option modal): 90dvh, 680px max on desktop —
 *   the frame doesn't jump while its content changes.
 * - `height="auto"`: grows with short content (e.g. a few coupons), same caps.
 * - `icon`: a short message instead of a form: the icon (a component from `icons.tsx`) in a red circle, sized like `EmptyState`'s,
 *   over a centered title, with no divider lines.
 * - `layer`: rendered over the whole sheet (e.g. a media viewer).
 */
export function SheetModal(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: JSX.Element;
  description?: JSX.Element;
  children: JSX.Element;
  footer?: JSX.Element;
  layer?: JSX.Element;
  height?: "fixed" | "auto";
  icon?: Component<{ class?: string }>;
  /** No × in the corner: for a short message whose footer button is the way out. */
  hideClose?: boolean;
  onEscapeKeyDown?: (e: KeyboardEvent) => void;
  /** Opened from inside another SheetModal (e.g. a coupon's details over the coupon picker): sits one layer higher so its overlay dims the sheet underneath. */
  nested?: boolean;
}) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay class="fixed inset-0 bg-ink/40 data-[expanded]:animate-toast-in" classList={{ "z-40": !props.nested, "z-[60]": props.nested }} />
        <div
          class="fixed inset-x-0 bottom-0 flex justify-center sm:inset-0 sm:items-center sm:p-4"
          classList={{ "z-50": !props.nested, "z-[70]": props.nested }}
        >
          <Dialog.Content
            onEscapeKeyDown={props.onEscapeKeyDown}
            class="relative flex w-full max-w-[668px] flex-col overflow-hidden rounded-t-card bg-white py-4 shadow-card sm:rounded-card"
            classList={{
              "h-[90dvh] lg:h-[min(680px,90dvh)]": (props.height ?? "fixed") === "fixed",
              "max-h-[90dvh] lg:max-h-[min(680px,90dvh)]": props.height === "auto",
            }}
          >
            <div class="mx-auto mb-2 h-1 w-10 shrink-0 rounded-pill bg-surface-gray sm:hidden" aria-hidden="true" />

            <div class="relative flex shrink-0 items-start gap-3 px-6" classList={{ "border-b border-border pb-2": !props.icon }}>
              <div class="min-w-0 flex-1" classList={{ "flex flex-col items-center gap-2 pt-2 text-center": !!props.icon }}>
                <Show when={props.icon}>
                  {(icon) => (
                    <span class="mb-1 flex size-16 shrink-0 items-center justify-center rounded-pill bg-danger-soft text-system-red" aria-hidden="true">
                      <Dynamic component={icon()} class="size-8" />
                    </span>
                  )}
                </Show>
                <Dialog.Title class="break-words text-lg font-semibold text-ink">{props.title}</Dialog.Title>
                <Show when={props.description}>
                  <Dialog.Description class="text-[13.65px] leading-[19.792px] text-ink-gray">{props.description}</Dialog.Description>
                </Show>
              </div>
              <Show when={!props.hideClose}>
                <Dialog.CloseButton class="group flex size-11 shrink-0 items-center justify-center" classList={{ "-mr-2 -mt-2": !props.icon, "absolute right-4 -top-2": !!props.icon }}>
                  <CloseMark />
                  <span class="sr-only">ปิด</span>
                </Dialog.CloseButton>
              </Show>
            </div>

            <div class="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain px-6" classList={{ "pb-4 pt-4": !props.icon, "pb-6 pt-1": !!props.icon }}>{props.children}</div>

            <Show when={props.footer}>
              <div class="flex shrink-0 flex-col gap-2 px-6" classList={{ "border-t border-border pt-4": !props.icon }}>{props.footer}</div>
            </Show>
            {props.layer}
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog>
  );
}
