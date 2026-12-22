import type { CartLine, Product, ProductVariant } from "./types";
import { resolveVariantOption } from "./productVariants";
import { flashDealFor } from "./flashSalePricing";
import { getTier, type TierId } from "./membership";
import { skuRefsCover, type ProductSkuRef } from "./productSkuRef";
import type { CombinableKind } from "./adminMarketing";
import type { FlashPricedProduct } from "./flashSalePricing";
import { canStack, flashTagOf, mergeTags, skuPricingOf, type PromoTag } from "./promoStacking";

/** Matches the free-shipping copy already used in Home's Utility Bar — one real threshold, not a second number invented for the drawer. */
export const FREE_SHIPPING_THRESHOLD = 990;
/** DHL standard delivery fee below `FREE_SHIPPING_THRESHOLD`. */
export const SHIPPING_FEE = 60;

/**
 * The one shipping rule (Checkout, account orders, Admin order seeds):
 * DHL standard is free once the product subtotal — the lines' own total,
 * before coupon/coin discounts — reaches ฿990, otherwise ฿60. The cart
 * itself never shows this promo (it leads with the gift banner instead).
 */
export function computeShippingFee(subtotal: number): number {
  return subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
}

/**
 * "ซื้อครบ ฿X รับฟรีสินค้า Y ทันที" — mock prototype promo (no promotion
 * backend), same status as `AVAILABLE_COUPONS` below. The gift is a real
 * catalog product (feature-9 = the setting spray) so its name/photo stay in
 * sync with the Product Store. It is never a `CartLine`: it's derived from
 * the paid subtotal, so it appears/disappears on its own as qty changes and
 * can't be edited, removed, or counted toward the total. Free shipping
 * (`FREE_SHIPPING_THRESHOLD`) still applies — the UI just leads with this one.
 */
export const GIFT_PROMOTION = { threshold: 590, productId: "feature-9", qty: 1 } as const;

export type GiftPromotionState = {
  product: Product;
  qty: number;
  threshold: number;
  remaining: number;
  unlocked: boolean;
};

export function resolveGiftPromotion(subtotal: number, products: Product[]): GiftPromotionState | undefined {
  const product = products.find((p) => p.id === GIFT_PROMOTION.productId);
  if (!product) return undefined;
  const remaining = Math.max(0, GIFT_PROMOTION.threshold - subtotal);
  return { product, qty: GIFT_PROMOTION.qty, threshold: GIFT_PROMOTION.threshold, remaining, unlocked: remaining === 0 };
}

export type ResolvedCartLine = {
  line: CartLine;
  product: Product;
  variant?: ProductVariant;
  /** Per-unit price shown for this line: the flash price during a live flash sale, else the option's / product's own price (see `productVariants.ts`). */
  unitPrice: number;
  /** Struck-through "ราคาก่อนลด" for this line. */
  compareAtPrice?: number;
  /** What this line costs: `unitPrice` x qty, except units over a flash sale limit, which are charged `normalUnitPrice`. */
  lineTotal: number;
  /** Flash sale only: units at the flash price (the rest of `line.qty` is at `normalUnitPrice`). */
  flashQty?: number;
  normalUnitPrice?: number;
  /** Flash sale only: the most units this cart gets at the flash price (set when a limit applies). */
  flashLimit?: number;
  /**
   * Every promo that already gave this line something (flash sale, ส่วนลดสินค้า,
   * then cart deals and gift / free shipping once the cart is priced): later
   * promos check it before they apply ("การใช้ร่วมกับโปรอื่น", `promoStacking.ts`).
   */
  promoTags?: PromoTag[];
};

/**
 * Joins raw cart lines (product/variant ids + qty — the only state cart.tsx
 * itself owns) against the live Product Store (Architecture Cleanup &
 * Source of Truth — `products` is the caller's `useProductCatalog().products()`,
 * never a static import here). Kept separate from cart.tsx on purpose: cart
 * state shouldn't need to import product data itself, and the Drawer/Cart
 * Page/Checkout all resolve and total their lines the exact same way by
 * calling these same two functions instead of re-deriving totals.
 *
 * Flash sale limits: a live flash sale's "จำกัดต่อลูกค้า" (and its
 * "จำกัดการซื้อทั้งหมด") cap how many units of this cart get the flash price,
 * counted per product (level ระดับสินค้า, across its options) or per option
 * (ระดับตัวเลือกสินค้า), in cart order. Units over the cap stay in the cart
 * and are charged the normal price; the line shows a note.
 */
