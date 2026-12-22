import { createMemo, For, onCleanup, onMount, Show } from "solid-js";
import { Container } from "../shared/Container";
import { Button } from "../shared/Button";
import { ChevronIcon } from "../shared/ChevronIcon";
import { CountdownFormatContext, CountdownTimer, createCountdown } from "../shared/CountdownTimer";
import { FlashSaleBar } from "../shared/FlashSaleBar";
import { CouponCard, couponTicket } from "../shared/CouponCard";
import { ProductRail } from "../shared/ProductRail";
import { CouponArtBehind, CouponArtFront } from "./CouponSection";
import { useCart } from "~/lib/cart";
import type { Coupon } from "~/lib/cartSelectors";
import { couponUsedUp } from "~/lib/adDealCoupons";
import { AD_PRODUCTS_ANCHOR, useAdDeal, type AdDeal } from "~/lib/adDealPage";
import { adText } from "~/lib/adDealTexts";
import { adDealSettings, type HomepageSection } from "~/lib/pageSections";
import glowEllipse from "~/assets/icons/coupon-glow-ellipse.svg";
import rays from "~/assets/images/home/flash-sale-rays.png";

/**
 * An ads deal page's sections (หน้าแคมเปญ) and its fixed bottom bar. Built only from the storefront's existing pieces:
 * Home's purple coupon section with its gold tickets and yellow lights (`CouponArtBehind` / `CouponArtFront`),
 * `CouponCard`, the Flash Sale section's pink background with the rays, `CountdownTimer`, `ProductRail` + `ProductCard`
 * with its `FlashSaleBar`, and the PDP's fixed bottom bar shell. Data, clock and texts: `adDealPage.tsx`.
 */

/** The coupons page's "เก็บทั้งหมด" text button (`GROUP_COLLECT_TEXT`), with no underline until a mouse hovers it. */
const COLLECT_ALL_TEXT =
  "-my-2 flex min-h-11 shrink-0 items-center self-center px-1 text-base font-medium text-white decoration-white/60 underline-offset-4 lg:hover:underline lg:hover:decoration-white";

/**
 * Home's ticket rules: collect (a guest signs in first), use once collected, the หมดอายุ stamp once it can't be used.
 * The expiry line (red, like "หมดอายุวันนี้") is this ticket's own clock on the page's shared clock, mm:ss only
 * (hundredths don't fit beside the minimum on a phone): "หมดอายุใน 02:57", the same wording before and after collecting.
 */
function AdTicket(props: { coupon: Coupon; deal: AdDeal }) {
  const deal = props.deal;
  const collected = () => deal.isCollected(props.coupon.code);
  const expired = () => deal.state() !== undefined && !deal.live();
  const clock = createCountdown(deal.endsAt, true);
  const clockText = createMemo(() => {
    const t = clock();
    return [t.d * 1440 + t.h * 60 + t.m, t.s].map((n) => String(n).padStart(2, "0")).join(":");
  });
  const note = createMemo(() => {
    if (!deal.state()) return undefined;
    if (expired()) return { text: deal.text(collected() ? "ticketExpired" : "ticketMissed") };
    return { text: `${deal.text("ticketCountdown")} ${clockText()}`, urgent: true };
  });
  const ticket = () => {
    const t = couponTicket(props.coupon);
    // Collected on a phone, the wider "ใช้คูปอง" leaves no room for both: "ไม่มีขั้นต่ำ" goes, the countdown stays whole.
    const minSpendLabel = collected() && props.coupon.minSpend === 0 ? "" : t.minSpendLabel;
    return { ...t, minSpendLabel, audienceTag: undefined, expiryNote: note() };
  };
  return (
    <CouponCard
      coupon={ticket()}
      wide
      collected={collected()}
      stamp={expired() ? "expired" : couponUsedUp(props.coupon)}
      action={
        collected()
          ? { label: deal.text("ticketUse"), variant: "outline", onClick: deal.toProducts }
          : { label: deal.text("ticketCollect"), variant: "primary", onClick: () => deal.collect([props.coupon.code]) }
      }
    />
  );
}

/** คูปองนับเวลา (แอด): Home's purple coupon section with the campaign title, the shopper's clock, the tickets and one text button. */
export function AdCouponsBlock(props: { section: HomepageSection }) {
  const deal = useAdDeal();
  return <Show when={deal}>{(d) => <AdCoupons deal={d()} section={props.section} />}</Show>;
}

