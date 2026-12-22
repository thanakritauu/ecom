import { isServer } from "solid-js/web";
import { MARKETING_CHANGED_EVENT } from "./marketingEvents";

/**
 * One shopper's own clock for an ads deal (แฟลชเซลแบบ "นับเวลาเฉพาะคน"), kept in this browser.
 *
 * The ads landing page starts it the first time this device opens the page, so a clock is also how the
 * storefront knows the shopper came from the ads: no clock = normal prices everywhere.
 * One deadline for everything: the campaign's minutes from that first visit cover both collecting the
 * coupons and buying at the special price.
 * - `collect`: time is running, nothing collected yet.
 * - `collected`: collected; the same time keeps running, to finish buying.
 * - `missed` / `over`: time is up (not collected / collected), for good (never restarts).
 *
 * The landing page writes it (`writeAdClock`); the catalog (prices, PDP bar) and the cart card read it.
 * Prototype only: the real expiry must be enforced by the backend.
 */
export type AdClock = {
  firstSeenAt: number;
  /** The campaign's minutes when this clock started: a change in Admin only reaches shoppers who open the page after it. */
  minutes?: number;
  collectedAt?: number;
  codes?: string[];
  /**
   * Set when the shopper presses ชำระเงิน in Checkout before the deadline: the deal (price and coupons)
   * holds while that payment is open, even past the deadline. Cleared when the payment is cancelled,
   * fails or goes through. Prototype stand-in for the backend's price lock.
   */
  heldAt?: number;
  /** The Checkout "time's up" popup was shown for this clock (it shows once). */
  expiryNoticeSeen?: boolean;
};
export type AdClockPhase = "collect" | "collected" | "missed" | "over";

const storageKey = (clockKey: string) => `charmiss:ad-coupon:${clockKey}:v1`;
export const isAdClockStorageKey = (key: string) => key.startsWith("charmiss:ad-coupon:");

export function readAdClock(clockKey: string): AdClock | undefined {
  if (isServer) return undefined;
  try {
    const v = JSON.parse(localStorage.getItem(storageKey(clockKey)) ?? "null") as AdClock | null;
    return v && typeof v.firstSeenAt === "number" ? v : undefined;
  } catch {
    return undefined;
  }
}

/** Saves the clock (or clears it) and tells the catalog, so prices and the cart card follow at once. */
export function writeAdClock(clockKey: string, clock: AdClock | undefined) {
  if (isServer) return;
  try {
    if (clock) localStorage.setItem(storageKey(clockKey), JSON.stringify(clock));
    else localStorage.removeItem(storageKey(clockKey));
  } catch {}
  window.dispatchEvent(new Event(MARKETING_CHANGED_EVENT));
}

/** Where the clock stands at `now`: its phase and the one moment every timer counts down to. `campaignMinutes` is for clocks saved before they kept their own minutes. */
export function adClockWindow(clock: AdClock, campaignMinutes: number, now = Date.now()): { phase: AdClockPhase; endsAt: number } {
  const endsAt = clock.firstSeenAt + (clock.minutes ?? campaignMinutes) * 60_000;
  const live = now < endsAt || (clock.heldAt !== undefined && clock.heldAt < endsAt);
  if (clock.collectedAt !== undefined) return { phase: live ? "collected" : "over", endsAt };
  return { phase: live ? "collect" : "missed", endsAt };
}

/** Adds coupons to the ones collected on this clock. The time doesn't change. */
export function collectAdCoupons(clockKey: string, codes: string[]) {
  const clock = readAdClock(clockKey);
  const todo = codes.filter((c) => !clock?.codes?.includes(c));
  if (!clock || todo.length === 0) return;
  writeAdClock(clockKey, { ...clock, collectedAt: clock.collectedAt ?? Date.now(), codes: [...(clock.codes ?? []), ...todo] });
}

/** Starts or ends Checkout's hold on the deal (see `heldAt`); a hold only starts while the deal is still live. */
export function setAdClockHold(clockKey: string, held: boolean) {
  const clock = readAdClock(clockKey);
  if (!clock) return;
  if (held) {
    if (clock.heldAt === undefined) writeAdClock(clockKey, { ...clock, heldAt: Date.now() });
  } else if (clock.heldAt !== undefined) {
    const { heldAt: _released, ...rest } = clock;
    writeAdClock(clockKey, rest);
  }
}

/** Remembers that Checkout showed this clock's "time's up" popup, so it never shows twice. */
export function markAdClockExpiryNoticeSeen(clockKey: string) {
  const clock = readAdClock(clockKey);
  if (clock && !clock.expiryNoticeSeen) writeAdClock(clockKey, { ...clock, expiryNoticeSeen: true });
}

export const isAdClockLive = (phase: AdClockPhase | undefined) => phase === "collect" || phase === "collected";

/**
 * The demo ads campaign behind /promotion/coupon-rush, seeded into แฟลชเซล (`flashSaleMigration.ts`) so its
 * special prices go through the same pricing as every flash sale. These are only its starting values:
 * the landing page and Checkout read the campaign as Admin saved it (minutes, products, coupons, on/off).
 */
export const COUPON_RUSH = {
  campaignId: "ads-coupon-rush",
  clockKey: "coupon-rush",
  minutes: 3,
  /** ราคาพิเศษ: ลด 30% from the normal price. */
  percentOff: 30,
  /** Its coupons in Admin's coupon list (`ADS_COUPON_SEEDS`), in ticket order. */
  couponIds: ["coupon-ads-rush100", "coupon-ads-rush15", "coupon-ads-rushship"],
  productIds: [...Array.from({ length: 12 }, (_, i) => `best-${i + 1}`), ...Array.from({ length: 10 }, (_, i) => `new-${i + 1}`)],
} as const;

/** Its page in หน้าแคมเปญ (seeded in `adminContent.ts`); the old address /lp/coupon-rush redirects there. */
export const COUPON_RUSH_PAGE = { id: "promo-page-011", slug: "coupon-rush" } as const;
/** A clock of its own for a new or duplicated ads campaign, so one campaign's time never uses up another's. */
export const newAdClockKey = () => `ads-${Date.now().toString(36)}`;
/** Most coupons one ads landing page shows. */
export const MAX_AD_COUPONS = 3;