export function resolveCartLines(lines: CartLine[], products: Product[]): ResolvedCartLine[] {
  const flashUsed = new Map<string, number>();
  return lines.flatMap((line): ResolvedCartLine[] => {
    const product = products.find((p) => p.id === line.productId);
    if (!product) return [];
    const found = line.variantId ? product.variants?.find((v) => v.id === line.variantId) : undefined;
    // Same resolver the Product Option Modal shows from, so the cart line's photo/price match the option the shopper picked.
    const option = found ? resolveVariantOption(product, found) : undefined;
    const variant = found && option ? { ...found, image: option.image } : found;
    const unitPrice = option?.price ?? product.price;
    const compareAtPrice = option ? option.compareAtPrice : product.compareAtPrice;
    const deal = flashDealFor(product, found?.id);
    const sku = skuPricingOf(product, found?.id);
    if (!deal) return [{ line, product, variant, unitPrice, compareAtPrice, lineTotal: unitPrice * line.qty, promoTags: sku?.normalTags ?? [] }];
    const caps = [deal.customerLimit, deal.totalLimit].filter((n): n is number => n !== undefined);
    const cap = caps.length > 0 ? Math.min(...caps) : undefined;
    const used = flashUsed.get(deal.limitKey) ?? 0;
    const flashQty = cap === undefined ? line.qty : Math.max(0, Math.min(line.qty, cap - used));
    flashUsed.set(deal.limitKey, used + flashQty);
    const lineTotal = flashQty * deal.flashPrice + (line.qty - flashQty) * deal.normalPrice;
    // The flash sale (and any product discount stacked on it) on the flash units; the normal-price units carry their own.
    const flashTags = sku?.flashTags ?? [flashTagOf((product as Product & FlashPricedProduct).flashDeal)];
    const promoTags = mergeTags(flashQty > 0 ? flashTags : [], flashQty < line.qty ? sku?.normalTags : []);
    const regular = deal.regularPrice ?? deal.normalPrice;
    // Nothing left at the flash price: the line reads as a normal-price line (struck only when a product discount lowered it).
    if (flashQty === 0) {
      const struck = regular > deal.normalPrice ? regular : undefined;
      return [{ line, product, variant, unitPrice: deal.normalPrice, compareAtPrice: struck, lineTotal, flashQty, normalUnitPrice: deal.normalPrice, flashLimit: cap, promoTags }];
    }
    return [{ line, product, variant, unitPrice: deal.flashPrice, compareAtPrice: regular, lineTotal, flashQty, normalUnitPrice: deal.normalPrice, flashLimit: cap, promoTags }];
  });
}

/** "ราคาแฟลชเซลสูงสุด 2 ชิ้น ชิ้นที่เกินคิดราคาปกติ ฿329": shown on a line with units over its flash sale limit. */
export function flashLimitNote(entry: ResolvedCartLine): string | undefined {
  if (entry.flashQty === undefined || entry.flashLimit === undefined || entry.flashQty >= entry.line.qty) return undefined;
  const normal = `฿${(entry.normalUnitPrice ?? 0).toLocaleString("th-TH")}`;
  return `ราคาแฟลชเซลสูงสุด ${entry.flashLimit.toLocaleString("th-TH")} ชิ้น ชิ้นที่เกินคิดราคาปกติ ${normal}`;
}

export function computeCartTotal(resolved: ResolvedCartLine[]): number {
  return resolved.reduce((sum, { lineTotal }) => sum + lineTotal, 0);
}

/**
 * Checkout-only pricing inputs. Kept in this same file — not a second
 * pricing module — so Checkout's Order Summary computes its total with the
 * exact same `computeCartTotal`-derived subtotal the Drawer and Cart Page
 * use, extended with the three things only Checkout adds (shipping fee,
 * coupon, คะแนน Charmiss Club), instead of three separate screens each re-deriving
 * a total their own way.
 */
/** The default carrier (DHL standard): orders, help pages and FAQ name it; the fee is `computeShippingFee`. */
export const DELIVERY = { carrier: "DHL", label: "จัดส่งโดย DHL", method: "จัดส่งมาตรฐาน", etaLabel: "ได้รับภายใน 2-3 วันทำการ" } as const;

