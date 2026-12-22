import { isServer } from "solid-js/web";
import type { FlashCampaignItem, FlashSaleCampaign } from "./flashSaleCampaigns";
import { isInFlashSale, type LegacyFlashProduct } from "./flashSalePricing";
import { COUPON_RUSH } from "./adDealClock";

/**
 * Moving the old per-product flash sale (`LegacyFlashFields`) into flash sale
 * campaigns (`flashSaleCampaigns.ts`). Kept free of the marketing modules so
 * the product store can run it while it reads products.
 */
export const FLASH_CAMPAIGNS_STORAGE_KEY = "charmiss:admin:marketing:flash-campaigns";

const TODAY_LABEL = "17 ก.ย. 2569";
const BKK = 7 * 3600_000;
const DAY = 24 * 3600_000;
const bkMidnight = (t: number) => Math.floor((t + BKK) / DAY) * DAY - BKK;

/** Bangkok date + time of an epoch; an end exactly at midnight reads as the day before at 23:59. */
export function bangkokDateTime(ms: number, end = false): { date: string; time: string } {
  if (end && ms === bkMidnight(ms)) {
    const iso = new Date(ms - DAY + BKK).toISOString();
    return { date: iso.slice(0, 10), time: "23:59" };
  }
  const iso = new Date(ms + BKK).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

const emptyCampaign = (id: string, name: string): FlashSaleCampaign => ({
  id,
  name,
  status: "active",
  schedule: "range",
  startDate: "",
  startTime: "00:00",
  endDate: "",
  endTime: "23:59",
  dailyAllDay: true,
  dailyStart: "12:00",
  dailyEnd: "14:00",
  items: [],
  createdAt: TODAY_LABEL,
  updatedAt: TODAY_LABEL,
});

/**
 * The old per-product flash sale as campaigns: products with the same
 * schedule share one campaign (daily round = รอบรายวัน ทั้งวัน; a one-off
 * window = ช่วงเวลา), each keeping its own prices and limits. The first is
 * named "แฟลชเซล", the rest "แฟลชเซล 2", "แฟลชเซล 3" (by end time).
 */
export function migrateFlashCampaigns(products: LegacyFlashProduct[]): FlashSaleCampaign[] {
  const groups = new Map<string, { daily: boolean; startsAt?: number; endsAt?: number; items: FlashCampaignItem[] }>();
  for (const p of products) {
    if (!isInFlashSale(p) || !p.flashSale) continue;
    const key = p.flashSaleDaily ? "daily" : `${p.flashSaleStartsAt ?? ""}|${p.flashSaleEndsAt}`;
    const group = groups.get(key) ?? { daily: !!p.flashSaleDaily, startsAt: p.flashSaleStartsAt, endsAt: p.flashSaleEndsAt, items: [] };
    group.items.push({ productId: p.id, flash: p.flashSale });
    groups.set(key, group);
  }
  const ordered = [...groups.values()].sort((a, b) => (a.daily === b.daily ? (a.endsAt ?? 0) - (b.endsAt ?? 0) : a.daily ? -1 : 1));
  return ordered.map((g, i) => {
    const c = emptyCampaign(`flashsale-${i + 1}`, i === 0 ? "แฟลชเซล" : `แฟลชเซล ${i + 1}`);
    c.items = g.items;
    if (g.daily) {
      c.schedule = "daily";
      return c;
    }
    if (g.startsAt !== undefined) Object.assign(c, (({ date, time }) => ({ startDate: date, startTime: time }))(bangkokDateTime(g.startsAt)));
    if (g.endsAt !== undefined) Object.assign(c, (({ date, time }) => ({ endDate: date, endTime: time }))(bangkokDateTime(g.endsAt, true)));
    return c;
  });
}

/** Writes the migrated campaigns once (when nothing is stored yet). */
export function ensureFlashCampaignsMigrated(legacyProducts: () => LegacyFlashProduct[]) {
  if (isServer) return;
  try {
    if (localStorage.getItem(FLASH_CAMPAIGNS_STORAGE_KEY) === null) {
      localStorage.setItem(FLASH_CAMPAIGNS_STORAGE_KEY, JSON.stringify(migrateFlashCampaigns(legacyProducts())));
    }
    ensureMultiDayDemo();
    ensureAdsDealDemo();
  } catch {}
}

/**
 * Demo data: the ads landing page's deal (/promotion/coupon-rush) as a แฟลชเซล campaign with the
 * "นับเวลาเฉพาะคน" schedule, so its special price reaches the PDP, cart and checkout through the
 * same pricing. Added once; removing it in Admin keeps it removed.
 */
const ADS_DEAL_DEMO_FLAG = "charmiss:flash-ads-deal-demo:v1";

function ensureAdsDealDemo() {
  if (localStorage.getItem(ADS_DEAL_DEMO_FLAG) !== null) return;
  const campaigns = JSON.parse(localStorage.getItem(FLASH_CAMPAIGNS_STORAGE_KEY) ?? "[]") as FlashSaleCampaign[];
  if (!campaigns.some((c) => c.id === COUPON_RUSH.campaignId)) {
    campaigns.push({
      ...emptyCampaign(COUPON_RUSH.campaignId, "3 นาที ดีลเดือด (แอด)"),
      schedule: "personal",
      personal: { clockKey: COUPON_RUSH.clockKey, minutes: COUPON_RUSH.minutes, couponIds: [...COUPON_RUSH.couponIds] },
      items: COUPON_RUSH.productIds.map((productId) => ({ productId, flash: { level: "product", mode: "percent", value: COUPON_RUSH.percentOff, options: [] } })),
    });
    localStorage.setItem(FLASH_CAMPAIGNS_STORAGE_KEY, JSON.stringify(campaigns));
  }
  localStorage.setItem(ADS_DEAL_DEMO_FLAG, "1");
}

/**
 * Demo data: a ช่วงเวลา campaign that ends 2 days 14 hours 30 minutes from when
 * it is set, so the cards show both countdowns side by side
 * ("2 วัน : 14 : 30 : 00" here, hh : mm : ss on the daily round) with times that
 * don't line up with the daily round's midnight end. Odd-numbered seed products
 * move into it (out of the daily campaign). While its end is untouched in Admin
 * it renews once less than a day is left, so the demo always shows days.
 */
const MULTI_DAY_DEMO_ID = "flashsale-multiday-demo";
const MULTI_DAY_DEMO_FLAG = "charmiss:flash-multiday-demo:v2";
const MULTI_DAY_DEMO_LENGTH = 2 * DAY + 14.5 * 3600_000;

function ensureMultiDayDemo() {
  const campaigns = JSON.parse(localStorage.getItem(FLASH_CAMPAIGNS_STORAGE_KEY) ?? "[]") as FlashSaleCampaign[];
  const now = Date.now();
  const start = bangkokDateTime(now);
  const end = bangkokDateTime(Math.floor((now + MULTI_DAY_DEMO_LENGTH) / 60_000) * 60_000);
  const window = { startDate: start.date, startTime: start.time, endDate: end.date, endTime: end.time };
  const save = (c: FlashSaleCampaign) => {
    localStorage.setItem(MULTI_DAY_DEMO_FLAG, `${c.endDate} ${c.endTime}`);
    localStorage.setItem(FLASH_CAMPAIGNS_STORAGE_KEY, JSON.stringify(campaigns));
  };

  let demo = campaigns.find((c) => c.id === MULTI_DAY_DEMO_ID);
  if (!demo) {
    if (localStorage.getItem(MULTI_DAY_DEMO_FLAG) !== null) return; // removed in Admin
    const moved: FlashCampaignItem[] = [];
    for (const c of campaigns) {
      c.items = c.items.filter((item) => {
        const n = Number(item.productId.match(/^flash-(\d+)$/)?.[1]);
        if (n % 2 === 1 && !moved.some((m) => m.productId === item.productId)) {
          moved.push(item);
          return false;
        }
        return true;
      });
    }
    if (!moved.length) return;
    demo = { ...emptyCampaign(MULTI_DAY_DEMO_ID, "แฟลชเซลหลายวัน"), ...window, items: moved };
    campaigns.push(demo);
    save(demo);
    return;
  }

  const flag = localStorage.getItem(MULTI_DAY_DEMO_FLAG);
  // v1 demo (ended 23:59, same hour as the daily round) or less than a day left: set a fresh window,
  // unless Admin changed the end (it no longer matches what was set here).
  const untouched = flag === null || flag === `${demo.endDate} ${demo.endTime}`;
  const endsAt = Date.parse(`${demo.endDate}T${demo.endTime}:00+07:00`);
  if (!untouched || (flag !== null && endsAt - now > DAY)) return;
  Object.assign(demo, window);
  save(demo);
}