function AdCoupons(props: { deal: AdDeal; section: HomepageSection }) {
  const deal = props.deal;
  const coupons = deal.coupons;
  const left = () => deal.collectable().length;
  const headingId = () => `${props.section.id}-heading`;
  const timerLabel = () => {
    if (deal.live() && coupons().length === 0) return deal.text("timerCollected");
    return deal.text(({ collect: "timerCollect", collected: "timerCollected", missed: "timerMissed", over: "timerOver", ended: "timerEnded" } as const)[deal.state() ?? "collect"]);
  };

  // Same rule as the PDP's sticky bar: the bottom bar shows once the hero's buttons leave the screen.
  let heroActions!: HTMLDivElement;
  onMount(() => {
    const observer = new IntersectionObserver(([entry]) => deal.setHeroOut(!entry.isIntersecting), { rootMargin: "-1px 0px 0px 0px" });
    observer.observe(heroActions);
    onCleanup(() => observer.disconnect());
  });

  return (
    <CountdownFormatContext.Provider value="msc">
      <section
        aria-labelledby={headingId()}
        class="relative overflow-hidden bg-[#7650ff] pb-11 pt-10 [background-image:linear-gradient(rgba(255,255,255,0.1),rgba(255,255,255,0.1))] sm:pb-16 sm:pt-[52px] lg:pb-[88px] lg:pt-[65px]"
      >
        <img
          src={glowEllipse}
          alt=""
          aria-hidden="true"
          class="pointer-events-none absolute left-1/2 top-[-292px] h-[455px] w-[900px] max-w-none -translate-x-1/2 rotate-180 sm:top-[-241px] lg:top-[-928px] lg:h-[1206px] lg:w-[2388px]"
        />
        <Container width="wide" class="flex flex-col items-center gap-4">
          <div class="relative mb-5 flex flex-col items-center text-center sm:mb-9 lg:mb-14">
            <h2 id={headingId()} class="text-4xl font-bold leading-[normal] text-white sm:text-[48px] lg:text-[62px]">
              {deal.text("heading")}
            </h2>
            <p class="-mt-2 text-[31px] font-bold leading-[normal] text-white sm:-mt-[11px] sm:text-[41px] lg:-mt-[14px] lg:text-[53px]">{deal.text("subheading")}</p>
          </div>

          <CouponArtBehind />

          <div ref={heroActions} class="relative flex w-full flex-col gap-4 lg:max-w-[1140px]">
            <Show
              when={deal.live()}
              fallback={
                <Show when={deal.state()}>
                  <p class="text-center text-base font-medium text-white">{timerLabel()}</p>
                </Show>
              }
            >
              <div class="flex flex-col items-center gap-2 self-center">
                <p class="text-center text-lg font-medium leading-[normal] text-white sm:text-xl">{timerLabel()}</p>
                <CountdownTimer endsAt={deal.endsAt()} size="full-lg" />
              </div>
            </Show>

            {/* Home's ticket rail: sideways until lg, then all three across. */}
            <Show when={coupons().length > 0}>
              <div
                class="scroll-rail -mb-4 -mt-2 pb-4 pt-2 lg:m-0 lg:gap-x-4 lg:overflow-visible lg:!p-0"
                classList={{ "lg:grid lg:grid-cols-3": coupons().length >= 3, "lg:justify-center": coupons().length < 3, "sm:justify-center": coupons().length === 1 }}
              >
                <For each={coupons()}>
                  {(coupon) => (
                    <div
                      class="shrink-0 sm:max-w-[369px] lg:min-w-0 lg:max-w-none"
                      classList={{
                        "w-[calc(100%-16px)] min-w-[332px]": coupons().length > 1,
                        "w-full": coupons().length === 1,
                        "lg:w-auto": coupons().length >= 3,
                        "lg:w-[calc((100%-32px)/3)]": coupons().length < 3,
                      }}
                    >
                      <AdTicket coupon={coupon} deal={deal} />
                    </div>
                  )}
                </For>
              </div>
            </Show>

            <Show
              when={left() > 0}
              fallback={
                <Show when={deal.state()}>
                  {/* Same text button as "เก็บคูปองทั้งหมด" in its place. Once collected, a down chevron (DSL ChevronIcon)
                      nudges gently to say the products are just below; still for reduced motion. */}
                  <button type="button" class={`${COLLECT_ALL_TEXT} gap-1`} onClick={deal.toProducts}>
                    <Show when={deal.live()} fallback={deal.text("toProducts")}>
                      {deal.text("toDeals")}
                      <span class="flex motion-safe:animate-nudge-down" aria-hidden="true">
                        <ChevronIcon direction="down" class="size-5" />
                      </span>
                    </Show>
                  </button>
                </Show>
              }
            >
              {/* The coupons page's text button (white, 44px tap area), centred under the tickets; underlined only on hover (desktop). */}
              <button type="button" class={COLLECT_ALL_TEXT} onClick={() => deal.collect(deal.collectable())}>
                {deal.text("collectAll", left())}
              </button>
            </Show>
          </div>

          <CouponArtFront />
        </Container>
      </section>
      <Show when={deal.isLast(props.section.id)}>
        <div class="h-6" aria-hidden="true" />
      </Show>
    </CountdownFormatContext.Provider>
  );
}

/** The last phrase of a note stays whole on a narrow phone (it breaks at the space before it, not inside the words). */
function splitLastPhrase(note: string): [string, string] {
  const at = note.lastIndexOf(" ");
  return at > 0 && note.length - at <= 24 ? [note.slice(0, at + 1), note.slice(at + 1)] : [note, ""];
}

