import { PendingPaymentNotice } from "~/components/shared/PendingPaymentNotice";
import { createMemo, For, Show } from "solid-js";
import { Header } from "~/components/shared/Header";
import { Footer } from "~/components/shared/Footer";
import { Container } from "~/components/shared/Container";
import { Button } from "~/components/shared/Button";
import { EmptyState } from "~/components/shared/EmptyState";
import { CartIcon } from "~/components/shared/icons";
import { ProductRail } from "~/components/shared/ProductRail";
import { CartItemRow } from "~/components/shared/CartItemRow";
import { adDealCartStates, CartPromoBanners } from "~/components/shared/CartPromoBanners";
import { GiftItemRow } from "~/components/shared/GiftItemRow";
import { FloatingOrderSummary } from "~/components/shared/FloatingOrderSummary";
import { PromoDiscountRows } from "~/components/shared/PromoDiscountRows";
import { formatTHB } from "~/components/shared/PriceDisplay";
import { useCart } from "~/lib/cart";
import { resolveCartLines } from "~/lib/cartSelectors";
import { useCartPromotions } from "~/lib/storefrontPromotions";
import { useProductCatalog } from "~/lib/productCatalog";

/**
 * Figma node 153:16170. Reuses the exact same shared cart state as the
 * Drawer (cart.tsx / cartSelectors.ts) — no second cart store, no separate
 * total-calculation logic. Editing quantity or removing a line here updates
 * `cart.lines()` directly, so the Drawer and the Header count reflect it the
 * next time either is opened/read, with nothing to keep in sync manually.
 *
 * Figma's own Order Summary card has no coupon field and no shipping line
 * (both come at Checkout). Sale / flash prices show in each line's struck
 * price; cart-level promos (ยิ่งซื้อยิ่งคุ้ม, บันเดิลดีล, ซื้อ X แถม Y, ส่วนลด
 * with a minimum) are one row each under "ยอดรวมสินค้า" (`priceCart`). There's also no breadcrumb on this node (unlike Product
 * Detail's), so this page doesn't have one either.
 */
