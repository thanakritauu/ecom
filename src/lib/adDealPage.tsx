import { createContext, createEffect, createMemo, createSignal, on, onCleanup, onMount, untrack, useContext, type Accessor, type JSX } from "solid-js";
import { useNavigate } from "@solidjs/router";
import { useProductCatalog, type AdCampaign } from "./productCatalog";
import { useStorefrontPromotions } from "./storefrontPromotions";
import { createAdCouponTimer } from "./adCouponTimer";
import { campaignCoupons, couponUsedUp } from "./adDealCoupons";
import type { Coupon } from "./cartSelectors";
import { isFlashSale } from "./products";
import { useAuth } from "./auth";
import { useCart } from "./cart";
import { setDemoAdsCouponKind } from "./storefrontMarketingStore";
import { pushToast } from "./toast";
import { adText, type AdDealState, type AdTextKey } from "./adDealTexts";
import { adDealSettings, isAdSectionType, type HomepageSection } from "./pageSections";
import type { Product } from "./types";

/**
 * One ads deal page: what its "คูปองนับเวลา (แอด)" and "สินค้าดีลแอด" sections and the bottom bar share.
 *
 * Its minutes, coupons, products, prices and on/off come from one แฟลชเซล campaign ("นับเวลาเฉพาะคน"); its texts come
 * from the sections (`adDealTexts.ts`). One clock per shopper and campaign (`createAdCouponTimer`): the campaign's
 * minutes cover collecting the coupons and buying, together, and every timer on the page counts to the same moment.
 * The catalog prices the products from that same clock, so the PDP, cart and Checkout agree.
 *
 * Admin previews use a pretend clock instead (`preview`): nothing is stored, no sign-in, and the state can be picked.
 */
export type AdDeal = {
  /** Undefined until the campaign and the shopper's clock are known. */
  state: Accessor<AdDealState | undefined>;
  /** The clock is running (the special price is on). */
  live: Accessor<boolean>;
  endsAt: Accessor<number>;
  minutes: Accessor<number>;
  coupons: Accessor<Coupon[]>;
  /** Codes that can still be collected. */
  collectable: Accessor<string[]>;
  isCollected: (code: string) => boolean;
  /** Collects the codes (a guest signs in first). */
  collect: (codes: string[]) => void;
  products: Accessor<Product[]>;
  /** A text of the coupon section, with the minutes filled in. */
  text: (key: AdTextKey, count?: number) => string;
  /** Scrolls to the page's product section (the product list when the page has none). */
  toProducts: () => void;
  /** The coupon section's buttons left the screen: the bottom bar shows. */
  heroOut: Accessor<boolean>;
  setHeroOut: (out: boolean) => void;
  /** The section right before this one on the page is the coupon section (the products' rounded top overlaps it). */
  followsCoupons: (sectionId: string) => boolean;
  isLast: (sectionId: string) => boolean;
  hasCouponSection: Accessor<boolean>;
};

const AdDealContext = createContext<AdDeal>();
/** Undefined outside an ads deal page (e.g. the homepage), where the ads sections draw nothing. */
export const useAdDeal = () => useContext(AdDealContext);

export const AD_PRODUCTS_ANCHOR = "ad-products";
export const hasAdSection = (sections: HomepageSection[]) => sections.some((s) => s.enabled && isAdSectionType(s.type));

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Which moment the page builder is previewing (this tab only, never saved). */
export const [adPreviewState, setAdPreviewState] = createSignal<AdDealState>("collect");

type Clock = {
  state: Accessor<AdDealState | undefined>;
  endsAt: Accessor<number>;
  minutes: Accessor<number>;
  isCollected: (code: string) => boolean;
  collect: (codes: string[]) => void;
  products: Accessor<Product[]>;
};
type ClockInput = { campaign: Accessor<AdCampaign | undefined>; campaignId: Accessor<string>; text: AdDeal["text"] };

function toastCollected(text: AdDeal["text"], n: number) {
  pushToast(n > 1 ? text("toastMany", n) : text("toastOne", n), "success", text("toastHint", n));
}

