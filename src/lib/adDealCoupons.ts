import { couponStamp, type Coupon } from "./cartSelectors";
import type { AdDealState } from "./productCatalog";
import { adText } from "./adDealTexts";
import { isRichTextEmpty } from "./richText";

/**
 * The ads landing page's coupons: Admin's "ใช้เฉพาะหน้าแอด" coupons that the campaign picked. One
 * definition for the landing's tickets and their detail sheet, and for Checkout, where the ones the
 * shopper collected are offered and applied like any coupon until their own clock runs out.
 * Prototype only: the per-shopper expiry must be enforced by the backend.
 */

/** A live ads-only coupon as the storefront builds it, with its Admin id (what a campaign refers to). */
export type AdsCoupon = { id: string; coupon: Coupon };

/** What a coupon takes from its campaign. */
type CouponCampaign = { couponIds: string[]; productIds: string[]; minutes: number };

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The campaign's coupons in its order, ending with the shopper's clock (`endsAt`). `terms`: the page's own wording of the time limit (plain text). */
export function campaignCoupons(campaign: CouponCampaign, ads: AdsCoupon[], endsAt: number, terms = adText(undefined, "terms", { minutes: campaign.minutes })): Coupon[] {
  const clockTerms = `<p>${escapeHtml(terms)}</p>`;
  return campaign.couponIds.flatMap((id) => {
    const c = ads.find((a) => a.id === id)?.coupon;
    if (!c) return [];
    return [
      {
        ...c,
        capLabel: c.kind !== "shipping" && c.maxDiscount ? `ลดสูงสุด ฿${c.maxDiscount.toLocaleString("th-TH")}` : c.capLabel,
        startsAt: undefined,
        expiresAt: new Date(endsAt).toISOString(),
        expiresLabel: "หมดอายุแล้ว",
        // No products of its own = the campaign's products (the shipping coupon covers the whole order's fee).
        productScope: c.kind === "shipping" ? undefined : (c.productScope ?? campaign.productIds.map((productId) => ({ productId, variantIds: [] }))),
        extraConditions: isRichTextEmpty(c.extraConditions) ? clockTerms : `${c.extraConditions}${clockTerms}`,
      },
    ];
  });
}

/** "สิทธิ์หมดแล้ว" when every use Admin allowed is gone (its dates and this shopper's clock are handled apart). */
export const couponUsedUp = (c: Coupon) => (couponStamp({ ...c, expiresAt: "9999-12-31" }) === "soldout" ? ("soldout" as const) : undefined);

/**
 * The deal's coupons this shopper hasn't collected: Checkout collects them by itself (`collectAdCoupons`), so buying
 * straight from the ads page without tapping "เก็บ" never costs the discount.
 */
export function uncollectedAdCodes(deal: AdDealState, ads: AdsCoupon[]): string[] {
  if (!deal.live) return [];
  return campaignCoupons(deal, ads, deal.endsAt)
    .filter((c) => !deal.codes.includes(c.code) && couponUsedUp(c) === undefined)
    .map((c) => c.code);
}

/**
 * The ads coupons Checkout offers: the ones collected, while the deal is live. While Checkout holds the
 * deal for an open payment they stay valid past the deadline (an `expiresAt` a day on), so the total
 * the shopper is paying never changes under them.
 */
export function adDealCoupons(deals: AdDealState[], ads: AdsCoupon[], now = Date.now()): Coupon[] {
  return deals
    .filter((d) => d.live)
    .flatMap((d) =>
      campaignCoupons(d, ads, d.held ? Math.max(d.endsAt, now) + 24 * 3600_000 : d.endsAt)
        .filter((c) => d.codes.includes(c.code))
        .map((c) => ({ ...c, adDealId: d.id })),
    )
    .filter((c, i, all) => all.findIndex((x) => x.code === c.code) === i);
}
