import { createSignal, onMount, Show } from "solid-js";
import { SheetModal } from "~/components/shared/SheetModal";
import { Button } from "~/components/shared/Button";
import { formatTHB } from "~/components/shared/PriceDisplay";

/**
 * Checkout's "time's up" popup for an ads deal (แฟลชเซล "นับเวลาเฉพาะคน"): the shared modal frame
 * (`SheetModal`), shown once per clock when the deal ends while its products are in the order.
 * The prices and coupons have already gone back to normal underneath; this says so and shows the
 * new total, and the shopper can carry on at the normal price (the page is never a dead end).
 */
export function AdDealExpiredSheet(props: { open: boolean; onClose: () => void; hadCoupons: boolean; wasLocked: boolean; total: number }) {
  // Kobalte Dialog SSR/hydration workaround, as in TermsConsent: mount the dialog on the client only.
  const [mounted, setMounted] = createSignal(false);
  onMount(() => setMounted(true));

  return (
    <Show when={mounted()}>
      <SheetModal
        open={props.open}
        onOpenChange={(o) => !o && props.onClose()}
        height="auto"
        title="หมดเวลาดีลราคาพิเศษแล้ว"
        footer={
          <Button type="button" variant="primary" size="lg" class="w-full" onClick={props.onClose}>
            ตกลง
          </Button>
        }
      >
        <div class="flex flex-col gap-4 pb-2">
          <p class="text-base leading-[1.75] text-ink">
            {props.hadCoupons ? "ราคาพิเศษและคูปองของดีลนี้หมดอายุแล้ว" : "ราคาพิเศษของดีลนี้หมดอายุแล้ว"}{" "}
            <span class="whitespace-nowrap">ราคาสินค้ากลับเป็นราคาปกติ</span>
            <Show when={props.wasLocked}>
              {" "}
              <span class="whitespace-nowrap">ใช้คูปองอื่นของคุณได้แล้ว</span>
            </Show>
          </p>
          <div class="flex items-center justify-between gap-3 rounded-card bg-surface-gray/60 p-4">
            <span class="text-base text-ink">ยอดชำระใหม่</span>
            <span class="text-lg font-semibold text-ink">{formatTHB(props.total)}</span>
          </div>
        </div>
      </SheetModal>
    </Show>
  );
}
