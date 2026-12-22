import { createSignal, onMount, Show } from "solid-js";
import { SheetModal } from "~/components/shared/SheetModal";
import { Button } from "~/components/shared/Button";
import { AdDealBanner, type AdDealCartState } from "~/components/shared/CartPromoBanners";
import { formatTHB } from "~/components/shared/PriceDisplay";

/**
 * Asked once per visit when the shopper leaves Checkout with something still in the order: the shared modal frame
 * (`SheetModal`) giving the one true reason to finish now. In order: an ads deal still counting down (the cart's own
 * countdown card), what this order saves, or simply that it's nearly done. Closing it (x, overlay) stays on the page.
 */
export function CheckoutLeaveSheet(props: { open: boolean; onStay: () => void; onLeave: () => void; deal?: AdDealCartState; saved: number }) {
  // Kobalte Dialog SSR/hydration workaround, as in TermsConsent: mount the dialog on the client only.
  const [mounted, setMounted] = createSignal(false);
  onMount(() => setMounted(true));
  const title = () => (props.deal ? "ราคาพิเศษยังไม่หมดเวลา" : props.saved > 0 ? `ออเดอร์นี้คุณประหยัดไป ${formatTHB(props.saved)}` : "อีกขั้นตอนเดียว ก็จะได้ของแล้ว!");
  // Two phrases, the second kept whole when the line breaks.
  const body = (): [string, string] =>
    props.deal
      ? ["ออกตอนนี้เวลายังนับต่อ", "หมดเวลาแล้วราคาจะกลับเป็นปกติ"]
      : props.saved > 0
        ? ["ชำระเงินตอนนี้", "รับส่วนลดนี้ได้เลย"]
        : ["ตรวจสอบรายการสั่งซื้อให้เรียบร้อย", "แล้วชำระเงินได้เลย"];

  return (
    <Show when={mounted()}>
      <SheetModal
        open={props.open}
        onOpenChange={(o) => !o && props.onStay()}
        height="auto"
        title={title()}
        footer={
          <>
            <Button type="button" variant="primary" size="lg" class="w-full" onClick={props.onStay}>
              ชำระเงินต่อ
            </Button>
            <Button type="button" variant="outline" size="lg" class="w-full" onClick={props.onLeave}>
              ออกจากหน้านี้
            </Button>
          </>
        }
      >
        <div class="flex flex-col gap-4 pb-2">
          <Show when={props.deal}>{(deal) => <AdDealBanner deal={deal()} />}</Show>
          <p class="text-base leading-[1.75] text-ink">
            {body()[0]} <span class="whitespace-nowrap">{body()[1]}</span>
          </p>
        </div>
      </SheetModal>
    </Show>
  );
}
