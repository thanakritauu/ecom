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

/** A day or more left: "2 วัน" : hh : mm : ss. Under a day: hh : mm : ss. */
function slots(p: ReturnType<typeof splitDuration>): string[] {
  const hms = [pad(p.h), pad(p.m), pad(p.s)];
  return p.d > 0 ? [`${p.d} วัน`, ...hms] : hms;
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
 * Countdown: "N วัน" : HH : MM : SS from a day out, HH : MM : SS under a day. `full` is the Flash Sale section banner;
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
        class={`flex shrink-0 items-center ${lg ? "gap-1" : "gap-0.5 [@container(max-width:149px)]:gap-px"}`}
        role="timer"
        aria-live="off"
      >
        <Show when={props.label}>
          <span class="sr-only">{props.label}</span>
        </Show>
        <Index each={view()}>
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
        <Index each={view()}>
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

/** Plain white text on the bar (no black boxes), same size steps as the "สิ้นสุดใน" label. */
function BarBox(props: { value: string; lg?: boolean }) {
  return (
    <span
      class={`whitespace-nowrap font-medium tabular-nums text-white ${
        props.lg
          ? "text-base"
          : "text-[9px] [@container(min-width:170px)]:text-[10px] [@container(min-width:200px)]:text-xs"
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