/**
 * Checkout's delivery choice (mock until the other carriers are contracted): DHL first and picked by
 * default. `fee` = that carrier's shipping fee; a free-shipping promo makes every option free.
 */
export const DELIVERY_OPTIONS = [
  { id: "dhl", name: "DHL", fee: SHIPPING_FEE },
  { id: "flash", name: "Flash Express", fee: 50 },
  { id: "kerry", name: "Kerry Express", fee: 55 },
  { id: "ems", name: "EMS", fee: 45 },
] as const;
export type DeliveryOptionId = (typeof DELIVERY_OPTIONS)[number]["id"];

/** Paid on the Checkout page itself (no separate payment step). No installments / cash on delivery. Order = display order; the first is the default pick. */
export const PAYMENT_METHODS = [
  { id: "promptpay", label: "พร้อมเพย์", description: "สแกน QR ชำระผ่านแอปธนาคาร" },
  // Stored on orders as this label — `OrderMeta` maps this label (and the older "โอนเงินผ่านแอปธนาคาร" / "โมบายแบงก์กิ้ง") to the bank-app label.
  { id: "mobilebanking", label: "โมบายล์แบงก์กิ้ง", description: "ชำระผ่านแอปธนาคารบนมือถือ" },
  { id: "card", label: "บัตรเครดิต / เดบิต", description: "ชำระผ่านบัตรเครดิตหรือเดบิต" },
  { id: "truemoney", label: "TrueMoney Wallet", description: "ยืนยันการชำระในแอป TrueMoney" },
] as const;
export type PaymentMethodId = (typeof PAYMENT_METHODS)[number]["id"];

export type CouponDiscountKind = "baht" | "percent";

/** "discount" = โค้ดส่วนลด (off the products); "shipping" = คูปองส่งฟรี (off the shipping fee, its own slot beside the discount coupons). */
export type CouponKind = "discount" | "shipping";

export type Coupon = {
  code: string;
  kind: CouponKind;
  /** "shipping" only: most baht off the shipping fee. Unset = ส่งฟรีทั้งหมด (the whole fee). */
  shippingCap?: number;
  /** "ลด ฿100" / "ลด 10% (สูงสุด ฿200)": the one-line label every coupon surface prints (`couponLabels`). */
  label: string;
  /** "ลด ฿100" / "ลด 10%": the ticket's big line. */
  amountLabel: string;
  /** "สูงสุด ฿200": the small badge beside a capped coupon's amount on the ticket. */
  capLabel?: string;
  discountType: CouponDiscountKind;
  /** Baht off, or the percent for a "percent" coupon (see `couponDiscountAmount`). */
  discount: number;
  /** "percent" only: most baht it takes off. */
  maxDiscount?: number;
  /** 0 = no minimum. */
  minSpend: number;
  /** Uses across every customer; unset = unlimited. */
  usageLimit?: number;
  /** Uses per customer account; unset = unlimited. */
  perCustomerLimit?: number;
  /** Uses so far across every customer (cancelled orders don't count). */
  usedCount: number;
  /** Ticket thumbnail; unset = the % artwork. */
  image?: string;
  /** ISO 8601 — first moment the coupon can be used (Bangkok). Unset = already open. */
  startsAt?: string;
  /** ISO 8601 — last moment the coupon can be used (Bangkok). */
  expiresAt: string;
  /** "หมดอายุ 31 ต.ค." — derived from `expiresAt`. */
  expiresLabel: string;
  /** Admin's "เงื่อนไขเพิ่มเติม" (rich text HTML), shown under the automatic conditions. */
  extraConditions?: string;
  /** Products / SKUs the coupon is limited to (`couponEligibleSubtotal`). Unset = ทั้งร้าน. */
  productScope?: ProductSkuRef[];
  /** Set when this shopper is outside the coupon's กลุ่มลูกค้า: the reason a typed code is refused ("คูปองนี้สำหรับลูกค้าใหม่เท่านั้น"). */
  audienceBlock?: string;
  /** The กลุ่มลูกค้า line in the conditions ("สำหรับลูกค้าใหม่", `couponAudienceBadge`). */
  audienceLabel?: string;
  /** The ticket's short group tag ("ทุกคน" / "ลูกค้าใหม่", `couponAudienceTag`). */
  audienceTag?: string;
  /** For the grey "เฉพาะ ..." pill a shopper outside the group sees (`couponAudienceOnly`). */
  audienceOnly?: string;
  /** "การใช้ร่วมกับโปรอื่น" (unset = stacks with all): lines that got a promo it can't stack with don't count (`couponEligibleSubtotal`). */
  combinableWith?: CombinableKind[];
  /** โค้ดจากภายนอก (`externalCodes.ts`): typed in only, members only, never with another coupon, never collected. */
  external?: boolean;
  /** An ads deal's coupon (`adDealCoupons`): the campaign the shopper collected it from. */
  adDealId?: string;
  /** "ใช้เฉพาะสินค้าดีลนี้": while it can be used, Checkout picks for the shopper and offers only its own deal's coupons (`dealLockedCoupons`). */
  dealOnly?: boolean;
};

