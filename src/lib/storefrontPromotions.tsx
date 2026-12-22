import { createContext, createMemo, createSignal, onCleanup, onMount, useContext, type Accessor, type JSX } from "solid-js";
import { isServer } from "solid-js/web";
import {
  buildMockCoupons,
  buildMockPromotions,
  couponUsageCount,
  isMarketingLive,
  isStorefrontPromotion,
  type Coupon as AdminCoupon,
  type Promotion,
} from "./adminMarketing";
import { buildCoupon, type Coupon, type ResolvedCartLine } from "./cartSelectors";
import { useProductCatalog } from "./productCatalog";
import { useCart } from "./cart";
import { MOCK_ORDERS as ADMIN_MOCK_ORDERS } from "./adminOrders";
import { priceCart } from "./promotionEngine";
import { couponAudienceBadge, couponAudienceBlock, couponAudienceOnly, couponAudienceTag, matchesAudience, type Shopper } from "./marketingAudience";

import { adDealCoupons, type AdsCoupon } from "./adDealCoupons";
import { MARKETING_CHANGED_EVENT } from "./marketingEvents";
import { COUPONS_STORAGE_KEY, PROMOTIONS_STORAGE_KEY, readStoredCoupons, readStoredPromotions } from "./storefrontMarketingStore";
export { MARKETING_CHANGED_EVENT, COUPONS_STORAGE_KEY, PROMOTIONS_STORAGE_KEY };

/** Where `adminOrderStore` keeps the order list (`{ version, orders }`). Read-only here. */
const ADMIN_ORDERS_STORAGE_KEY = "charmiss:admin:orders";

type UsageOrder = { orderStatus: string; customerId?: string; totals: { couponCode?: string } };

/** Every customer's orders, for counting coupon uses: Admin's saved copy when there is one, else the seed orders. */
function readOrdersForUsage(): UsageOrder[] {
  if (!isServer) {
    try {
      const parsed = JSON.parse(localStorage.getItem(ADMIN_ORDERS_STORAGE_KEY) ?? "null") as { orders?: UsageOrder[] } | null;
      if (parsed && Array.isArray(parsed.orders)) return parsed.orders;
    } catch {}
  }
  return ADMIN_MOCK_ORDERS;
}

/** A switched-on Admin coupon as the storefront's coupon (its window is checked again where it's offered or used). */
function toStorefrontCoupon(c: AdminCoupon, orders: UsageOrder[], shopper: Shopper): Coupon {
  const coupon = buildCoupon({
    code: c.code,
    kind: c.kind,
    shippingCap: c.shippingCap,
    discountType: c.discountType,
    discount: c.discount,
    maxDiscount: c.maxDiscount,
    minSpend: c.minSpend,
    usageLimit: c.usageLimit,
    perCustomerLimit: c.perCustomerLimit,
    usedCount: couponUsageCount(c.code, orders),
    image: c.image,
    startDate: c.startDate,
    startTime: c.startTime,
    endDate: c.endDate,
    endTime: c.endTime,
    extraConditions: c.extraConditions,
    productScope: c.productScope,
  });
  return { ...coupon, audienceBlock: couponAudienceBlock(c.audience, shopper), audienceLabel: couponAudienceBadge(c.audience), audienceTag: couponAudienceTag(c.audience), audienceOnly: couponAudienceOnly(c.audience), combinableWith: c.combinableWith, dealOnly: c.dealOnly };
}

type StorefrontPromotionsValue = {
  /** Promotions running right now (switched on and inside their date-time window). */
  promotions: Accessor<Promotion[]>;
  /** Live coupons shown as tickets on Home (every กลุ่มลูกค้า; `audienceBlock` marks the ones this shopper can't use). */
  homeCoupons: Accessor<Coupon[]>;
  /** Live coupons listed in Checkout's picker (every กลุ่มลูกค้า, as above). */
  checkoutCoupons: Accessor<Coupon[]>;
  /** Every switched-on coupon, for typed codes (the picker tells "not started" / "expired" apart from "not found"). */
  codeCoupons: Accessor<Coupon[]>;
  /** Live "ใช้เฉพาะหน้าแอด" coupons, for the ads landing page (`campaignCoupons` picks its campaign's). */
  adsCoupons: Accessor<AdsCoupon[]>;
  /** Who is shopping (guest / new / returning, member tier): decides which promotions and coupons apply (`matchesAudience`). */
  shopper: Accessor<Shopper>;
};

const StorefrontPromotionsContext = createContext<StorefrontPromotionsValue>();

/**
 * The promotions and coupons Admin manages, as the storefront sees them. SSR
 * and the first client paint use the seeds (no hydration mismatch); the
 * stored Admin copy is read on mount and again whenever Admin saves, so a
 * change in Admin shows up without a reload. Start/end date-times are real:
 * `now` ticks every minute so a promo or coupon starts and ends on time.
 */
