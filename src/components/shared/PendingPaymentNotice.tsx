import { createMemo, Show } from "solid-js";
import { useAuth } from "~/lib/auth";
import { createMockOrderRepository, createOrderHistory } from "~/lib/orderHistory";
import { MOCK_ORDERS } from "~/lib/accountData";
import { WarningIcon } from "../checkout/WarningIcon";
import { Button } from "./Button";

/**
 * Cart page + mini cart: the member has orders still "รอชำระเงิน" (e.g. they left Beam with Back).
 * Says so right at the top, with one tap to pay: one order goes straight to its pay page, several to
 * the "รอชำระเงิน" tab. Shown whether the cart is empty or not, so nobody pays twice by checking out again.
 * Only for an order the shopper really left unpaid: the account's demo orders (ORD-2026-1037 stays
 * "รอชำระเงิน" for the account page's review) never raise it, so it stays hidden until the real order API
 * returns one.
 */
const DEMO_ORDER_IDS = new Set(MOCK_ORDERS.map((o) => o.id));

export function PendingPaymentNotice(props: { onNavigate?: () => void; class?: string }) {
  const auth = useAuth();
  const history = createOrderHistory(() => createMockOrderRepository());
  const pending = createMemo(() => (auth.isAuthenticated() && history.ready() ? history.orders().filter((o) => o.status === "pending_payment" && !DEMO_ORDER_IDS.has(o.id)) : []));
  const href = () => (pending().length === 1 ? `/account/orders/${pending()[0].id}/pay` : "/account?tab=pending_payment");
  return (
    <Show when={pending().length > 0}>
      <div role="status" class={`flex flex-col gap-3 rounded-card bg-warning-soft p-4 sm:flex-row sm:items-center ${props.class ?? ""}`}>
        <div class="flex min-w-0 flex-1 items-start gap-2">
          <WarningIcon class="mt-0.5 size-5 shrink-0 text-ink" />
          <div class="flex flex-col">
            <p class="font-semibold leading-[1.75] text-ink">คุณมีคำสั่งซื้อรอชำระเงิน {pending().length} รายการ</p>
            <p class="text-sm leading-[1.75] text-ink-gray">ชำระต่อได้เลย ไม่ต้องสั่งซื้อใหม่</p>
          </div>
        </div>
        <Button href={href()} variant="primary" size="sm" class="min-h-11 shrink-0 self-stretch sm:self-auto" onClick={() => props.onNavigate?.()}>
          {pending().length === 1 ? "ชำระเงิน" : "ดูคำสั่งซื้อ"}
        </Button>
      </div>
    </Show>
  );
}
