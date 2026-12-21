import { COUPON_RUSH } from "./adDealClock";
import type { Coupon } from "./cartSelectors";
import { EVERYONE_COUPON_BADGE } from "./marketingAudience";
import type { AdDealState } from "./productCatalog";
import type { ProductSkuRef } from "./productSkuRef";

/**
 * The ads landing page's coupons (`/lp/coupon-rush`), one definition for the landing's tickets and
 * their detail sheet, and for Checkout, where the ones the shopper collected are offered and applied
 * like any coupon until the deal's clock runs out.
 * Prototype only: Dev moves them to real coupons with a per-shopper expiry.
 */
type RushCouponTerms = Pick<Coupon, "kind" | "label" | "amountLabel" | "capLabel" | "discountType" | "discount" | "maxDiscount" | "minSpend">;

const RUSH_TERMS: Record<string, RushCouponTerms> = {
  RUSH100: { kind: "discount", label: "ลด ฿100", amountLabel: "ลด ฿100", discountType: "baht", discount: 100, minSpend: 299 },
  RUSH15: { kind: "discount", label: "ลด 15% (สูงสุด ฿150)", amountLabel: "ลด 15%", capLabel: "ลดสูงสุด ฿150", discountType: "percent", discount: 15, maxDiscount: 150, minSpend: 599 },
  RUSHSHIP: { kind: "shipping", label: "ส่งฟรีทั้งหมด", amountLabel: "ส่งฟรี", capLabel: "ทุกขนส่ง", discountType: "baht", discount: 0, minSpend: 0 },
};

export const RUSH_COUPON_CODES = Object.keys(RUSH_TERMS);

const RUSH_SCOPE: ProductSkuRef[] = COUPON_RUSH.productIds.map((productId) => ({ productId, variantIds: [] }));
const RUSH_EXTRA = `<p>ใช้ได้ภายใน ${COUPON_RUSH.minutes} นาทีนับจากเปิดหน้านี้ครั้งแรก รวมเวลาเก็บคูปองและชำระเงิน หมดเวลาแล้วใช้ไม่ได้</p>`;

/** One rush coupon, ending with the shopper's clock (`expiresAt` = the clock's deadline). */
export function rushCoupon(code: string, endsAt: number): Coupon {
  const terms = RUSH_TERMS[code];
  return {
    ...terms,
    code,
    usedCount: 0,
    expiresAt: new Date(endsAt).toISOString(),
    expiresLabel: "หมดอายุแล้ว",
    audienceLabel: EVERYONE_COUPON_BADGE,
    // The deal's products only (the shipping coupon covers the whole order's fee).
    productScope: terms.kind === "shipping" ? undefined : RUSH_SCOPE,
    // Stacks with the other two and with the deal's special price ("ใช้คู่กับคูปองได้").
    combinableWith: ["flash_sale", "product_discount", "cart_deal", "gift_shipping", "coupon"],
    extraConditions: RUSH_EXTRA,
  };
}

/**
 * The rush coupons Checkout offers: the ones collected, while the deal is live. While Checkout holds the
 * deal for an open payment they stay valid past the deadline (an `expiresAt` a day on), so the total
 * the shopper is paying never changes under them.
 */
export function adDealCoupons(deals: AdDealState[], now = Date.now()): Coupon[] {
  return deals
    .filter((d) => d.live)
    .flatMap((d) => d.codes.filter((code) => code in RUSH_TERMS).map((code) => rushCoupon(code, d.held ? Math.max(d.endsAt, now) + 24 * 3600_000 : d.endsAt)));
}