/**
 * The coupons an order may use when an "ใช้เฉพาะสินค้าดีลนี้" coupon can be used on it: that deal's own ones
 * (its คูปองส่งฟรี included), nothing else. Undefined = no such coupon here, every coupon is offered as usual.
 */
export function dealLockedCoupons(offered: Coupon[], usable: (c: Coupon) => boolean): Coupon[] | undefined {
  const deals = new Set(offered.filter((c) => c.dealOnly && usable(c)).map((c) => c.adDealId));
  return deals.size > 0 ? offered.filter((c) => c.adDealId !== undefined && deals.has(c.adDealId)) : undefined;
}

const THAI_SHORT_MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

/** The coupon's printed labels: big line ("ลด 10%"), cap line ("ลดสูงสุด ฿200") and one-line label ("ลด 10% (สูงสุด ฿200)"). */
export function couponLabels(c: { discountType?: CouponDiscountKind; discount: number; maxDiscount?: number; kind?: CouponKind; shippingCap?: number }): {
  amount: string;
  cap?: string;
  label: string;
} {
  const baht = (n: number) => `฿${n.toLocaleString("th-TH")}`;
  // คูปองส่งฟรี: "ส่งฟรี", plus "ลดค่าส่งสูงสุด ฿60" when it covers only part of the fee.
  if (c.kind === "shipping")
    return c.shippingCap
      ? { amount: "ส่งฟรี", cap: `สูงสุด ${baht(c.shippingCap)}`, label: `ส่งฟรี (ลดค่าส่งสูงสุด ${baht(c.shippingCap)})` }
      : { amount: "ส่งฟรี", cap: "ทุกขนส่ง", label: "ส่งฟรีทั้งหมด" };
  if (c.discountType !== "percent") return { amount: `ลด ${baht(c.discount ?? 0)}`, label: `ลด ${baht(c.discount ?? 0)}` };
  const amount = `ลด ${c.discount ?? 0}%`;
  if (!c.maxDiscount) return { amount, label: amount };
  return { amount, cap: `สูงสุด ${baht(c.maxDiscount)}`, label: `${amount} (สูงสุด ${baht(c.maxDiscount)})` };
}

/**
 * One storefront coupon from its Admin fields: `endDate`/`endTime` is its last
 * valid minute and `startDate`/`startTime` its first (YYYY-MM-DD / HH:mm, Bangkok).
 */