export function StorefrontPromotionsProvider(props: { children: JSX.Element }) {
  const [allPromotions, setAllPromotions] = createSignal<Promotion[]>(buildMockPromotions());
  const [allCoupons, setAllCoupons] = createSignal<AdminCoupon[]>(buildMockCoupons());
  const [now, setNow] = createSignal(Date.now());
  const [usageOrders, setUsageOrders] = createSignal<UsageOrder[]>(ADMIN_MOCK_ORDERS);

  // กลุ่มลูกค้า: the same shopper the catalog prices flash sales for.
  const { shopper, adDeals } = useProductCatalog();

  onMount(() => {
    const refresh = () => {
      setAllPromotions(readStoredPromotions());
      setAllCoupons(readStoredCoupons());
      setUsageOrders(readOrdersForUsage());
      setNow(Date.now());
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key.startsWith(PROMOTIONS_STORAGE_KEY) || e.key.startsWith(COUPONS_STORAGE_KEY) || e.key === ADMIN_ORDERS_STORAGE_KEY) refresh();
    };
    refresh();
    const tick = setInterval(() => setNow(Date.now()), 60_000);
    window.addEventListener("storage", onStorage);
    window.addEventListener(MARKETING_CHANGED_EVENT, refresh);
    onCleanup(() => {
      clearInterval(tick);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(MARKETING_CHANGED_EVENT, refresh);
    });
  });

  // Every promotion type runs on the storefront (`priceCart`).
  // Promotions outside the shopper's กลุ่มลูกค้า don't apply and aren't shown (no badge, no cart banner).
  const promotions = createMemo(() => allPromotions().filter((p) => isStorefrontPromotion(p) && isMarketingLive(p, now()) && matchesAudience(p.audience, shopper())));
  // Coupons are listed for every group (each with its group badge); one outside this shopper's group carries
  // `audienceBlock`, so Home shows "ไม่ตรงเงื่อนไข" and Checkout lists it under "ทั้งหมด" only.
  const liveCoupons = createMemo(() => allCoupons().filter((c) => isMarketingLive(c, now())));
  const homeCoupons = createMemo(() => liveCoupons().filter((c) => c.showOnHome).map((c) => toStorefrontCoupon(c, usageOrders(), shopper())));
  // Plus the ads deal's coupons this shopper collected on its landing page, while the deal is live (`adDealCoupons`).
  const adsCoupons = createMemo((): AdsCoupon[] => liveCoupons().filter((c) => c.adsOnly).map((c) => ({ id: c.id, coupon: toStorefrontCoupon(c, usageOrders(), shopper()) })));
  const collectedAdCoupons = createMemo(() => adDealCoupons(adDeals(), adsCoupons()));
  const checkoutCoupons = createMemo(() => [
    ...liveCoupons().filter((c) => c.showAtCheckout).map((c) => toStorefrontCoupon(c, usageOrders(), shopper())),
    ...collectedAdCoupons(),
  ]);
  // Typed codes: every switched-on coupon, so one outside the shopper's group is refused with its reason (`audienceBlock`) instead of "not found".
  // An ads-only code works only for a shopper who collected it and whose clock is running; for anyone else it's "not found".
  const codeCoupons = createMemo(() => [
    ...allCoupons().filter((c) => c.status === "active" && !c.adsOnly).map((c) => toStorefrontCoupon(c, usageOrders(), shopper())),
    ...collectedAdCoupons(),
  ]);

  return (
    <StorefrontPromotionsContext.Provider value={{ promotions, homeCoupons, checkoutCoupons, codeCoupons, adsCoupons, shopper }}>{props.children}</StorefrontPromotionsContext.Provider>
  );
}

export function useStorefrontPromotions() {
  const ctx = useContext(StorefrontPromotionsContext);
  if (!ctx) throw new Error("useStorefrontPromotions must be used within StorefrontPromotionsProvider");
  return ctx;
}

/**
 * The cart's promo state for one set of resolved lines: the Drawer, Cart Page
 * and Checkout each call this with their own (identical) lines and get the
 * same `CartPricing` (`priceCart`: product discounts with a minimum, cart
 * deals, gifts, free shipping), so the three totals always agree.
 */
export function useCartPromotions(lines: Accessor<ResolvedCartLine[]>) {
  const { promotions } = useStorefrontPromotions();
  const catalog = useProductCatalog();
  const cart = useCart();
  const pricing = createMemo(() => priceCart({ lines: lines(), promotions: promotions(), products: catalog.products(), giftChoices: cart.giftChoices() }));
  return {
    pricing,
    freeShipping: () => pricing().freeShipping,
    gifts: () => pricing().gifts,
    giftLines: () => pricing().giftLines,
    shippingFee: () => pricing().shippingFee,
    tiered: () => pricing().tiered,
  };
}
