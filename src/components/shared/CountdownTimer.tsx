import { createSignal, Index, onCleanup, onMount, Show } from "solid-js";
import { isServer } from "solid-js/web";

function splitDuration(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return {
    d: Math.floor(total / 86400),
    h: Math.floor((total % 86400) / 3600),
    m: Math.floor((total % 3600) / 60),
    s: total % 60,
  };
}

/** A day or more left: "2 วัน" then hh : mm : ss (no colon after the days). Under a day: hh : mm : ss. */
function slots(p: ReturnType<typeof splitDuration>): { days?: string; hms: string[] } {
  return { days: p.d > 0 ? `${p.d} วัน` : undefined, hms: [pad(p.h), pad(p.m), pad(p.s)] };
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * The one client-ticking countdown implementation — every Flash Sale timer
 * (section banner, Product Card overlay, PDP gallery overlay) reads from
 * this. Clamps at 00:00:00 once `endsAt` passes (the existing expired
 * behavior); callers decide whether to keep showing it.
 */
export function createCountdown(endsAt: () => number) {
  const [now, setNow] = createSignal(Date.now());
  onMount(() => {
    if (isServer) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    onCleanup(() => clearInterval(id));
  });
  return () => splitDuration(endsAt() - now());
}

/**
 * Countdown: "N วัน" HH : MM : SS from a day out, HH : MM : SS under a day. `full` is the Flash Sale section banner;
 * `bar` / `bar-lg` are the black-box digits inside `FlashSaleBar` (Figma
 * 546:2711 — Product Card and PDP respectively). `bar` scales with the
 * FlashSaleBar's container width (Figma size from 200px up).
 */
export function CountdownTimer(props: { endsAt: number; size?: "full" | "bar" | "bar-lg"; label?: string }) {
  const parts = createCountdown(() => props.endsAt);
  const view = () => slots(parts());
  const size = props.size ?? "full";

  if (size !== "full") {
    const lg = size === "bar-lg";
    return (
      <div
        class={`flex shrink-0 items-center ${lg ? "gap-1" : "gap-0.5 [@container(max-width:149px)]:gap-px [@container(min-width:200px)]:gap-1"}`}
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
      <div class="flex items-center gap-1 sm:gap-1.5 lg:gap-[7px]">
        <Show when={view().days}>
          {(days) => (
            <span class="mr-1 whitespace-nowrap text-lg font-bold leading-[normal] text-white sm:mr-1.5 sm:text-[22px] lg:text-[26px]">{days()}</span>
          )}
        </Show>
        <Index each={view().hms}>
          {(value, i) => (
            <>
              <Show when={i > 0}>
                <Colon />
              </Show>
              <TimeBox value={value()} />
            </>
          )}
        </Index>
      </div>
    </div>
  );
}

/** Figma 124:6410 — black box, 43px tall, 12px × 6px padding, 8.7px radius, 23.6px Bold digits. */
function TimeBox(props: { value: string }) {
  return (
    <div class="flex h-8 items-center justify-center whitespace-nowrap rounded-md bg-black px-2 text-base font-bold tabular-nums leading-[normal] text-white sm:h-9 sm:rounded-lg sm:px-2.5 sm:text-xl lg:h-[43px] lg:rounded-[8.7px] lg:px-3 lg:text-[23.6px]">
      {props.value}
    </div>
  );
}

function Colon() {
  return <span class="text-base font-bold leading-[normal] text-white sm:text-xl lg:text-[23.6px]">:</span>;
}

/** Black-box digits on the bar (Figma 546:2711), Medium weight; scales with the bar's width. */
function BarBox(props: { value: string; lg?: boolean }) {
  return (
    <span
      class={`flex items-center justify-center whitespace-nowrap rounded bg-black font-medium tabular-nums text-white ${
        props.lg
          ? "min-w-[34px] px-2 py-1 text-base leading-[17px]"
          : "min-w-[16px] px-0.5 py-px text-[9px] leading-[13px] [@container(min-width:170px)]:min-w-[21px] [@container(min-width:170px)]:px-1 [@container(min-width:170px)]:text-[10px] [@container(min-width:170px)]:leading-[15px] [@container(min-width:200px)]:min-w-[27px] [@container(min-width:200px)]:px-1.5 [@container(min-width:200px)]:py-0.5 [@container(min-width:200px)]:text-xs [@container(min-width:200px)]:leading-[17px]"
      }`}
    >
      {props.value}
    </span>
  );
}

/** "2 วัน" as plain white text before the boxes, same size as the "สิ้นสุดใน" label. */
function BarDays(props: { value: string; lg?: boolean }) {
  return (
    <span
      class={`whitespace-nowrap font-medium text-white ${
        props.lg ? "mr-1 text-base" : "mr-0.5 text-[9px] [@container(min-width:170px)]:text-[10px] [@container(min-width:200px)]:text-xs"
      }`}
    >
      {props.value}
    </span>
  );
}

function BarColon(props: { lg?: boolean }) {
  return (
    <span
      class={`font-medium text-white ${props.lg ? "text-base" : "text-[9px] [@container(min-width:170px)]:text-[10px] [@container(min-width:200px)]:text-xs"}`}
      aria-hidden="true"
    >
      :
    </span>
  );
}