export function buildCoupon(c: {
  code: string;
  kind?: CouponKind;
  shippingCap?: number;
  discount: number;
  discountType?: CouponDiscountKind;
  maxDiscount?: number;
  minSpend?: number;
  usageLimit?: number;
  perCustomerLimit?: number;
  usedCount?: number;
  image?: string;
  startDate?: string;
  startTime?: string;
  endDate: string;
  endTime?: string;
  extraConditions?: string;
  productScope?: ProductSkuRef[];
}): Coupon {
  const [, month, day] = c.endDate.split("-").map(Number);
  const kind: CouponKind = c.kind === "shipping" ? "shipping" : "discount";
  const discountType = kind === "shipping" ? "baht" : (c.discountType ?? "baht");
  const maxDiscount = discountType === "percent" ? c.maxDiscount || undefined : undefined;
  const shippingCap = kind === "shipping" ? c.shippingCap || undefined : undefined;
  const labels = couponLabels({ discountType, discount: c.discount, maxDiscount, kind, shippingCap });
  return {
    code: c.code,
    kind,
    shippingCap,
    label: labels.label,
    amountLabel: labels.amount,
    capLabel: labels.cap,
    discountType,
    discount: c.discount,
    maxDiscount,
    minSpend: c.minSpend ?? 0,
    usageLimit: c.usageLimit || undefined,
    perCustomerLimit: c.perCustomerLimit || undefined,
    usedCount: c.usedCount ?? 0,
    image: c.image || undefined,
    startsAt: c.startDate ? `${c.startDate}T${c.startTime || "00:00"}:00+07:00` : undefined,
    expiresAt: `${c.endDate}T${c.endTime || "23:59"}:59+07:00`,
    expiresLabel: `หมดอายุ ${day} ${THAI_SHORT_MONTHS[month - 1]}`,
    extraConditions: c.extraConditions || undefined,
    productScope: kind === "discount" && c.productScope && c.productScope.length > 0 ? c.productScope : undefined,
  };
}

export const isShippingCoupon = (c: Pick<Coupon, "kind">): boolean => c.kind === "shipping";

/**
 * Baht a คูปองส่งฟรี takes off this order's shipping fee: the whole fee (ส่งฟรีทั้งหมด) or up to its cap,
 * once the product total (after promos) reaches its minimum; 0 when shipping is already free.
 */
export function shippingCouponAmount(c: Pick<Coupon, "minSpend" | "shippingCap">, productTotal: number, shippingFee: number): number {
  if (shippingFee <= 0 || productTotal <= 0 || productTotal < c.minSpend) return 0;
  return Math.min(shippingFee, c.shippingCap ?? shippingFee);
}

/** Why a คูปองส่งฟรี does nothing on this order: shipping is already free (a free-shipping promo, or the carrier). */
export function couponShippingBlock(c: Pick<Coupon, "kind">, shippingFee: number | undefined): string | undefined {
  return isShippingCoupon(c) && shippingFee !== undefined && shippingFee <= 0 ? "ค่าจัดส่งฟรีอยู่แล้ว" : undefined;
}

/**
 * Baht this coupon takes off a product subtotal: 0 below its minimum; a %
 * coupon is rounded down to whole baht and capped by `maxDiscount`; never
 * more than the subtotal itself (shipping is never discounted).
 */
export function couponDiscountAmount(c: Pick<Coupon, "discountType" | "discount" | "maxDiscount" | "minSpend">, subtotal: number): number {
  if (subtotal <= 0 || subtotal < c.minSpend) return 0;
  let amount = c.discountType === "percent" ? Math.floor((subtotal * c.discount) / 100) : c.discount;
  if (c.discountType === "percent" && c.maxDiscount) amount = Math.min(amount, c.maxDiscount);
  return Math.max(0, Math.min(amount, subtotal));
}

/** A coupon limited to some products / SKUs (`productScope`); otherwise it counts the whole cart. */
export const isCouponScoped = (c: Pick<Coupon, "productScope">): boolean => !!c.productScope && c.productScope.length > 0;

/**
 * The product total a coupon works on: every paid line for a store-wide
 * coupon, else only the lines its `productScope` covers (product, or the
 * picked SKUs). Uses each line's charged `lineTotal` (flash prices included).
 * Free gifts are never `ResolvedCartLine`s, so they never count.
 */
export function couponEligibleSubtotal(c: Pick<Coupon, "productScope" | "combinableWith">, lines: ResolvedCartLine[]): number {
  return couponScopeLines(c, lines)
    .filter((l) => couponStacksOn(c, l))
    .reduce((sum, l) => sum + l.lineTotal, 0);
}

/** Lines inside the coupon's product scope (every line for a store-wide coupon), before any stacking check. */
const couponScopeLines = (c: Pick<Coupon, "productScope">, lines: ResolvedCartLine[]) =>
  isCouponScoped(c) ? lines.filter((l) => skuRefsCover(c.productScope!, l.product.id, l.line.variantId)) : lines;

/** Whether the coupon may add its discount on this line, given the promos already on it (`promoStacking.ts`). */
export const couponStacksOn = (c: Pick<Coupon, "combinableWith">, line: ResolvedCartLine) => canStack({ kind: "coupon", combinableWith: c.combinableWith }, line.promoTags);

