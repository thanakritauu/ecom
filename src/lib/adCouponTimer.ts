import { createMemo, createSignal, onCleanup, onMount } from "solid-js";
import { isServer } from "solid-js/web";
import { adClockWindow, readAdClock, writeAdClock, type AdClock, type AdClockPhase } from "./adDealClock";

/**
 * Ads landing page (คูปองนับถอยหลัง): one shopper's own clock, kept per campaign in this browser.
 *
 * - One 3 minutes for everything: collecting the coupons and buying at the special price. They start
 *   the first time this device opens the page and never restart (refresh or come back later: the
 *   clock keeps going, then it's over for good). Collecting doesn't add time.
 * - Tapped "เก็บ" but had to sign in first: collected once signed in, if the 3 minutes are still running.
 *
 * The clock is stored through `adDealClock.ts`, which the catalog reads too: it is what turns the
 * campaign's special price on (PDP, cart, checkout) for this shopper only.
 *
 * Prototype only: the real expiry must be enforced by the backend.
 */
export type AdCouponPhase = AdClockPhase;

/** `collectedAt`: the first collect (the phase reads "collected" from then on). */
type Stored = AdClock;

export function createAdCouponTimer(opts: { campaign: string; durationMs: number }) {
  const [state, setState] = createSignal<Stored>();
  const [now, setNow] = createSignal(Date.now());

  const save = (next: Stored) => {
    setState(next);
    writeAdClock(opts.campaign, next);
  };

  onMount(() => {
    if (isServer) return;
    // Review aid for the prototype: /lp/...?reset=1 starts the clock again. Remove before launch.
    if (new URLSearchParams(location.search).has("reset")) writeAdClock(opts.campaign, undefined);
    const stored = readAdClock(opts.campaign);
    if (stored) setState(stored);
    else save({ firstSeenAt: Date.now() });
    const id = setInterval(() => setNow(Date.now()), 1000);
    onCleanup(() => clearInterval(id));
  });

  /** The one deadline every timer on the page counts down to. */
  const endsAt = () => (state()?.firstSeenAt ?? 0) + opts.durationMs;

  /** Undefined until mounted (SSR and the first paint show the page without a clock). */
  // A memo: it ticks every second inside but only notifies when the value changes, so cards don't rebuild each tick.
  const phase = createMemo((): AdCouponPhase | undefined => {
    const s = state();
    return s ? adClockWindow(s, opts.durationMs, now()).phase : undefined;
  });

  /** Time is still running (also after a first collect, for the coupons not collected yet). */
  const canCollect = createMemo(() => phase() === "collect" || phase() === "collected");
  const isCollected = (code: string) => !!state()?.codes?.includes(code);

  /** Collects the codes not collected yet; returns how many (none once time is up). */
  const collect = (codes: string[]) => {
    const s = state();
    if (!s || Date.now() >= endsAt()) return 0;
    const todo = codes.filter((c) => !s.codes?.includes(c));
    if (todo.length === 0) return 0;
    save({ ...s, collectedAt: s.collectedAt ?? Date.now(), codes: [...(s.codes ?? []), ...todo] });
    return todo.length;
  };

  return { phase, endsAt, canCollect, isCollected, collect };
}