/** The storefront: this shopper's real clock. */
function createShopperClock(input: ClockInput): Clock {
  const auth = useAuth();
  const cart = useCart();
  const catalog = useProductCatalog();
  const running = () => (input.campaign()?.running ? input.campaign() : undefined);
  // Review aid: a ?reset=1 link also empties the cart so each demo starts clean, and `coupon=deal` / `coupon=shared` picks
  // which kind the campaign's discount coupons are. Plain links (the ones ads use) never touch either. Remove before launch.
  const timer = createAdCouponTimer(running, (params) => {
    cart.clearCart();
    const kind = params.get("coupon");
    if (kind === "deal" || kind === "shared") setDemoAdsCouponKind(kind);
  });
  const state = createMemo((): AdDealState | undefined => (catalog.ready() && !running() ? "ended" : timer.phase()));

  const collectNow = (codes: string[]) => {
    const n = timer.collect(codes);
    if (n > 0) toastCollected(input.text, n);
    else if (!timer.canCollect()) pushToast(input.text("toastMissed"), "error");
  };
  // A guest signs in first, then the coupons are collected if the time is still running.
  const [pending, setPending] = createSignal<{ codes: string[] }>();
  const collect = (codes: string[]) => {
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

  return {
    state,
    endsAt: timer.endsAt,
    minutes: () => timer.minutes() || input.campaign()?.minutes || 0,
    isCollected: timer.isCollected,
    collect,
    // As the catalog prices them: special price + CI bar while this shopper's clock runs, the usual price after (still buyable).
    products: () => catalog.getByIds(input.campaign()?.productIds ?? []),
  };
}

/** Admin previews: `initial` picks the moment; collecting works but nothing is stored, and the time starts over when it runs out. */
function createPreviewClock(input: ClockInput, initial: Accessor<AdDealState>): Clock {
  const catalog = useProductCatalog();
  const [picked, setPicked] = createSignal<string[]>([]);
  createEffect(on(initial, () => setPicked([])));
  const state = createMemo((): AdDealState => (initial() === "collect" && picked().length > 0 ? "collected" : initial()));
  const minutes = () => input.campaign()?.minutes ?? 3;
  const [startedAt, setStartedAt] = createSignal(Date.now());
  const endsAt = createMemo(() => startedAt() + minutes() * 60_000);
  onMount(() => {
    const id = setInterval(() => Date.now() >= untrack(endsAt) && setStartedAt(Date.now()), 1000);
    onCleanup(() => clearInterval(id));
  });
  const live = () => state() === "collect" || state() === "collected";
  return {
    state,
    endsAt,
    minutes,
    isCollected: (code) => initial() === "collected" || initial() === "over" || picked().includes(code),
    collect: (codes) => {
      setPicked((list) => [...new Set([...list, ...codes])]);
      toastCollected(input.text, codes.length);
    },
    products: createMemo(() => catalog.adPreviewProducts(input.campaignId(), live() ? endsAt() : undefined)),
  };
}

export function AdDealProvider(props: {
  sections: HomepageSection[];
  /** Admin previews: the moment to show. Leave out on the storefront. */
  preview?: Accessor<AdDealState>;
  children: JSX.Element;
}) {
  const catalog = useProductCatalog();
  const promos = useStorefrontPromotions();
  const navigate = useNavigate();

  const shown = () => props.sections.filter((s) => s.type !== "hero");
  const adSections = () => shown().filter((s) => isAdSectionType(s.type));
  const couponSection = () => adSections().find((s) => s.type === "ad_coupons");
  const campaignId = createMemo(() => adSections().map((s) => adDealSettings(s).campaignId).find(Boolean) ?? "");
  const campaign = createMemo(() => (catalog.ready() ? catalog.adCampaign(campaignId()) : undefined), undefined, { equals: sameJson });

  const text: AdDeal["text"] = (key, count) => {
    const section = couponSection();
    return adText(section && adDealSettings(section).texts, key, { minutes: clock.minutes(), count });
  };
  const input: ClockInput = { campaign, campaignId, text };
  const clock: Clock = untrack(() => props.preview) ? createPreviewClock(input, () => props.preview!()) : createShopperClock(input);

  const live = createMemo(() => clock.state() === "collect" || clock.state() === "collected");
  // The campaign's coupons as Admin set them (compared by value, so tickets aren't rebuilt on every refresh); none once it has ended.
  const coupons = createMemo(
    (): Coupon[] => {
      const c = campaign();
      if (!c || clock.state() === "ended") return [];
      return campaignCoupons({ ...c, minutes: clock.minutes() }, promos.adsCoupons(), clock.state() ? clock.endsAt() : 0, text("terms"));
    },
    undefined,
    { equals: sameJson },
  );
  const collectable = () => (live() ? coupons().filter((c) => !clock.isCollected(c.code) && couponUsedUp(c) === undefined).map((c) => c.code) : []);
  // Products also in a regular Flash Sale stay out, so a card never shows two deals.
  const products = createMemo(() => clock.products().filter((p) => !isFlashSale(p)));

  const toProducts = () => {
    const grid = document.getElementById(AD_PRODUCTS_ANCHOR);
    if (grid) grid.scrollIntoView({ behavior: "smooth", block: "start" });
    else navigate("/products");
  };

  const [heroOut, setHeroOut] = createSignal(false);
  const indexOf = (id: string) => shown().findIndex((s) => s.id === id);

  const deal: AdDeal = {
    state: clock.state,
    live,
    endsAt: clock.endsAt,
    minutes: clock.minutes,
    coupons,
    collectable,
    isCollected: clock.isCollected,
    collect: clock.collect,
    products,
    text,
    toProducts,
    heroOut,
    setHeroOut,
    followsCoupons: (id) => shown()[indexOf(id) - 1]?.type === "ad_coupons",
    isLast: (id) => indexOf(id) === shown().length - 1,
    hasCouponSection: () => !!couponSection(),
  };
  return <AdDealContext.Provider value={deal}>{props.children}</AdDealContext.Provider>;
}