/**
 * A coupon that can't be taken any more, shown as a stamp instead of its button: past its dates, every use
 * across customers gone, or this shopper's own uses gone (`usedByShopper` only where Checkout knows it).
 */
export type CouponStamp = "expired" | "soldout" | "used";
export function couponStamp(c: Pick<Coupon, "expiresAt" | "usageLimit" | "usedCount" | "perCustomerLimit">, usedByShopper?: number, now = Date.now()): CouponStamp | undefined {
  if (Date.parse(c.expiresAt) < now) return "expired";
  if (c.usageLimit !== undefined && c.usedCount >= c.usageLimit) return "soldout";
  if (usedByShopper !== undefined && c.perCustomerLimit !== undefined && usedByShopper >= c.perCustomerLimit) return "used";
  return undefined;
}

/** Most coupons one order can use (only coupons that stack with each other: `stacksWithCoupons`). */
export const MAX_COUPONS_PER_ORDER = 2;

/**
 * Whether this coupon may be used together with other coupons: only when Admin ticked "คูปอง" in its
 * "การใช้ร่วมกับโปรอื่น" (unset = not with other coupons, unlike the promo kinds, which default to all).
 */
export const stacksWithCoupons = (c: Pick<Coupon, "combinableWith">): boolean => !!c.combinableWith?.includes("coupon");

type StackFields = Pick<Coupon, "combinableWith"> & { kind?: CouponKind; external?: boolean };

/**
 * Can `c` join the coupons already picked? A โค้ดจากภายนอก goes alone (no coupon of ours, คูปองส่งฟรี included).
 * One คูปองส่งฟรี always goes with the discount coupons (its own slot, one per order). Discount coupons: room left
 * (`MAX_COUPONS_PER_ORDER`), and it and every picked one stack with coupons.
 */
export function canAddCoupon(picked: StackFields[], c: StackFields): boolean {
  if (c.external || picked.some((p) => p.external)) return picked.length === 0;
  if (c.kind === "shipping") return !picked.some((p) => p.kind === "shipping");
  const discounts = picked.filter((p) => p.kind !== "shipping");
  return discounts.length === 0 || (discounts.length < MAX_COUPONS_PER_ORDER && stacksWithCoupons(c) && discounts.every(stacksWithCoupons));
}

/** Picking `c`: added beside the picked ones when it can join them, otherwise it replaces the ones of its own kind. */
export function withCouponPicked<T extends Pick<Coupon, "code"> & StackFields>(picked: T[], c: T): T[] {
  if (picked.some((p) => p.code === c.code)) return picked;
  // A โค้ดจากภายนอก replaces every coupon picked; picking one of ours drops it.
  if (c.external) return [c];
  picked = picked.filter((p) => !p.external);
  if (canAddCoupon(picked, c)) return [...picked, c];
  return [...picked.filter((p) => (p.kind === "shipping") !== (c.kind === "shipping")), c];
}

/** In-scope lines exist, but every one of them got a promo this coupon can't be used with. */
export function couponStackBlocked(c: Pick<Coupon, "productScope" | "combinableWith">, lines: ResolvedCartLine[]): boolean {
  const inScope = couponScopeLines(c, lines);
  return inScope.length > 0 && !inScope.some((l) => couponStacksOn(c, l));
}

/**
 * Why this cart can't use the coupon yet, or undefined when it can: a scoped
 * coupon with no item in the cart from its list, or the eligible total (all
 * products for a store-wide coupon) under the minimum spend.
 */
