import { createEffect, createMemo, createSignal, For, on, onCleanup, onMount, Show } from "solid-js";
import { Header } from "~/components/shared/Header";
import { Footer } from "~/components/shared/Footer";
import { Container } from "~/components/shared/Container";
import { Button } from "~/components/shared/Button";
import { ChevronIcon } from "~/components/shared/ChevronIcon";
import lineIcon from "~/assets/icons/social-line.svg";
import { SOCIAL_LINKS } from "~/lib/siteInfo";
import { CountdownFormatContext, CountdownTimer, createCountdown } from "~/components/shared/CountdownTimer";
import { FlashSaleBar } from "~/components/shared/FlashSaleBar";
import { CouponCard, type Coupon as TicketCoupon } from "~/components/shared/CouponCard";
import { ProductRail } from "~/components/shared/ProductRail";
import { CouponArtBehind, CouponArtFront } from "~/components/home/CouponSection";
import { useProductCatalog } from "~/lib/productCatalog";
import { isFlashSale } from "~/lib/products";
import { useAuth } from "~/lib/auth";
import { useCart } from "~/lib/cart";
import { pushToast } from "~/lib/toast";
import { createAdCouponTimer } from "~/lib/adCouponTimer";
import { COUPON_RUSH } from "~/lib/adDealClock";
import type { Coupon as StoreCoupon } from "~/lib/cartSelectors";
import type { ProductSkuRef } from "~/lib/productSkuRef";
import { EVERYONE_COUPON_BADGE } from "~/lib/marketingAudience";
import glowEllipse from "~/assets/icons/coupon-glow-ellipse.svg";
import rays from "~/assets/images/home/flash-sale-rays.png";

/**
 * Ads landing page, hard-coded prototype (one page per campaign later, via the page builder).
 * Built only from the storefront's existing pieces: Home's purple coupon section with its gold
 * tickets and yellow lights (`CouponArtBehind` / `CouponArtFront`), `CouponCard`, the Flash Sale
 * section's pink background with the rays, `CountdownTimer`, `ProductRail` + `ProductCard` with
 * its `FlashSaleBar`, and the PDP's fixed bottom bar shell.
 *
 * One clock per shopper (`createAdCouponTimer`): 3 minutes to collect the coupons and buy, together.
 * Every timer on the page (hero, cards, bottom bar) counts to the same moment, as minutes : seconds :
 * hundredths (`CountdownFormatContext` "msc").
 *
 * The products and their special price are a แฟลชเซล campaign with the "นับเวลาเฉพาะคน" schedule
 * (`COUPON_RUSH`, seeded in `flashSaleMigration.ts`): the catalog prices them from this same clock,
 * so the cards here, the PDP, the cart and checkout all show the same price and the CI bar
 * (`flashSaleTone` "ads"), and only for a shopper who opened this page.
 */
const DURATION_MS = COUPON_RUSH.minutes * 60_000;

const COUPONS: TicketCoupon[] = [
  { id: "RUSH100", amountLabel: "ลด ฿100", minSpendLabel: "ขั้นต่ำ ฿299" },
  { id: "RUSH15", amountLabel: "ลด 15%", capLabel: "ลดสูงสุด ฿150", minSpendLabel: "ขั้นต่ำ ฿599" },
  { id: "RUSHSHIP", kind: "shipping", amountLabel: "ส่งฟรี", capLabel: "ทุกขนส่ง", minSpendLabel: "ไม่มีขั้นต่ำ" },
];
const ALL_CODES = COUPONS.map((c) => c.id);

