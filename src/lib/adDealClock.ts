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
export type AdClock = { firstSeenAt: number; collectedAt?: number; codes?: string[] };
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

/** Where the clock stands at `now`: its phase and the one moment every timer counts down to. */
export function adClockWindow(clock: AdClock, durationMs: number, now = Date.now()): { phase: AdClockPhase; endsAt: number } {
  const endsAt = clock.firstSeenAt + durationMs;
  const live = now < endsAt;
  if (clock.collectedAt !== undefined) return { phase: live ? "collected" : "over", endsAt };
  return { phase: live ? "collect" : "missed", endsAt };
}

export const isAdClockLive = (phase: AdClockPhase | undefined) => phase === "collect" || phase === "collected";

/**
 * The demo ads campaign behind /lp/coupon-rush, seeded into แฟลชเซล (`flashSaleMigration.ts`) so its
 * special prices go through the same pricing as every flash sale. The landing page lists the
 * campaign's products and uses these minutes (collect and buy, together).
 */
export const COUPON_RUSH = {
  campaignId: "ads-coupon-rush",
  clockKey: "coupon-rush",
  minutes: 3,
  /** ราคาพิเศษ: ลด 30% from the normal price. */
  percentOff: 30,
  productIds: [...Array.from({ length: 12 }, (_, i) => `best-${i + 1}`), ...Array.from({ length: 10 }, (_, i) => `new-${i + 1}`)],
} as const;
