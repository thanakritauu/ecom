import { Show } from "solid-js";
import { Navigate, useLocation } from "@solidjs/router";
import { usePromotionPages } from "~/lib/promotionPages";
import { COUPON_RUSH_PAGE } from "~/lib/adDealClock";
import { PromotionPageLoading } from "~/components/promotion/PromotionPageView";

/**
 * The ads landing page's first address. The page is now a หน้าแคมเปญ (`COUPON_RUSH_PAGE`), so links already used in ads
 * go to wherever Admin has it, keeping everything after "?" (utm, fbclid).
 */
export default function CouponRushRedirect() {
  const store = usePromotionPages();
  const location = useLocation();
  const slug = () => store.pages().find((p) => p.id === COUPON_RUSH_PAGE.id)?.slug || COUPON_RUSH_PAGE.slug;
  return (
    <Show when={store.ready()} fallback={<PromotionPageLoading />}>
      <Navigate href={`/promotion/${slug()}${location.search}`} />
    </Show>
  );
}
