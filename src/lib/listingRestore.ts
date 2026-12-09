import { createEffect, onCleanup, onMount, untrack } from "solid-js";
import { isServer } from "solid-js/web";

/**
 * Product listings: open a product, press Back, and land where you were, with every product you had
 * already loaded. The listing tags its own browser-history entry and writes how many products it shows
 * and the scroll position as the shopper scrolls (per page URL, this tab only). Coming back to that same
 * history entry (Back / Forward / refresh) puts both back once the products are in. Any new visit (menu,
 * link) is a new history entry, so it starts from the top as usual.
 */
const KEY_PREFIX = "charmiss:listing:";
const STATE_KEY = "charmissListing";

type Saved = { entry: string; count: number; y: number };

const entryTag = (): string | undefined => history.state?.[STATE_KEY];
/** The router may replace the entry's state (filters in the URL): tag it again whenever it's missing. */
const ensureEntryTag = (): string => {
  const tag = entryTag();
  if (tag) return tag;
  const next = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  history.replaceState({ ...(history.state ?? {}), [STATE_KEY]: next }, "");
  return next;
};

export function restoreListingPosition(opts: {
  count: () => number;
  setCount: (n: number) => void;
  /** True once the products are on screen (after the listing's loading skeleton). */
  ready: () => boolean;
}) {
  if (isServer) return;
  let key = "";
  let pending: Saved | undefined;

  const save = () => {
    // The router may already show the next page's URL while this one is leaving: don't write over it.
    if (!key || window.location.pathname + window.location.search !== key.slice(KEY_PREFIX.length)) return;
    try {
      const saved: Saved = { entry: ensureEntryTag(), count: untrack(opts.count), y: window.scrollY };
      sessionStorage.setItem(key, JSON.stringify(saved));
    } catch {}
  };

  onMount(() => {
    key = KEY_PREFIX + window.location.pathname + window.location.search;
    try {
      const saved: Saved | null = JSON.parse(sessionStorage.getItem(key) ?? "null");
      if (saved && saved.entry === entryTag()) pending = saved;
    } catch {}
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(save);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onCleanup(() => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    });
  });

  createEffect(() => {
    opts.count();
    if (!pending) save();
  });

  // Back / Forward: once the products are in, show as many as before, then scroll to where the shopper was.
  createEffect(() => {
    if (!opts.ready() || !pending) return;
    const { count, y } = pending;
    pending = undefined;
    if (count > untrack(opts.count)) opts.setCount(count);
    requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, y)));
  });
}
