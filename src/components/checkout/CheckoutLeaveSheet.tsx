import { createSignal, onMount, Show } from "solid-js";
import { SheetModal } from "~/components/shared/SheetModal";
import { Button } from "~/components/shared/Button";
import { CartIcon, CouponIcon, TagIcon } from "~/components/shared/icons";
import { formatTHB } from "~/components/shared/PriceDisplay";

/**
 * Asked once per visit when the shopper leaves Checkout with something still in the order: the shared modal frame
 * (`SheetModal`) giving the one true reason to finish now. In order: an ads deal still counting down, what this
 * order saves, or simply that it's nearly done. All three look the same: icon, title, one line, the same two buttons.
 * `onPay` is Checkout's own pay action. No × (the two buttons are the choice); tapping outside or Esc stays on the page.
 */
export function CheckoutLeaveSheet(props: { open: boolean; onStay: () => void; onPay: () => void; onLeave: () => void; dealLive: boolean; saved: number }) {
  // Kobalte Dialog SSR/hydration workaround, as in TermsConsent: mount the dialog on the client only.
  const [mounted, setMounted] = createSignal(false);
  onMount(() => setMounted(true));
  // `title`: what follows "อย่าพึ่งไป!", kept whole when the line breaks. `body`: two phrases, the second kept whole.
  const content = () =>
    props.dealLive
      ? { icon: TagIcon, title: "", body: ["รีบชำระเงินก่อนหมดเวลา", "เพื่อรับดีลนี้"] }
      : props.saved > 0
        ? { icon: CouponIcon, title: `ออเดอร์นี้ประหยัดไป ${formatTHB(props.saved).replace(/\.00$/, "")}`, body: ["ชำระเงิน", "เพื่อรับส่วนลด"] }
        : { icon: CartIcon, title: "อีกนิดเดียวจะได้สินค้าแล้ว", body: ["ชำระเงิน", "แล้วรอรับสินค้าได้เลย"] };

  return (
    <Show when={mounted()}>
      <SheetModal
        open={props.open}
        onOpenChange={(o) => !o && props.onStay()}
        height="auto"
        icon={content().icon}
        hideClose
        title={
          <>
            อย่าพึ่งไป! <span class="whitespace-nowrap">{content().title}</span>
          </>
        }
        footer={
          <>
            <Button type="button" variant="primary" size="lg" class="w-full" onClick={props.onPay}>
              ชำระเงิน
            </Button>
            <Button type="button" variant="outline" size="lg" class="w-full" onClick={props.onLeave}>
              ออกจากหน้านี้
            </Button>
          </>
        }
      >
        <p class="text-center text-base leading-[1.75] text-ink-gray">
          {content().body[0]} <span class="whitespace-nowrap">{content().body[1]}</span>
        </p>
      </SheetModal>
    </Show>
  );
}
