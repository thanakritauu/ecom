import { createEffect, createMemo, createSignal, on, onCleanup, onMount, untrack } from "solid-js";
import { adClockWindow, readAdClock, writeAdClock, type AdClock, type AdClockPhase } from "./adDealClock";

/**
 * Ads landing page (คูปองนับถอยหลัง): one shopper's own clock, kept per campaign in this browser.
 *
 * - One time for everything (the campaign's minutes, set in Admin): collecting the coupons and buying at the special price. They start
 *   the first time this device opens the page and never restart (refresh or come back later: the
 *   clock keeps going, then it's over for good). Collecting doesn't add time. The clock keeps the
 *   minutes it started with, so a change in Admin only reaches shoppers who open the page after it.
 * - No clock while the campaign isn't running (switched off, or outside its dates).
 * - Tapped "เก็บ" but had to sign in first: collected once signed in, if the time is still running.
 *
 * The clock is stored through `adDealClock.ts`, which the catalog reads too: it is what turns the
 * campaign's special price on (PDP, cart, checkout) for this shopper only.
 *
 * Prototype only: the real expiry must be enforced by the backend.
 */
export type AdCouponPhase = AdClockPhase;

/** `collectedAt`: the first collect (the phase reads "collected" from then on). */
type Stored = AdClock;

/** `onReset`: a ?reset=1 link was opened (review aid): the page clears what else a demo starts without. `campaign`: the running campaign's clock and minutes; undefined while it loads or when it isn't running. */
export function createAdCouponTimer(campaign: () => { clockKey: string; minutes: number } | undefined, onReset?: (params: URLSearchParams) => void) {
  const [state, setState] = createSignal<Stored>();
  const [now, setNow] = createSignal(Date.now());

  const save = (clockKey: string, next: Stored) => {
    setState(next);
    writeAdClock(clockKey, next);
  };

  // Starts (or picks up) the clock once the campaign is known to be running; drops it from the page if the campaign stops.
  const clockKey = createMemo(() => campaign()?.clockKey);
  createEffect(
    on(clockKey, (key) => {
      if (!key) return setState(undefined);
      // Review aid for the prototype: opening ...?reset=1 starts the clock again. It works once per opening: the address
      // drops it right after, so Back from Checkout (or a refresh) finds the same clock and cart. Remove before launch.
      const url = new URL(location.href);
      if (url.searchParams.has("reset")) {
        writeAdClock(key, undefined);
        onReset?.(new URLSearchParams(url.search));
        for (const name of ["reset", "coupon"]) url.searchParams.delete(name);
        history.replaceState(history.state, "", `${url.pathname}${url.search}${url.hash}`);
      }
      const stored = readAdClock(key);
      if (stored) setState(stored);
      else save(key, { firstSeenAt: Date.now(), minutes: untrack(campaign)?.minutes });
    }),
  );

  onMount(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    onCleanup(() => clearInterval(id));
  });

  /** The one deadline every timer on the page counts down to. */
  const minutes = () => state()?.minutes ?? campaign()?.minutes ?? 0;
  const endsAt = createMemo(() => (state()?.firstSeenAt ?? 0) + minutes() * 60_000);

  /** Undefined until mounted (SSR and the first paint show the page without a clock). */
  // A memo: it ticks every second inside but only notifies when the value changes, so cards don't rebuild each tick.
  const phase = createMemo((): AdCouponPhase | undefined => {
    const s = state();
    return s ? adClockWindow(s, minutes(), now()).phase : undefined;
  });

  /** Time is still running (also after a first collect, for the coupons not collected yet). */
  const canCollect = createMemo(() => phase() === "collect" || phase() === "collected");
  const isCollected = (code: string) => !!state()?.codes?.includes(code);

  /** Collects the codes not collected yet; returns how many (none once time is up). */
  const collect = (codes: string[]) => {
    const s = state();
    const key = clockKey();
    if (!s || !key || Date.now() >= endsAt()) return 0;
    const todo = codes.filter((c) => !s.codes?.includes(c));
    if (todo.length === 0) return 0;
    save(key, { ...s, collectedAt: s.collectedAt ?? Date.now(), codes: [...(s.codes ?? []), ...todo] });
    return todo.length;
  };

  return { phase, endsAt, minutes, canCollect, isCollected, collect };
}
