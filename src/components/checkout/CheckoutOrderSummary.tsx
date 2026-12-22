import { createSignal, For, Show, splitProps, type JSX } from "solid-js";
import type { ResolvedCartLine, CheckoutTotals, Coupon } from "~/lib/cartSelectors";
import type { GiftLine, PromoDiscountRow } from "~/lib/promotionEngine";
import { MOCK_COIN_BALANCE, SHIPPING_FEE, flashLimitNote, isCouponExpired, isShippingCoupon } from "~/lib/cartSelectors";
import { useStorefrontPromotions } from "~/lib/storefrontPromotions";
import { useAuth } from "~/lib/auth";
import { useCollectedCoupons } from "~/lib/collectedCoupons";
import { checkExternalCode } from "~/lib/externalCodes";
import { formatTHB } from "../shared/PriceDisplay";
import { ChevronIcon } from "../shared/ChevronIcon";
import { CheckIcon } from "../shared/icons";
import { PromoDiscountRows } from "../shared/PromoDiscountRows";
import coinMark from "~/assets/icons/charmiss-coin.png";
import blurShape from "~/assets/images/coupon/blur-shape.png";
import ticketDeco1 from "~/assets/images/coupon/coupon-ticket-deco-1.svg";
import ticketDeco2 from "~/assets/images/coupon/coupon-ticket-deco-2.svg";
import ticketDeco3 from "~/assets/images/coupon/coupon-ticket-deco-3.svg";
import { clientOnly } from "@solidjs/start";

// Same Kobalte Dialog SSR/hydration issue as ProductCard's QuickAddSheet — mount the modal on the client only.
const CouponPickerSheet = clientOnly(() => import("./CouponPickerSheet").then((m) => ({ default: m.CouponPickerSheet })));
const CoinRedeemSheet = clientOnly(() => import("./CoinRedeemSheet").then((m) => ({ default: m.CoinRedeemSheet })));

/**
 * Figma's coupon UI is a picker over a short list of already-available
 * coupons ("เลือกคูปองส่วนลด" / "ใช้ได้ 3 คูปอง"), not a type-in code field —
 * followed here over the generic "กรอกโค้ดส่วนลด" example in the brief,
 * since Figma is the visual source of truth when the two disagree. Same for
 * "คะแนน Charmiss Club": no loyalty-points backend exists anywhere in this
 * project, so the balance is mock data (documented in cartSelectors.ts)
 * with a real redeem sheet (`CoinRedeemSheet` — pick the amount) wired into
 * the same totals Cart Page and the Drawer already share.
 */
type PerksProps = {
  /** An ads deal's "ใช้เฉพาะสินค้าดีลนี้" coupon is in use: Checkout picked it and no other coupon can be, so there is no picker. */
  couponsLocked?: boolean;
  /** The coupon was picked by Checkout (the best usable one), not by the shopper: the row says so. */
  couponAutoPicked?: boolean;
  /** Paid cart lines: a coupon limited to some products counts only those. */
  lines: ResolvedCartLine[];
  totals: CheckoutTotals;
  /** The coupons in use (up to 2 when they stack). */
  coupons: Coupon[];
  onApplyCoupon: (coupon: Coupon) => void;
  onRemoveCoupon: (code: string) => void;
  /** How many of this shopper's own orders used a code (coupon "จำกัดต่อลูกค้า"); 0 for a guest. */
  couponUsesByShopper?: (code: string) => number;
  coinsRedeemed: number;
  /** Most coins this order can take (`maxRedeemableCoins`). */
  maxCoins: number;
  onApplyCoins: (coins: number) => void;
};