export default function CartPage() {
  const cart = useCart();
  const catalog = useProductCatalog();
  const resolvedLines = createMemo(() => resolveCartLines(cart.lines(), catalog.products()));
  const promos = useCartPromotions(resolvedLines);
  // `priceCart`: the lines' total minus every cart-level promo row, same number as the mini cart and checkout.
  const total = () => promos.pricing().total;
  const hasUnavailableItem = createMemo(() => resolvedLines().some(({ product }) => product.stockLeft !== undefined && product.stockLeft <= 0));

  const recommended = createMemo(() => {
    const inCart = new Set(resolvedLines().map((l) => l.product.id));
    return catalog.products().filter((p) => !inCart.has(p.id)).slice(0, 5);
  });

  return (
    <>
      <Header />
      <main class="flex flex-col overflow-x-hidden">
        <div class="bg-surface-gray/60 py-6 sm:py-8">
          <Container width="wide" class="flex flex-col gap-4 sm:gap-5 lg:gap-6">
            <h1 class="text-2xl font-bold text-ink lg:text-[31px]">ตะกร้าสินค้า</h1>
            <PendingPaymentNotice />

            <Show when={resolvedLines().length > 0} fallback={<EmptyCartPage />}>
              <CartPromoBanners adDeals={adDealCartStates(catalog.adDeals(), resolvedLines())} freeShipping={promos.freeShipping()} gifts={promos.gifts()} tiered={promos.tiered()} showAmounts />

              <div class="flex flex-col gap-6 lg:flex-row lg:items-start">
                <ul class="flex min-w-0 flex-1 flex-col gap-4 rounded-card bg-white p-4 lg:p-6">
                  <For each={resolvedLines()}>{(entry) => <CartItemRow entry={entry} variant="page" />}</For>
                  <For each={promos.giftLines()}>{(g) => <GiftItemRow gift={g} variant="page" />}</For>
                </ul>

                <div class="flex flex-col gap-0 rounded-card border border-surface-gray bg-white lg:sticky lg:top-6 lg:w-[clamp(390px,44%,560px)] lg:shrink-0">
                  <div class="flex items-center justify-between p-4">
                    <p class="text-lg font-semibold text-ink">สรุปคำสั่งซื้อ</p>
                    <p class="text-sm text-ink-gray">สินค้าทั้งหมด {cart.count()} ชิ้น</p>
                  </div>
                  <div class="h-px bg-surface-gray" />
                  <div class="flex flex-col gap-2 p-4 text-sm">
                    <div class="flex items-center justify-between">
                      <span class="text-ink-gray">ยอดรวมสินค้า</span>
                      <span class="font-bold text-ink">{formatTHB(promos.pricing().subtotal)}</span>
                    </div>
                    <PromoDiscountRows rows={promos.pricing().rows} />
                  </div>
                  <div class="mx-4 h-px bg-surface-gray" />
                  <div class="flex flex-col gap-2 p-4">
                    <div class="flex items-center justify-between">
                      <span class="text-lg font-semibold text-ink">{promos.pricing().rows.length > 0 ? "ยอดรวมหลังหักส่วนลด" : "ยอดรวมสินค้า"}</span>
                      <span class="text-2xl font-bold text-brand-pink">{formatTHB(total())}</span>
                    </div>

                    <Show when={hasUnavailableItem()}>
                      <p class="text-sm text-system-red" role="alert">
                        มีสินค้าหมดในตะกร้า กรุณาลบหรือรอสินค้ากลับมาก่อนชำระเงิน
                      </p>
                    </Show>

                    <Show
                      when={!hasUnavailableItem()}
                      fallback={
                        <Button type="button" variant="primary" size="lg" class="w-full" disabled>
                          ชำระเงิน
                        </Button>
                      }
                    >
                      <Button href="/checkout" variant="primary" size="lg" class="w-full">
                        ชำระเงิน
                      </Button>
                    </Show>
                    <p class="flex items-center justify-center gap-1.5 text-xs text-ink-gray">
                      <InfoIcon /> ราคาสินค้าอาจมีการเปลี่ยนแปลง
                    </p>
                  </div>
                </div>
              </div>
            </Show>
          </Container>
        </div>

        <Show when={recommended().length > 0}>
          <section aria-labelledby="cart-recommended-heading" class="bg-gradient-to-b from-surface-pink to-white pb-6 pt-6 sm:pt-8 lg:pt-10">
            <Container width="wide" class="flex flex-col gap-4 sm:gap-5 lg:gap-6">
              <h2 id="cart-recommended-heading" class="text-xl font-bold text-ink lg:text-2xl">
                แนะนำสำหรับคุณ
              </h2>
              <ProductRail products={recommended()} columns={5} />
            </Container>
          </section>
        </Show>
      </main>

      {/* Quick-access companion to the Cart Summary card above — same
          component Checkout uses, same container/spacing/button treatment.
          `discount`/`shippingFee` are left unset (not fabricated): Cart has
          no coupon feature and shipping is only chosen later at Checkout, so
          the shared component simply omits those segments rather than this
          page inventing a fake "ฟรี"/discount value it doesn't compute. */}
      <Show when={resolvedLines().length > 0}>
        <FloatingOrderSummary
          itemCount={cart.count()}
          discount={promos.pricing().promoDiscount}
          total={total()}
          ctaLabel="ชำระเงิน"
          ctaHref="/checkout"
          ctaDisabled={hasUnavailableItem()}
          stackAboveBottomNav
        />
      </Show>

      <Footer />
      {/* Room for the fixed floating bar — kept below the Footer so the content→Footer gap stays the site-wide 24px.
          +64px (BottomNav's height) below `lg:`, where `stackAboveBottomNav` lifts the bar; footer-pink so it reads as the footer's end. */}
      <Show when={resolvedLines().length > 0}>
        <div class="h-52 bg-brand-pink md:h-40 lg:h-24" aria-hidden="true" />
      </Show>
      {/* `position: fixed` bars don't reserve their own space in document
          flow — the padding reserved on `<main>` above only protects content
          *before* the Footer. Since the Footer is the last thing on the
          page, at max scroll the fixed bar still covers whatever renders
          last unless something reserves room *after* it too. Same
          `bg-brand-pink` as Footer's own root so it reads as part of the
          Footer, not a stray gap. (This same gap exists on Checkout today
          too — pre-existing, out of scope here — fixed only for this page.) */}
      <Show when={resolvedLines().length > 0}>
        <div class="h-36 bg-brand-pink md:h-24" aria-hidden="true" />
      </Show>
    </>
  );
}

function EmptyCartPage() {
  return (
    <div class="rounded-card bg-white py-6">
      <EmptyState
        icon={CartIcon}
        title="ตะกร้าของคุณยังว่างอยู่"
        description="เลือกสินค้าที่ชอบแล้วเพิ่มลงตะกร้าได้เลย"
        action={{ label: "เลือกซื้อสินค้า", href: "/products" }}
      />
    </div>
  );
}

function InfoIcon() {
  return (
    <svg viewBox="0 0 24 24" class="size-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" stroke-linecap="round" />
    </svg>
  );
}