/** What each ticket's detail sheet (the shared รายละเอียดคูปอง, same as Home) prices: the deal's products only, ending with the clock. */
const RUSH_TERMS: Record<string, Pick<StoreCoupon, "kind" | "label" | "discountType" | "discount" | "maxDiscount" | "minSpend">> = {
  RUSH100: { kind: "discount", label: "ลด ฿100", discountType: "baht", discount: 100, minSpend: 299 },
  RUSH15: { kind: "discount", label: "ลด 15% (สูงสุด ฿150)", discountType: "percent", discount: 15, maxDiscount: 150, minSpend: 599 },
  RUSHSHIP: { kind: "shipping", label: "ส่งฟรีทั้งหมด", discountType: "baht", discount: 0, minSpend: 0 },
};
const RUSH_SCOPE: ProductSkuRef[] = COUPON_RUSH.productIds.map((productId) => ({ productId, variantIds: [] }));
const RUSH_EXTRA = `<p>ใช้ได้ภายใน ${COUPON_RUSH.minutes} นาทีนับจากเปิดหน้านี้ครั้งแรก รวมเวลาเก็บคูปองและชำระเงิน หมดเวลาแล้วใช้ไม่ได้</p>`;

function rushSource(c: TicketCoupon, endsAt: number | undefined): StoreCoupon {
  const expiresAt = new Date(endsAt ?? Date.now() + DURATION_MS).toISOString();
  return {
    ...RUSH_TERMS[c.id],
    code: c.id,
    amountLabel: c.amountLabel,
    capLabel: c.capLabel,
    usedCount: 0,
    expiresAt,
    expiresLabel: "หมดอายุแล้ว",
    audienceLabel: EVERYONE_COUPON_BADGE,
    productScope: c.kind === "shipping" ? undefined : RUSH_SCOPE,
    // Stacks with the other two and with the deal's special price ("ใช้คู่กับคูปองได้").
    combinableWith: ["flash_sale", "product_discount", "cart_deal", "gift_shipping", "coupon"],
    extraConditions: RUSH_EXTRA,
  };
}

/** The coupons page's "เก็บทั้งหมด" text button (`GROUP_COLLECT_TEXT`), with no underline until a mouse hovers it. */
const COLLECT_ALL_TEXT =
  "-my-2 flex min-h-11 shrink-0 items-center self-center px-1 text-base font-medium text-white decoration-white/60 underline-offset-4 lg:hover:underline lg:hover:decoration-white";

/**
 * The landing itself. `/lp/coupon-rush` renders it plain; `/lp/coupon-rush-line` is the same page (same campaign,
 * same clock) with `lineButton`: an "แอดไลน์ @Charmiss" button left of the bottom bar's action.
 */