export function CheckoutOrderSummary(props: {
  /** See `PerksProps.couponsLocked`. */
  couponsLocked?: boolean;
  /** See `PerksProps.couponAutoPicked`. */
  couponAutoPicked?: boolean;
  /** The carrier picked in "เลือกการจัดส่ง", named on the ค่าจัดส่ง row (default DHL). */
  carrierName?: string;
  /** That carrier's fee, struck through when shipping is free (default `SHIPPING_FEE`). */
  carrierFee?: number;
  /** The cart lines as shown (their own price). */
  lines: ResolvedCartLine[];
  /** The same lines after every promo (`CartPricing.pricedLines`): what the coupon picker counts. */
  pricedLines: ResolvedCartLine[];
  /** Cart-level promos the order got, one row each (`priceCart`). */
  promoRows: PromoDiscountRow[];
  /** Unlocked free gifts (one per unlocked tier of every active gift promo), shown as ฿0 lines, never added to the totals. */
  gifts: GiftLine[];
  totals: CheckoutTotals;
  /** The coupons in use (up to 2 when they stack). */
  coupons: Coupon[];
  onApplyCoupon: (coupon: Coupon) => void;
  onRemoveCoupon: (code: string) => void;
  /** How many of this shopper's own orders used a code (coupon "จำกัดต่อลูกค้า"); 0 for a guest. */
  couponUsesByShopper?: (code: string) => number;
  coinsRedeemed: number;
  /** Most coins this order can take (`maxRedeemableCoins`). */
  maxCoins: number;
  onApplyCoins: (coins: number) => void;
}) {
  // Collapsed by default — the item list opens from the header.
  const [itemsExpanded, setItemsExpanded] = createSignal(false);
  const discountCodes = () => props.coupons.filter((c) => !isShippingCoupon(c)).map((c) => c.code);
  const saved = () => props.totals.promoDiscount + props.totals.couponDiscount + props.totals.coinDiscount + props.totals.shippingDiscount;

  return (
    // Below `lg` this continues the form column's white card (one block, see checkout.tsx); from `lg` it's the bordered sticky box.
    <div class="flex w-full flex-col rounded-b-card border-t border-surface-gray bg-white lg:sticky lg:rounded-card lg:border lg:top-6 lg:w-[clamp(390px,44%,560px)] lg:shrink-0">
      {/* The left column's wrapper (checkout.tsx) uses `p-4 lg:p-6` directly
          on its own outer edge with no border; this card's outer edge has a
          1px border instead, and this button (not the card root) is what
          carries the padding — so it needs the identical `lg:p-6` step to
          keep both columns' headings top-aligned at `lg` and up. */}
      <button
        type="button"
        onClick={() => setItemsExpanded((v) => !v)}
        aria-expanded={itemsExpanded()}
        class="font-normal flex items-center justify-between px-4 pb-4 pt-4 lg:pt-6 text-left"
      >
        <p class="text-lg font-semibold text-ink">สรุปคำสั่งซื้อ</p>
        <span class="flex items-center gap-1 text-sm font-semibold text-ink">
          สินค้าทั้งหมด {props.lines.reduce((n, l) => n + l.line.qty, 0)} ชิ้น
          <ChevronIcon direction={itemsExpanded() ? "up" : "down"} class="size-5 transition-transform duration-200" />
        </span>
      </button>
      <div class="h-px bg-surface-gray" />

      <Show when={itemsExpanded()}>
        <ul class="flex flex-col gap-4 p-4">
          <For each={props.lines}>
            {(entry) => {
              const { line, product, variant } = entry;
              // "ราคาก่อนลด" of the whole line, struck through when the line costs less (flash sale / sale price).
              const before = (entry.compareAtPrice ?? entry.unitPrice) * line.qty;
              return (
              <li class="flex list-none items-center gap-2">
                <img
                  src={variant?.image ?? product.image}
                  alt={product.name}
                  loading="lazy"
                  class="size-[66px] shrink-0 rounded-media border border-surface-gray object-cover"
                />
                <div class="min-w-0 flex-1">
                  <p class="line-clamp-1 text-sm font-medium leading-[1.75] text-ink">{product.name}</p>
                  <p class="flex flex-wrap gap-x-2 text-xs text-ink-gray">
                    {variant && <span>ตัวเลือกสินค้า {variant.label}</span>}
                    <span>x{line.qty}</span>
                  </p>
                  <Show when={flashLimitNote(entry)}>
                    {(note) => <p class="text-xs leading-[1.75] text-system-red">{note()}</p>}
                  </Show>
                </div>
                <div class="flex shrink-0 flex-col items-end">
                  <p class="text-base font-semibold text-ink">{formatTHB(entry.lineTotal)}</p>
                  <Show when={before > entry.lineTotal}>
                    <p class="text-xs text-ink-gray line-through">{formatTHB(before)}</p>
                  </Show>
                </div>
              </li>
              );
            }}
          </For>
          <For each={props.gifts}>
            {(g) => (
              <li class="flex list-none items-center gap-2">
                <img
                  src={g.variant?.image ?? g.product.image}
                  alt={g.product.name}
                  loading="lazy"
                  class="size-[66px] shrink-0 rounded-media border border-surface-gray object-cover"
                />
                <div class="min-w-0 flex-1">
                  <p class="line-clamp-1 text-sm font-medium leading-[1.75] text-ink">{g.product.name}</p>
                  <p class="flex flex-wrap gap-x-2 text-xs text-ink-gray">
                    <Show when={g.variant}>{(v) => <span>ตัวเลือกสินค้า {v().label}</span>}</Show>
                    <span>ของแถมฟรี x{g.qty}</span>
                  </p>
                </div>
                <p class="shrink-0 text-base font-semibold text-system-red">ฟรี</p>
              </li>
            )}
          </For>
        </ul>
      </Show>

      {/* Desktop only: below `lg` the same box sits in the form column, right after the payment methods (checkout.tsx). */}
      <CheckoutPerks {...props} lines={props.pricedLines} class="hidden rounded-t-card lg:flex" />

      <div class="h-px bg-surface-gray" />
      <div class="flex flex-col gap-2 p-4 text-sm">
        <div class="flex items-center justify-between">
          <span class="text-ink-gray">ยอดรวมสินค้า</span>
          <span class="font-bold text-ink">{formatTHB(props.totals.subtotal)}</span>
        </div>
        <PromoDiscountRows rows={props.promoRows} />
        <div class="flex items-center justify-between">
          <span class="text-ink-gray">
            {props.coupons.some((c) => c.external) ? `โค้ด ${discountCodes().join(", ")}` : discountCodes().length > 0 ? `คูปอง ${discountCodes().join(", ")}` : "คูปอง"}
          </span>
          <span class="font-bold" classList={{ "text-success": props.totals.couponDiscount > 0, "text-ink": props.totals.couponDiscount <= 0 }}>
            {props.totals.couponDiscount > 0 ? `-${formatTHB(props.totals.couponDiscount)}` : formatTHB(0)}
          </span>
        </div>
        <Show when={props.totals.coinDiscount > 0}>
          <div class="flex items-center justify-between">
            <span class="text-ink-gray">คะแนน Charmiss Club ({props.coinsRedeemed.toLocaleString("th-TH")} คะแนน)</span>
            <span class="font-bold text-success">-{formatTHB(props.totals.coinDiscount)}</span>
          </div>
        </Show>
        <div class="flex items-center justify-between">
          <span class="text-ink-gray">ค่าจัดส่ง: จัดส่งโดย {props.carrierName ?? "DHL"}</span>
          {/* Struck ฿60.00 + "ส่งฟรี" once `computeShippingFee` → 0 (the delivery tiles show carrier + ETA only). */}
          <Show when={props.totals.shippingFee === 0} fallback={<span class="font-bold text-ink">{formatTHB(props.totals.shippingFee)}</span>}>
            <span class="flex items-baseline gap-1.5">
              <span class="text-xs text-ink-gray line-through">{formatTHB(props.carrierFee ?? SHIPPING_FEE)}</span>
              <span class="font-bold text-success">ส่งฟรี</span>
            </span>
          </Show>
        </div>
        {/* คูปองส่งฟรี: its own row under ค่าจัดส่ง, taken off the fee above. */}
        <Show when={props.totals.shippingDiscount > 0}>
          <div class="flex items-center justify-between">
            <span class="text-ink-gray">คูปองส่งฟรี {props.coupons.find(isShippingCoupon)?.code ?? ""}</span>
            <span class="font-bold text-success">-{formatTHB(props.totals.shippingDiscount)}</span>
          </div>
        </Show>
        <Show when={saved() > 0}>
          <div class="flex items-center gap-2 rounded-card bg-success-soft px-3 py-2 text-xs font-medium text-success">
            <CheckIcon class="size-4 shrink-0" /> คุณประหยัดไป {formatTHB(saved())} จากออเดอร์นี้
          </div>
        </Show>
      </div>

      <div class="mx-4 h-px bg-surface-gray" />
      <div class="flex flex-col gap-2 p-4">
        <div class="flex items-center justify-between">
          <span class="text-lg font-semibold text-ink">ยอดชำระทั้งหมด</span>
          <span class="text-2xl font-bold text-brand-pink">{formatTHB(props.totals.total)}</span>
        </div>

        {/* No pay button here — it ends the payment form (one-page checkout). */}
      </div>
    </div>
  );
}

