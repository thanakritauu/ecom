import { createSignal, onMount } from "solid-js";
import { isServer } from "solid-js/web";
import { useAuth } from "./auth";
import { readCollectedCoupons, writeCollectedCoupons } from "./memberAccountStore";

/**
 * Coupons a signed-in shopper has collected ("เก็บเลย" on Home / /coupons, or
 * used at Checkout, which counts as collecting it). Kept per member account
 * (`accountKey`), so two accounts merged into one keep both sets
 * (`memberAccountStore.moveAccount`). One module-level signal, so Home and
 * Checkout's "เก็บแล้ว" tab always agree; mirrored to this browser's localStorage.
 */
const LEGACY_KEY = "charmiss:collected-coupons:v1";
/** Mock: every account starts with the Halloween coupon collected before it ended, so "เก็บแล้ว" has an expired one to show. */
const SEED = ["HALLOWEEN60"];
const GUEST = "guest";

const [store, setStore] = createSignal<Record<string, string[]>>({});
let loaded = false;

function load() {
  if (isServer || loaded) return;
  loaded = true;
  let all = readCollectedCoupons();
  // v1 kept one list for the whole browser: it goes to whoever is signed in now.
  try {
    const legacy = localStorage.getItem(LEGACY_KEY);
    const session = JSON.parse(localStorage.getItem("charmiss:auth") ?? "null") as { accountKey?: string } | null;
    if (legacy && session?.accountKey) {
      const key = session.accountKey;
      all = { ...all, [key]: [...new Set([...(all[key] ?? []), ...(JSON.parse(legacy) as string[])])] };
      writeCollectedCoupons(all);
      localStorage.removeItem(LEGACY_KEY);
    }
  } catch {}
  setStore(all);
}

/** After a merge moved coupons between accounts in storage. */
export function refreshCollectedCoupons() {
  if (loaded) setStore(readCollectedCoupons());
}

/** Read after mount (SSR and the first paint show nothing collected). */
export function useCollectedCoupons() {
  const auth = useAuth();
  onMount(load);
  const key = () => auth.user()?.accountKey ?? GUEST;
  const codes = () => new Set(store()[key()] ?? (loaded ? SEED : []));
  const collect = (code: string | string[]) => {
    load();
    const next = new Set(codes());
    for (const c of Array.isArray(code) ? code : [code]) next.add(c);
    const all = { ...store(), [key()]: [...next] };
    setStore(all);
    writeCollectedCoupons(all);
  };
  return {
    collected: codes,
    isCollected: (code: string) => codes().has(code),
    collect,
  };
}