export function CouponRushLanding(props: { lineButton?: boolean }) {
  // Beside the LINE button a phone has no room for two 16px labels: both drop to 14px below lg (the user's call).
  const pairText = () => (props.lineButton ? "!px-3 !text-sm whitespace-nowrap lg:!px-6 lg:!text-base" : "");
  const auth = useAuth();
  const cart = useCart();
  const catalog = useProductCatalog();
  const timer = createAdCouponTimer({ campaign: COUPON_RUSH.clockKey, durationMs: DURATION_MS });
  const live = createMemo(() => timer.phase() === "collect" || timer.phase() === "collected");
  const left = () => (timer.canCollect() ? ALL_CODES.filter((c) => !timer.isCollected(c)).length : 0);

  // The campaign's products as the catalog prices them: special price + CI bar while this shopper's clock runs, the usual price after (still buyable).
  // Products also in a regular Flash Sale stay out, so a card never shows two deals.
  const products = createMemo(() => catalog.getByIds([...COUPON_RUSH.productIds]).filter((p) => !isFlashSale(p)));

  let grid: HTMLElement | undefined;
  const toProducts = () => grid?.scrollIntoView({ behavior: "smooth", block: "start" });
  // Same rule as the PDP's sticky bar: the bottom bar shows once the hero's buttons leave the screen.
  // Review aid, like the clock's ?reset=1: a reset link also empties the cart so each demo starts clean.
  // Plain links (the ones ads use) never touch a shopper's cart. Remove before launch.
  onMount(() => {
    if (new URLSearchParams(location.search).has("reset")) cart.clearCart();
  });

  let heroActions: HTMLDivElement | undefined;
  const [heroOut, setHeroOut] = createSignal(false);
  onMount(() => {
    if (!heroActions) return;
    const observer = new IntersectionObserver(([entry]) => setHeroOut(!entry.isIntersecting), { rootMargin: "-1px 0px 0px 0px" });
    observer.observe(heroActions);
    onCleanup(() => observer.disconnect());
  });

  const collectNow = (codes: string[]) => {
    const n = timer.collect(codes);
    if (n > 0) pushToast(n > 1 ? `เก็บคูปองแล้ว ${n} ใบ` : "เก็บคูปองสำเร็จ", "success", "รีบเลือกสินค้าและชำระเงินก่อนหมดเวลา");
    else if (!timer.canCollect()) pushToast("หมดเวลาเก็บคูปองแล้ว", "error");
  };

  // A guest signs in first, then the coupons are collected if the 3 minutes are still running.
  const [pending, setPending] = createSignal<{ codes: string[] }>();
  const tapCollect = (codes: string[]) => {
    if (auth.isAuthenticated()) return collectNow(codes);
    setPending({ codes });
    auth.openAuthModal();
  };
  createEffect(
    on(auth.isAuthenticated, (signedIn) => {
      const p = pending();
      if (!signedIn || !p) return;
      setPending(undefined);
      collectNow(p.codes);
    }),
  );
  createEffect(on(auth.isAuthModalOpen, (open, wasOpen) => wasOpen && !open && !auth.isAuthenticated() && setPending(undefined), { defer: true }));

  const timerLabel = () =>
    ({ collect: "รีบเก็บคูปอง ก่อนหมดเวลา", collected: "ดีลราคาพิเศษเหลือเวลาอีก", missed: "หมดเวลาเก็บคูปองแล้ว", over: "คูปองหมดอายุแล้ว" })[timer.phase() ?? "collect"];

  /**
   * Home's ticket rules: "เก็บ" (a guest signs in first), "ใช้คูปอง" once collected, the หมดอายุ stamp once it can't be used.
   * The expiry line (red, like "หมดอายุวันนี้") is this ticket's own clock on the page's shared clock, mm:ss only
   * (hundredths don't fit beside the minimum on a phone): "หมดเวลาใน 02:57", the same wording before and after collecting.
   */
  const Ticket = (p: { coupon: TicketCoupon }) => {
    const collected = () => timer.isCollected(p.coupon.id);
    const expired = () => (collected() ? timer.phase() === "over" : !timer.canCollect() && timer.phase() !== undefined);
    const clock = createCountdown(timer.endsAt, true);
    const clockText = createMemo(() => {
      const t = clock();
      return [t.d * 1440 + t.h * 60 + t.m, t.s].map((n) => String(n).padStart(2, "0")).join(":");
    });
    const note = createMemo(() => {
      if (!timer.phase()) return undefined;
      if (expired()) return { text: collected() ? "หมดอายุแล้ว" : "หมดเวลาเก็บ" };
      return { text: `หมดเวลาใน ${clockText()}`, urgent: true };
    });
    return (
      <CouponCard
        coupon={{ ...p.coupon, expiryNote: note(), source: rushSource(p.coupon, timer.endsAt()) }}
        wide
        collected={collected()}
        onCollect={async () => collectNow([p.coupon.id])}
        onUse={toProducts}
        stamp={expired() ? "expired" : undefined}
        action={!collected() && !auth.isAuthenticated() ? { label: "เก็บ", variant: "primary", onClick: () => tapCollect([p.coupon.id]) } : undefined}
      />
    );
  };

  return (
    <CountdownFormatContext.Provider value="msc">
    <div class="contents">
      <Header />
      <main class="flex flex-col overflow-x-hidden pb-6">
        {/* Home's purple coupon section with its artwork: campaign title, the clock, the tickets, the big white button. */}
        <section
          aria-labelledby="ad-coupon-heading"
          class="relative overflow-hidden bg-[#7650ff] pb-11 pt-10 [background-image:linear-gradient(rgba(255,255,255,0.1),rgba(255,255,255,0.1))] sm:pb-14 sm:pt-[52px] lg:pb-[72px] lg:pt-[65px]"
        >
          <img
            src={glowEllipse}
            alt=""
            aria-hidden="true"
            class="pointer-events-none absolute left-1/2 top-[-292px] h-[455px] w-[900px] max-w-none -translate-x-1/2 rotate-180 sm:top-[-241px] lg:top-[-928px] lg:h-[1206px] lg:w-[2388px]"
          />
          <Container width="wide" class="flex flex-col items-center gap-4">
            <div class="relative mb-5 flex flex-col items-center text-center sm:mb-9 lg:mb-14">
              <h1 id="ad-coupon-heading" class="text-4xl font-bold leading-[normal] text-white sm:text-[48px] lg:text-[62px]">
                3 นาที ดีลเดือด
              </h1>
              <p class="-mt-2 text-[31px] font-bold leading-[normal] text-white sm:-mt-[11px] sm:text-[41px] lg:-mt-[14px] lg:text-[53px]">เก็บไว ลดหนัก!</p>
            </div>

            <CouponArtBehind />

            <div ref={heroActions} class="relative flex w-full flex-col gap-4 lg:max-w-[1140px]">
              <Show
                when={live()}
                fallback={
                  <Show when={timer.phase()}>
                    <p class="text-center text-base font-medium text-white">{timerLabel()}</p>
                  </Show>
                }
              >
                <div class="flex flex-col items-center gap-2 self-center">
                  <p class="text-lg font-medium leading-[normal] text-white sm:text-xl">{timerLabel()}</p>
                  <CountdownTimer endsAt={timer.endsAt()} size="full-lg" />
                </div>
              </Show>

              {/* Home's ticket rail: sideways until lg, then all three across. */}
              <div class="scroll-rail -mb-4 -mt-2 pb-4 pt-2 lg:m-0 lg:grid lg:grid-cols-3 lg:gap-x-4 lg:overflow-visible lg:!p-0">
                <For each={COUPONS}>
                  {(coupon) => (
                    <div class="w-[calc(100%-16px)] min-w-[332px] shrink-0 sm:max-w-[369px] lg:w-auto lg:min-w-0 lg:max-w-none">
                      <Ticket coupon={coupon} />
                    </div>
                  )}
                </For>
              </div>

              <Show
                when={left() > 0}
                fallback={
                  <Show when={timer.phase()}>
                    {/* Same text button as "เก็บคูปองทั้งหมด" in its place. Once collected, a down chevron (DSL ChevronIcon)
                        nudges gently to say the products are just below; still for reduced motion. */}
                    <button type="button" class={`${COLLECT_ALL_TEXT} gap-1`} onClick={toProducts}>
                      <Show when={timer.phase() === "collected"} fallback="ดูสินค้าทั้งหมด">
                        เลือกสินค้าราคาพิเศษ
                        <span class="flex motion-safe:animate-nudge-down" aria-hidden="true">
                          <ChevronIcon direction="down" class="size-5" />
                        </span>
                      </Show>
                    </button>
                  </Show>
                }
              >
                {/* The coupons page's text button (white, 44px tap area), centred under the tickets; underlined only on hover (desktop). */}
                <button type="button" class={COLLECT_ALL_TEXT} onClick={() => tapCollect(ALL_CODES)}>
                  {`เก็บคูปองทั้งหมด (${left()})`}
                </button>
              </Show>
            </div>

            <CouponArtFront />
          </Container>
        </section>

        {/* The Flash Sale section's pink background and rays, with this campaign's own cards (2 rows of 5, as on Home). */}
        <section
          ref={grid}
          aria-labelledby="ad-products-heading"
          class="relative -mt-6 scroll-mt-20 overflow-hidden rounded-t-3xl bg-gradient-to-b from-[#f42b59] to-[rgba(244,43,89,0)] to-95% pt-6 sm:rounded-t-[32px] sm:pt-8 lg:rounded-t-[40px] lg:pt-10"
        >
          <div aria-hidden="true" class="pointer-events-none absolute left-1/2 top-[-265px] flex h-[725px] w-[1268px] -translate-x-1/2 items-center justify-center">
            <div class="h-[1268px] w-[725px] shrink-0 rotate-90">
              <img src={rays} alt="" class="size-full max-w-none" />
            </div>
          </div>
          {/* Heading: the category pages' `ListingHeading` (spacing, sizes, weights), in white on the pink. */}
          <Container width="wide" class="relative flex flex-col gap-3 sm:gap-4">
            <div class="flex flex-col items-center gap-1 text-center">
              <h2 id="ad-products-heading" class="text-2xl font-bold leading-[normal] text-white sm:text-[28px] lg:text-[32px]">
                {live() ? "กดให้ไว ลด 2 ต่อ" : "สินค้าแนะนำ"}
              </h2>
              <p class="whitespace-pre-line text-white">{/* "รีบช้อปก่อนหมดเวลา" stays whole: a narrow phone breaks at the space, not inside the phrase. */}
                <Show when={live()} fallback="ราคาพิเศษหมดเวลาแล้ว">
                  สินค้าราคาพิเศษ ใช้คู่กับคูปองได้ <span class="whitespace-nowrap">รีบช้อปก่อนหมดเวลา</span>
                </Show></p>
            </div>
            <ProductRail products={products()} rows={2} flashSale />
          </Container>
        </section>
      </main>
      <Footer />

      {/* Room for the fixed bar, after the Footer so the 24px content gap holds; +64px for BottomNav below lg. */}
      <Show when={live()}>
        <div class="h-[184px] bg-brand-pink lg:h-[120px]" aria-hidden="true" />
      </Show>

      {/* The PDP's fixed bottom bar shell: the countdown bar with this shopper's clock, then one action. */}
      <Show when={live() && heroOut()}>
        <div
          class="fixed inset-x-0 bottom-16 z-20 border-t border-surface-gray bg-white shadow-[0_-2px_12px_rgba(90,106,133,0.10)] lg:bottom-0"
          style={{ "padding-bottom": "env(safe-area-inset-bottom)" }}
        >
          <div class="mx-auto flex max-w-container-wide flex-col gap-2 px-4 py-2.5 sm:py-3 lg:flex-row lg:items-center lg:gap-4 lg:px-[150px]">
            <FlashSaleBar
              endsAt={timer.endsAt()}
              tone="ads"
              size="lg"
              label={timer.phase() === "collected" ? "ดีลราคาพิเศษเหลือเวลาอีก" : "เหลือเวลาอีก"}
              class="overflow-hidden rounded-media lg:flex-1"
            />
            <div class="flex gap-2 lg:contents">
              {/* LINE version only: the LINE login button's look (AuthModal), opening LINE @Charmiss in a new tab. */}
              <Show when={props.lineButton}>
                <a
                  href={SOCIAL_LINKS.line.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  class="flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-pill bg-[#06c755] px-3 py-2 text-sm font-medium text-white transition-opacity duration-150 lg:gap-2 lg:px-6 lg:text-base lg:hover:opacity-90"
                >
                  <img src={lineIcon} alt="" class="size-5 shrink-0" />
                  แอดไลน์ @Charmiss
                </a>
              </Show>
              {/* Something in the cart (even before collecting) turns the button into ชำระเงิน; the hero keeps เก็บคูปองทั้งหมด. */}
              <div class="flex min-w-0 flex-1 lg:flex-none">
                <Show
                  when={cart.count() === 0}
                  fallback={
                    <Button href="/checkout" class={`w-full lg:w-auto ${pairText()}`}>
                      ชำระเงิน
                    </Button>
                  }
                >
                  <Show
                    when={timer.phase() === "collected"}
                    fallback={
                      <Button class={`w-full lg:w-auto ${pairText()}`} onClick={() => tapCollect(ALL_CODES)}>
                        {`เก็บคูปองทั้งหมด (${left()})`}
                      </Button>
                    }
                  >
                    <Button class={`w-full lg:w-auto ${pairText()}`} onClick={toProducts}>
                      เลือกสินค้าเลย
                    </Button>
                  </Show>
                </Show>
              </div>
            </div>
          </div>
        </div>
      </Show>
    </div>
    </CountdownFormatContext.Provider>
  );
}

export default function CouponRushPage() {
  return <CouponRushLanding />;
}