/**
 * "ส่วนลดและสิทธิพิเศษ": coupon + คะแนน Charmiss Club rows with their sheets. In
 * the order summary on desktop; in the form column right after the payment
 * methods below `lg`, so phones see the coupons before paying.
 */
export function CheckoutPerks(props: PerksProps & { class?: string }) {
  const [couponPickerOpen, setCouponPickerOpen] = createSignal(false);
  // Coupons come from Admin (Marketing > คูปอง): the listed ones, plus every switched-on code for typing in.
  const storeCoupons = useStorefrontPromotions();
  // "เก็บแล้ว" tab: a signed-in shopper's collected coupons (using one collects it too); a guest has none.
  const auth = useAuth();
  const collectedCoupons = useCollectedCoupons();
  const [coinSheetOpen, setCoinSheetOpen] = createSignal(false);

  // `isolate` + `-z-10` decos: the Home coupon section's yellow light shapes and floating tickets (same assets)
  // paint above this gradient but under every row, text and button; clipped by the box, smaller on phones.
  return (
    <div class={`relative isolate flex-col gap-3 overflow-hidden bg-gradient-to-b from-brand-purple to-[#8462ff] p-4 ${props.class ?? "flex rounded-card"}`}>
      <div aria-hidden="true" class="pointer-events-none absolute inset-0 -z-10">
        <img src={blurShape} alt="" class="absolute -left-16 -top-24 h-52 w-auto max-w-none -rotate-[60deg] opacity-60 blur-[6px] sm:-left-14 sm:h-60" />
        <img src={blurShape} alt="" class="absolute -bottom-28 -right-16 h-52 w-auto max-w-none rotate-[120deg] opacity-50 blur-[6px] sm:h-60" />
        <img src={ticketDeco2} alt="" class="absolute -left-4 top-3 w-14 -rotate-12 sm:w-16" />
        <img src={ticketDeco3} alt="" class="absolute -right-4 top-2 w-14 -scale-y-100 rotate-[-172deg] sm:w-16" />
        <img src={ticketDeco1} alt="" class="absolute -right-5 bottom-10 w-12 rotate-12 opacity-80 blur-[3px] sm:w-14" />
      </div>
      <p class="text-center text-lg font-semibold text-white">ส่วนลดและสิทธิพิเศษ</p>

      {/* Same row pattern + pill button as the คะแนน Charmiss Club row below; the button opens the coupon modal. */}
      <div class="flex items-center justify-between gap-1.5 rounded-card bg-white p-3 sm:gap-2 sm:p-4">
        <div class="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <span class="flex size-7 shrink-0 items-center justify-center rounded-pill bg-surface-pink text-brand-pink sm:size-8" aria-hidden="true">
            <TagIcon />
          </span>
          <div class="min-w-0">
            <p class="text-sm font-semibold text-ink">
              {props.coupons.length > 1
                ? `ใช้คูปองส่วนลด ${props.coupons.filter((c) => !isShippingCoupon(c)).length} ใบ${props.coupons.some(isShippingCoupon) ? " และคูปองส่งฟรี" : ""} ลดรวม ${formatTHB(props.totals.couponDiscount + props.totals.shippingDiscount)} อยู่`
                : props.coupons[0]
                  ? isShippingCoupon(props.coupons[0])
                    ? `ใช้คูปองส่งฟรี ลดค่าส่ง ${formatTHB(props.totals.shippingDiscount)} อยู่`
                    : props.coupons[0].external
                      ? `ใช้โค้ด ${props.coupons[0].code} ${props.coupons[0].label} อยู่`
                      : `ใช้คูปอง ${props.coupons[0].label} อยู่`
                  : "เลือกคูปองหรือกรอกโค้ดส่วนลด"}
            </p>
            <Show
              when={props.couponsLocked}
              fallback={
                <Show when={props.coupons.length > 0 && props.couponAutoPicked}>
                  <p class="text-xs text-ink-gray">เลือกคูปองที่ลดได้มากที่สุดให้แล้ว</p>
                </Show>
              }
            >
              <p class="text-xs text-ink-gray">ดีลนี้ใช้ร่วมกับคูปองอื่นไม่ได้</p>
            </Show>
          </div>
        </div>
        <Show when={!props.couponsLocked}>
          <PerkButton onClick={() => setCouponPickerOpen(true)} aria-haspopup="dialog">
            {props.coupons.length > 0 ? "เปลี่ยนคูปอง" : "เลือกคูปอง"}
          </PerkButton>
        </Show>
      </div>
      <CouponPickerSheet
        open={couponPickerOpen() && !props.couponsLocked}
        onOpenChange={setCouponPickerOpen}
        coupons={storeCoupons.checkoutCoupons()}
        codeCoupons={storeCoupons.codeCoupons()}
        lines={props.lines}
        usedByShopper={props.couponUsesByShopper}
        shippingFee={props.totals.shippingFee}
        applied={props.coupons}
        onApply={props.onApplyCoupon}
        onRemove={props.onRemoveCoupon}
        collectedCodes={auth.isAuthenticated() ? collectedCoupons.collected() : undefined}
        expiredCollected={
          auth.isAuthenticated() ? storeCoupons.codeCoupons().filter((c) => collectedCoupons.isCollected(c.code) && isCouponExpired(c)) : undefined
        }
        onCollect={(code) => auth.isAuthenticated() && collectedCoupons.collect(code)}
        checkExternalCode={(code) => checkExternalCode(code, auth.user()?.id)}
      />

      <div class="flex items-center gap-2">
        <div class="h-px flex-1 bg-white/40" />
        <p class="text-xs text-white">ใช้คะแนนแลกส่วนลด</p>
        <div class="h-px flex-1 bg-white/40" />
      </div>

      {/* Both perk rows: 12px padding / 6px gaps / 28px icons below `sm` so "คะแนน Charmiss Club" + its pill fit a 360px phone.
          The coin row is the coupon row's pink (pink tint, pink pill) with the real coin artwork. */}
      <div class="flex items-center justify-between gap-1.5 rounded-card bg-surface-pink p-3 sm:gap-2 sm:p-4">
        <div class="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <img src={coinMark} alt="" class="size-7 shrink-0 sm:size-8" aria-hidden="true" />
          <p class="min-w-0 text-sm font-semibold text-ink">
              {props.coinsRedeemed > 0
                ? `ใช้ ${props.coinsRedeemed.toLocaleString("th-TH")} คะแนน ลด ${formatTHB(props.totals.coinDiscount)}`
                : `คุณมี ${MOCK_COIN_BALANCE.toLocaleString("th-TH")} คะแนน`}
          </p>
        </div>
        {/* Same 14px as the row's "คะแนน Charmiss Club" / "คูปองส่วนลด" label; opens the amount picker. */}
        <PerkButton onClick={() => setCoinSheetOpen(true)} aria-haspopup="dialog">
          {props.coinsRedeemed > 0 ? "แก้ไขคะแนน" : "ใช้คะแนน"}
        </PerkButton>
      </div>
      <CoinRedeemSheet
        open={coinSheetOpen()}
        onOpenChange={setCoinSheetOpen}
        balance={MOCK_COIN_BALANCE}
        max={props.maxCoins}
        applied={props.coinsRedeemed}
        onApply={props.onApplyCoins}
      />
    </div>
  );
}