/** สินค้าดีลแอด: the Flash Sale section's pink background and rays, with this campaign's own cards (2 rows of 5, as on Home). */
export function AdProductsBlock(props: { section: HomepageSection }) {
  const deal = useAdDeal();
  return <Show when={deal && deal.products().length > 0 ? deal : undefined}>{(d) => <AdProducts deal={d()} section={props.section} />}</Show>;
}

function AdProducts(props: { deal: AdDeal; section: HomepageSection }) {
  const deal = props.deal;
  const text = (key: "productsHeading" | "productsNote" | "productsHeadingOver" | "productsNoteOver") => adText(adDealSettings(props.section).texts, key, { minutes: deal.minutes() });
  const note = createMemo(() => splitLastPhrase(text(deal.live() ? "productsNote" : "productsNoteOver")));
  return (
    <>
      <section
        id={AD_PRODUCTS_ANCHOR}
        aria-labelledby={`${props.section.id}-heading`}
        class="relative scroll-mt-20 overflow-hidden rounded-t-3xl bg-gradient-to-b from-[#f42b59] to-[rgba(244,43,89,0)] to-95% pt-6 sm:rounded-t-[32px] sm:pt-8 lg:rounded-t-[40px] lg:pt-10"
        // The overlap equals the corner radius, so the purple fills behind the corners at every width.
        classList={{ "-mt-6 sm:-mt-8 lg:-mt-10": deal.followsCoupons(props.section.id) }}
      >
        <div aria-hidden="true" class="pointer-events-none absolute left-1/2 top-[-265px] flex h-[725px] w-[1268px] -translate-x-1/2 items-center justify-center">
          <div class="h-[1268px] w-[725px] shrink-0 rotate-90">
            <img src={rays} alt="" class="size-full max-w-none" />
          </div>
        </div>
        {/* Heading: the category pages' `ListingHeading` (spacing, sizes, weights), in white on the pink. */}
        <Container width="wide" class="relative flex flex-col gap-3 sm:gap-4">
          <div class="flex flex-col items-center gap-1 text-center">
            <h2 id={`${props.section.id}-heading`} class="text-2xl font-bold leading-[normal] text-white sm:text-[28px] lg:text-[32px]">
              {text(deal.live() ? "productsHeading" : "productsHeadingOver")}
            </h2>
            <p class="text-white">
              {note()[0]}
              <span class="whitespace-nowrap">{note()[1]}</span>
            </p>
          </div>
          <ProductRail products={deal.products()} rows={2} flashSale />
        </Container>
      </section>
      <div class="h-6" aria-hidden="true" />
    </>
  );
}

/** The page's fixed bottom bar (the PDP's shell) while the clock runs: the countdown bar, then one action. Mounted after the Footer. */
export function AdDealBar() {
  const deal = useAdDeal();
  return <Show when={deal?.hasCouponSection() && deal.live() ? deal : undefined}>{(d) => <Bar deal={d()} />}</Show>;
}

function Bar(props: { deal: AdDeal }) {
  const deal = props.deal;
  const cart = useCart();
  const left = () => deal.collectable().length;
  const done = () => deal.state() === "collected" || left() === 0;
  return (
    <>
      {/* Room for the fixed bar, after the Footer so the 24px content gap holds; +64px for BottomNav below lg. */}
      <div class="h-[184px] bg-brand-pink lg:h-[120px]" aria-hidden="true" />
      <Show when={deal.heroOut()}>
        <div
          class="fixed inset-x-0 bottom-16 z-20 border-t border-surface-gray bg-white shadow-[0_-2px_12px_rgba(90,106,133,0.10)] lg:bottom-0"
          style={{ "padding-bottom": "env(safe-area-inset-bottom)" }}
        >
          <div class="mx-auto flex max-w-container-wide flex-col gap-2 px-4 py-2.5 sm:py-3 lg:flex-row lg:items-center lg:gap-4 lg:px-[150px]">
            <FlashSaleBar endsAt={deal.endsAt()} tone="ads" size="lg" label={deal.text(done() ? "barCollected" : "barCollect")} class="overflow-hidden rounded-media lg:flex-1" />
            {/* Something in the cart (even before collecting) turns the button into ชำระเงิน; the hero keeps เก็บคูปองทั้งหมด. */}
            <Show
              when={cart.count() === 0}
              fallback={
                <Button href="/checkout" class="w-full lg:w-auto">
                  {deal.text("barCheckout")}
                </Button>
              }
            >
              <Show
                when={done()}
                fallback={
                  <Button class="w-full lg:w-auto" onClick={() => deal.collect(deal.collectable())}>
                    {deal.text("collectAll", left())}
                  </Button>
                }
              >
                <Button class="w-full lg:w-auto" onClick={deal.toProducts}>
                  {deal.text("barProducts")}
                </Button>
              </Show>
            </Show>
          </div>
        </div>
      </Show>
    </>
  );
}