export function couponCartBlock(c: Pick<Coupon, "productScope" | "minSpend" | "combinableWith"> & { kind?: CouponKind }, lines: ResolvedCartLine[]): string | undefined {
  // คูปองส่งฟรี: only the order's product total against its minimum.
  if (c.kind === "shipping") {
    const total = lines.reduce((sum, l) => sum + l.lineTotal, 0);
    if (total >= c.minSpend) return undefined;
    return `ซื้อเพิ่มอีก ฿${(c.minSpend - total).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} เพื่อใช้คูปองส่งฟรีนี้`;
  }
  const scoped = isCouponScoped(c);
  if (couponStackBlocked(c, lines)) return "คูปองนี้ใช้ร่วมกับโปรโมชั่นของสินค้าในตะกร้าไม่ได้";
  const eligible = couponEligibleSubtotal(c, lines);
  if (scoped && eligible <= 0) return "ใช้ได้กับสินค้าที่ร่วมรายการเท่านั้น";
  if (eligible < c.minSpend) {
    const short = `฿${(c.minSpend - eligible).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    return scoped ? `ซื้อสินค้าที่ร่วมรายการเพิ่มอีก ${short} เพื่อใช้คูปองนี้` : `ซื้อเพิ่มอีก ${short} เพื่อใช้คูปองนี้`;
  }
  return undefined;
}

/**
 * Why this coupon can't be used any more, or undefined when it still can:
 * its total limit is used up, or this shopper (`usedByShopper` of their own
 * non-cancelled orders) has used their share.
 */
export function couponUsageBlock(c: Pick<Coupon, "usageLimit" | "perCustomerLimit" | "usedCount">, usedByShopper = 0): string | undefined {
  if (c.usageLimit !== undefined && c.usedCount >= c.usageLimit) return "คูปองนี้ถูกใช้ครบจำนวนแล้ว";
  if (c.perCustomerLimit !== undefined && usedByShopper >= c.perCustomerLimit)
    return c.perCustomerLimit === 1 ? "คุณใช้คูปองนี้ไปแล้ว ใช้ได้ 1 ครั้งต่อบัญชี" : `คุณใช้คูปองนี้ครบ ${c.perCustomerLimit.toLocaleString("th-TH")} ครั้งแล้ว`;
  return undefined;
}

/**
 * The three launch coupons. Admin's coupon store is seeded from these (and the
 * storefront reads that store, see `storefrontPromotions.tsx`); mock order
 * history (accountData.ts, adminOrders.ts) prices its past coupon orders with them.
 */
export const AVAILABLE_COUPONS: Coupon[] = [
  buildCoupon({ code: "SAVE100", discount: 100, minSpend: 2000, endDate: "2026-10-31" }),
  buildCoupon({ code: "SAVE50", discount: 50, minSpend: 500, endDate: "2026-11-15" }),
  buildCoupon({ code: "SAVE20", discount: 20, minSpend: 200, endDate: "2026-11-30" }),
];

/** A coupon outside its window is never offered (Home tickets, Checkout picker) nor accepted (typed code, totals). */
export function isCouponActive(c: Pick<Coupon, "expiresAt" | "startsAt">, now = Date.now()): boolean {
  return Date.parse(c.expiresAt) >= now && (!c.startsAt || Date.parse(c.startsAt) <= now);
}

/** Past its last valid minute (a collected coupon can outlive its dates: "เก็บแล้ว" shows it as หมดอายุแล้ว). */
export function isCouponExpired(c: Pick<Coupon, "expiresAt">, now = Date.now()): boolean {
  return Date.parse(c.expiresAt) < now;
}

export function isCouponNotStarted(c: Pick<Coupon, "startsAt">, now = Date.now()): boolean {
  return !!c.startsAt && Date.parse(c.startsAt) > now;
}

/**
 * Mock balance — no loyalty-points backend exists; documented the same way
 * as the coupon catalog above. It's the mock persona's (Nutcha S., CRM-000071)
 * coins carried over from the Charmiss Club CRM, plus what her delivered
 * orders earned, minus what she redeemed — `accountData.ts`'s orders are set
 * so those two cancel out, so her history and this number agree.
 */
export const MOCK_COIN_BALANCE = 3500;
export const MAX_COIN_REDEMPTION = 800;
export const COIN_TO_BAHT_RATE = 0.1; // 800 coins -> ฿80, matching the Figma example 1:1
/** Coins are redeemed in steps of 10 (= ฿1), so a redemption is always a whole-baht discount. */
export const COIN_REDEMPTION_STEP = 10;

/**
 * Most coins this order can take: the lowest of the balance, `MAX_COIN_REDEMPTION`,
 * and what the products still cost after the coupon (coins never pay the shipping
 * fee, so the total stays ≥ the fee and never below ฿0) — rounded down to a step.
 */
export function maxRedeemableCoins(opts: { balance: number; subtotal: number; couponDiscount: number }): number {
  const byAmount = Math.max(0, opts.subtotal - opts.couponDiscount) / COIN_TO_BAHT_RATE;
  const max = Math.min(opts.balance, MAX_COIN_REDEMPTION, byAmount);
  return Math.max(0, Math.floor(max / COIN_REDEMPTION_STEP) * COIN_REDEMPTION_STEP);
}

/**
 * Earn side of the same mock คะแนน Charmiss Club program (no backend exists here
 * either — same status as `COIN_TO_BAHT_RATE` above, just the other
 * direction): ทุก ฿10 ที่ชำระจริง (ไม่รวมค่าจัดส่ง) ได้รับ 1 คะแนน, the same
 * 10:1 ratio the redemption side already uses, rounded down so a partial
 * ฿10 never earns a fractional coin. The member's tier multiplies it
 * (`membership.ts` `coinMultiplier`: Glow ×1, Radiance ×1.5, Icon ×2) before
 * rounding down.
 */
export const COIN_EARN_RATE = 0.1;

export function computeCoinsEarned(amountPaid: number, tier: TierId = "glow"): number {
  const raw = Math.max(0, amountPaid) * COIN_EARN_RATE * getTier(tier).coinMultiplier;
  // Rounded to 6 places first so float noise (e.g. 69.99999…) can't drop a whole coin.
  return Math.floor(Math.round(raw * 1e6) / 1e6);
}

export type CheckoutTotals = {
  /** The lines' own total (sale / flash prices included): "ยอดรวมสินค้า". */
  subtotal: number;
  /** Cart-level promos (ส่วนลดสินค้า with a minimum or cap, ยิ่งซื้อยิ่งคุ้ม, บันเดิลดีล, ซื้อ X แถม Y), each shown as its own row. */
  promoDiscount: number;
  couponDiscount: number;
  coinDiscount: number;
  /** The carrier's fee (0 when a free-shipping promo applies). */
  shippingFee: number;
  /** Taken off `shippingFee` by the คูปองส่งฟรี in use: "คูปองส่งฟรี -฿60". */
  shippingDiscount: number;
  total: number;
};

/**
 * Layer 4 and the bill. `subtotal` = the lines' own total, `promoDiscount` =
 * the cart-level promo rows (`priceCart`), `lines` = the priced lines
 * (`CartPricing.pricedLines`: each line's total after every promo, with its
 * tags) the coupon works on: a scoped coupon only discounts the ones it
 * covers, and no coupon counts a line that got a promo it can't stack with.
 */
export function computeCheckoutTotals(opts: {
  subtotal: number;
  promoDiscount?: number;
  lines?: ResolvedCartLine[];
  coupon?: Coupon;
  /** Several coupons (they stack: each one's discount from its own base, the sum never past the product total). Wins over `coupon`. */
  coupons?: Coupon[];
  coinsRedeemed?: number;
  shippingFee: number;
}): CheckoutTotals {
  const all = opts.coupons ?? (opts.coupon ? [opts.coupon] : []);
  const list = all.filter((c) => !isShippingCoupon(c));
  const shipping = all.find((c) => isShippingCoupon(c) && isCouponActive(c));
  const promoDiscount = Math.min(Math.max(0, opts.promoDiscount ?? 0), opts.subtotal);
  const afterPromos = opts.subtotal - promoDiscount;
  const oneCoupon = (c: Coupon) => {
    const base = opts.lines ? couponEligibleSubtotal(c, opts.lines) : isCouponScoped(c) ? 0 : afterPromos;
    return isCouponActive(c) ? couponDiscountAmount(c, Math.min(base, afterPromos)) : 0;
  };
  const couponDiscount = Math.min(
    list.reduce((sum, c) => sum + oneCoupon(c), 0),
    afterPromos,
  );
  const coinDiscount = Math.round((opts.coinsRedeemed ?? 0) * COIN_TO_BAHT_RATE);
  // The คูปองส่งฟรี's minimum counts the products after promos (before other coupons and coins).
  const shippingDiscount = shipping ? shippingCouponAmount(shipping, afterPromos, opts.shippingFee) : 0;
  const total = Math.max(0, afterPromos - couponDiscount - coinDiscount + opts.shippingFee - shippingDiscount);
  return { subtotal: opts.subtotal, promoDiscount, couponDiscount, coinDiscount, shippingFee: opts.shippingFee, shippingDiscount, total };
}