/**
 * The pill used by both perk rows (coupon, คะแนน Charmiss Club) — one definition so
 * they always match: brand pink, 14px (`text-sm`, the rows' own label size).
 * `active` = the perk is in use (gray, "cancel").
 */
function PerkButton(
  props: { children: JSX.Element; onClick: () => void; active?: boolean } & Omit<JSX.ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "children">,
) {
  const [local, rest] = splitProps(props, ["children", "onClick", "active"]);
  return (
    <button
      type="button"
      {...rest}
      onClick={local.onClick}
      class="min-h-9 shrink-0 whitespace-nowrap rounded-pill px-3 py-1.5 text-sm font-medium text-white transition-colors duration-150 sm:px-4"
      classList={{
        "bg-brand-pink lg:hover:bg-brand-pink/90": !local.active,
        "bg-ink-gray": !!local.active,
      }}
    >
      {local.children}
    </button>
  );
}

function TagIcon() {
  return (
    <svg viewBox="0 0 24 24" class="size-5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
      <path d="M20.59 13.41 11 3.83A2 2 0 0 0 9.59 3.24L4 3v5.59a2 2 0 0 0 .59 1.41l9.58 9.59a2 2 0 0 0 2.83 0l3.59-3.59a2 2 0 0 0 0-2.59Z" />
      <circle cx="7.5" cy="7.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}
