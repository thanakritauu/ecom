import { createContext, createSignal, Index, onCleanup, onMount, Show, useContext } from "solid-js";
import { isServer } from "solid-js/web";

function splitDuration(ms: number) {
  const left = Math.max(0, ms);
  const total = Math.floor(left / 1000);
  return {
    d: Math.floor(total / 86400),
    h: Math.floor((total % 86400) / 3600),
    m: Math.floor((total % 3600) / 60),
    s: total % 60,
    /** Hundredths of a second: the "มิลลิวินาที" pair of the `msc` format. */
    cs: Math.floor((left % 1000) / 10),
  };
}

/**
 * How every timer under it counts: `hms` (default, the site's) or `msc`, minutes : seconds : hundredths,
 * for a few minutes' countdown (the ads landing page). Set it for a whole page with the Provider, so the
 * cards' bars follow too without a prop through every card.
 */
export type CountdownFormat = "hms" | "msc";
export const CountdownFormatContext = createContext<CountdownFormat>("hms");

/** A day or more left: [2] วัน then hh : mm : ss (no colon after วัน). Under a day: hh : mm : ss. `msc`: total minutes : ss : hundredths. */
function slots(p: ReturnType<typeof splitDuration>, format: CountdownFormat): { days?: string; hms: string[] } {
  if (format === "msc") return { hms: [pad(p.d * 1440 + p.h * 60 + p.m), pad(p.s), pad(p.cs)] };
  return { days: p.d > 0 ? String(p.d) : undefined, hms: [pad(p.h), pad(p.m), pad(p.s)] };
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * The one client-ticking countdown implementation — every Flash Sale timer
 * (section banner, Product Card overlay, PDP gallery overlay) reads from
 * this. Clamps at 00:00:00 once `endsAt` passes (the existing expired
 * behavior); callers decide whether to keep showing it.
 */
export function createCountdown(endsAt: () => number, /** Every frame instead of every second (the `msc` format's hundredths). */ fast = false) {
  onMount(() => {
    if (isServer) return;
    // One shared clock for every timer on the page, so timers counting to the same moment never show different numbers.
    if (fast) {
      if (fastUsers++ === 0) fastId = requestAnimationFrame(fastTick);
      onCleanup(() => {
        if (--fastUsers === 0) cancelAnimationFrame(fastId!);
      });
      return;
    }
    if (clockUsers++ === 0) clockId = setInterval(() => setNow(Date.now()), 1000);
    setNow(Date.now());
    onCleanup(() => {
      if (--clockUsers === 0) clearInterval(clockId);
    });
  });
  return () => splitDuration(endsAt() - (isServer ? Date.now() : fast ? fastNow() : now()));
}

const [now, setNow] = createSignal(Date.now());
let clockUsers = 0;
let clockId: ReturnType<typeof setInterval> | undefined;

const [fastNow, setFastNow] = createSignal(Date.now());
let fastUsers = 0;
let fastId: number | undefined;
function fastTick() {
  setFastNow(Date.now());
  fastId = requestAnimationFrame(fastTick);
}

/**
 * Countdown: "N วัน" HH : MM : SS from a day out, HH : MM : SS under a day. `full` is the Flash Sale section banner;
 * `bar` / `bar-lg` are the black-box digits inside `FlashSaleBar` (Figma
 * 546:2711 — Product Card and PDP respectively). `bar` scales with the
 * FlashSaleBar's container width (Figma size from 200px up).
 */
export function CountdownTimer(props: {
  endsAt: number;
  /** `full-lg`: the `full` banner at its desktop size (43px boxes) on every screen, for a page's main clock. */
  size?: "full" | "full-lg" | "bar" | "bar-lg";
  label?: string;
}) {
  const format = useContext(CountdownFormatContext);
  const parts = createCountdown(() => props.endsAt, format === "msc");
  const view = () => slots(parts(), format);
  const size = props.size ?? "full";

  const big = size === "full-lg";
  if (size === "bar" || size === "bar-lg") {
    const lg = size === "bar-lg";
    return (
      <div
        class={`flex shrink-0 items-center ${lg ? "gap-1 [@container(max-width:359px)]:gap-0.5" : "gap-0.5 [@container(max-width:149px)]:gap-px [@container(min-width:232px)]:gap-1"}`}
        role="timer"
        aria-live="off"
      >
        <Show when={props.label}>
          <span class="sr-only">{props.label}</span>
        </Show>
        <Show when={view().days}>
          {(days) => <BarDays value={days()} lg={lg} />}
        </Show>
        <Index each={view().hms}>
          {(value, i) => (
            <>
              <Show when={i > 0}>
                <BarColon lg={lg} />
              </Show>
              <BarBox value={value()} lg={lg} />
            </>
          )}
        </Index>
      </div>
    );
  }

  return (
    <div class="flex items-center gap-2" role="timer" aria-live="off">
      <Show when={props.label}>
        <span class="text-sm text-white">{props.label}</span>
      </Show>
      <div class={`flex items-center ${big ? "gap-[7px]" : "gap-1 max-[429px]:gap-0.5 sm:gap-1.5 lg:gap-[7px]"}`}>
        <Show when={view().days}>
          {(days) => (
            <>
              <TimeBox value={days()} big={big} />
              <span class={`whitespace-nowrap font-bold leading-[normal] text-white ${big ? "mx-1 text-[23.6px]" : "mx-0.5 text-base max-[429px]:text-sm sm:mx-1 sm:text-xl lg:text-[23.6px]"}`}>วัน</span>
            </>
          )}
        </Show>
        <Index each={view().hms}>
          {(value, i) => (
            <>
              <Show when={i > 0}>
                <Colon big={big} />
              </Show>
              <TimeBox value={value()} big={big} />
            </>
          )}
        </Index>
      </div>
    </div>
  );
}

/** Figma 124:6410 — black box, 43px tall, 12px × 6px padding, 8.7px radius, 23.6px Bold digits. */
function TimeBox(props: { value: string; big?: boolean }) {
  return (
    <div
      class={`flex items-center justify-center whitespace-nowrap bg-black font-bold tabular-nums leading-[normal] text-white ${
        props.big
          ? "h-[43px] rounded-[8.7px] px-3 text-[23.6px]"
          : "h-8 rounded-md px-2 text-base max-[429px]:h-7 max-[429px]:min-w-[26px] max-[429px]:px-1 max-[429px]:text-sm sm:h-9 sm:rounded-lg sm:px-2.5 sm:text-xl lg:h-[43px] lg:rounded-[8.7px] lg:px-3 lg:text-[23.6px]"
      }`}
    >
      {props.value}
    </div>
  );
}

function Colon(props: { big?: boolean }) {
  return <span class={`font-bold leading-[normal] text-white ${props.big ? "text-[23.6px]" : "text-base max-[429px]:text-sm sm:text-xl lg:text-[23.6px]"}`}>:</span>;
}

/** Black-box digits on the bar (Figma 546:2711), Medium weight; scales with the bar's width. */
function BarBox(props: { value: string; lg?: boolean }) {
  return (
    <span
      class={`flex items-center justify-center whitespace-nowrap rounded bg-black font-medium tabular-nums text-white ${
        props.lg
          ? "min-w-[34px] px-2 py-1 text-base leading-[17px] [@container(max-width:359px)]:min-w-[28px] [@container(max-width:359px)]:px-1.5 [@container(max-width:359px)]:text-sm"
          : "min-w-[16px] px-0.5 py-px text-[9px] leading-[13px] [@container(max-width:149px)]:min-w-[14px] [@container(max-width:121px)]:min-w-[12px] [@container(max-width:149px)]:px-px [@container(max-width:149px)]:text-[8px] [@container(max-width:121px)]:text-[7px] [@container(max-width:149px)]:leading-[12px] [@container(max-width:121px)]:leading-[10px] [@container(min-width:174px)]:min-w-[21px] [@container(min-width:174px)]:px-1 [@container(min-width:174px)]:text-[10px] [@container(min-width:174px)]:leading-[15px] [@container(min-width:232px)]:min-w-[27px] [@container(min-width:232px)]:px-1.5 [@container(min-width:232px)]:py-0.5 [@container(min-width:232px)]:text-xs [@container(min-width:232px)]:leading-[17px]"
      }`}
    >
      {props.value}
    </span>
  );
}

/** The day count in a black box, then "วัน" as plain white text at the colon's size. */
function BarDays(props: { value: string; lg?: boolean }) {
  return (
    <>
      <BarBox value={props.value} lg={props.lg} />
      <span
        class={`whitespace-nowrap font-medium text-white ${
          props.lg ? "mx-0.5 text-base [@container(max-width:359px)]:text-sm" : "mx-px text-[9px] [@container(max-width:149px)]:mx-0 [@container(max-width:149px)]:text-[8px] [@container(max-width:121px)]:text-[7px] [@container(min-width:174px)]:text-[10px] [@container(min-width:232px)]:mx-0.5 [@container(min-width:232px)]:text-xs"
        }`}
      >
        วัน
      </span>
    </>
  );
}

function BarColon(props: { lg?: boolean }) {
  return (
    <span
      class={`font-medium text-white ${props.lg ? "text-base [@container(max-width:359px)]:text-sm" : "text-[9px] [@container(max-width:149px)]:text-[8px] [@container(max-width:121px)]:text-[7px] [@container(min-width:174px)]:text-[10px] [@container(min-width:232px)]:text-xs"}`}
      aria-hidden="true"
    >
      :
    </span>
  );
}
