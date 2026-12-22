import { isServer } from "solid-js/web";
import { buildAdsCoupons, buildMockCoupons, buildMockPromotions, COMBINABLE_KINDS, DEAL_ONLY_COUPON_KINDS, MARKETING_SEED_VERSION, normalizeCoupons, normalizePromotions, type Coupon, type Promotion } from "./adminMarketing";
import { COUPON_RUSH } from "./adDealClock";
import { MARKETING_CHANGED_EVENT } from "./marketingEvents";

/** Same keys (+ `:seed-version`) `adminMarketingStore` persists to. Read-only on the storefront; the customer side never writes them. */
export const PROMOTIONS_STORAGE_KEY = "charmiss:admin:marketing:promotions";
export const COUPONS_STORAGE_KEY = "charmiss:admin:marketing:coupons";

const idNumber = (id: string) => Number(id.match(/-(\d+)$/)?.[1] ?? 0);

/** The stored Admin copy, upgraded the same way Admin would if it hasn't been opened since a seed bump (in memory only). */
export function readStoredMarketing<T extends { id: string }>(key: string, seeds: () => T[], normalize: (list: T[]) => T[]): T[] {
  if (isServer) return seeds();
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return seeds();
    const stored = normalize(JSON.parse(raw) as T[]);
    if (Number(localStorage.getItem(`${key}:seed-version`) ?? 1) < MARKETING_SEED_VERSION) {
      return [...stored.filter((p) => idNumber(p.id) >= 1000), ...seeds()];
    }
    return stored;
  } catch {
    return seeds();
  }
}

/** Every stored promotion (any status); callers keep the live ones. */
export const readStoredPromotions = (): Promotion[] => readStoredMarketing(PROMOTIONS_STORAGE_KEY, buildMockPromotions, normalizePromotions);

/**
 * Adds the ads landing page's coupons to a coupon list saved before they existed, once, without a seed bump
 * (a bump would reset Admin's edits to every other coupon). Removing them in Admin keeps them removed.
 */
const ADS_COUPONS_FLAG = "charmiss:ads-coupons:v1";
export function ensureAdsCoupons() {
  if (isServer) return;
  try {
    if (localStorage.getItem(ADS_COUPONS_FLAG) !== null) return;
    const raw = localStorage.getItem(COUPONS_STORAGE_KEY);
    if (raw) {
      const list = JSON.parse(raw) as Coupon[];
      const missing = buildAdsCoupons().filter((a) => !list.some((c) => c.id === a.id || c.code.toUpperCase() === a.code));
      localStorage.setItem(COUPONS_STORAGE_KEY, JSON.stringify([...list, ...missing]));
    }
    localStorage.setItem(ADS_COUPONS_FLAG, "1");
  } catch {}
}

/**
 * One-off: the demo's two discount coupons, saved before "ใช้เฉพาะสินค้าดีลนี้" existed, become that kind (no minimum spend).
 * Only while they are still as seeded; one Admin already changed is left alone.
 */
const ADS_DEAL_ONLY_FLAG = "charmiss:ads-coupons:deal-only:v1";
export function ensureAdsDealOnly() {
  if (isServer) return;
  try {
    if (localStorage.getItem(ADS_DEAL_ONLY_FLAG) !== null) return;
    const raw = localStorage.getItem(COUPONS_STORAGE_KEY);
    if (raw) {
      const seededMin: Record<string, number> = { "coupon-ads-rush100": 299, "coupon-ads-rush15": 599 };
      const list = (JSON.parse(raw) as Coupon[]).map((c) =>
        c.adsOnly && c.dealOnly === undefined && seededMin[c.id] === c.minSpend && c.minSpend ? { ...c, dealOnly: true, minSpend: undefined } : c,
      );
      localStorage.setItem(COUPONS_STORAGE_KEY, JSON.stringify(list));
    }
    localStorage.setItem(ADS_DEAL_ONLY_FLAG, "1");
  } catch {}
}

/** Every stored coupon (any status), the ads landing page's included. */
export function readStoredCoupons(): Coupon[] {
  ensureAdsCoupons();
  ensureAdsDealOnly();
  return readStoredMarketing(COUPONS_STORAGE_KEY, buildMockCoupons, normalizeCoupons);
}

/**
 * Review aid (`/promotion/coupon-rush?reset=1&coupon=deal|shared`): switches the demo campaign's discount coupons between
 * "ใช้เฉพาะสินค้าดีลนี้" and "ใช้ร่วมกับอย่างอื่นได้", as Admin would, so Checkout can be shown both ways. Remove before launch.
 */
export function setDemoAdsCouponKind(kind: "deal" | "shared") {
  if (isServer) return;
  const ids: readonly string[] = COUPON_RUSH.couponIds;
  const deal = kind === "deal";
  const list = readStoredCoupons().map((c) =>
    ids.includes(c.id) && c.kind !== "shipping"
      ? { ...c, dealOnly: deal || undefined, minSpend: deal ? undefined : c.minSpend, combinableWith: deal ? [...DEAL_ONLY_COUPON_KINDS] : [...COMBINABLE_KINDS] }
      : c,
  );
  try {
    localStorage.setItem(COUPONS_STORAGE_KEY, JSON.stringify(list));
    localStorage.setItem(`${COUPONS_STORAGE_KEY}:seed-version`, String(MARKETING_SEED_VERSION));
  } catch {}
  window.dispatchEvent(new Event(MARKETING_CHANGED_EVENT));
}
