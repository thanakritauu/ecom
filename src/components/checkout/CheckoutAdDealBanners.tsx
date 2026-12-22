import { createEffect, createMemo, createSignal, For, on, Show } from "solid-js";
import { AdDealBanner, type AdDealCartState } from "~/components/shared/CartPromoBanners";

/**
 * Checkout's ads deal cards: the cart's own card (`AdDealBanner`) on top of the form. Once time is up and the shopper
 * has closed the "time's up" popup (`AdDealExpiredSheet`), the card fades out, its space closes, and it stays gone.
 */
export function CheckoutAdDealBanners(props: { deals: AdDealCartState[] }) {
  // By id, not by object: the deals are rebuilt on every refresh, which would redraw a card in the middle of its fade.
  const ids = createMemo(() => props.deals.map((d) => d.id));
  return <For each={ids()}>{(id) => <FadingBanner deal={props.deals.find((d) => d.id === id)} />}</For>;
}

function FadingBanner(props: { deal: AdDealCartState | undefined }) {
  const over = createMemo(() => !!props.deal && !props.deal.live && props.deal.expiryNoticeSeen);
  // Already over when Checkout opens (the popup was closed on an earlier visit): never shown.
  const [gone, setGone] = createSignal(over());
  let el: HTMLDivElement | undefined;

  createEffect(
    on(
      over,
      (isOver) => {
        if (!isOver) return setGone(false);
        if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setGone(true);
        const height = `${el.offsetHeight}px`;
        // The form's gap under the card closes with it, so nothing jumps when it leaves the page.
        const gap = el.parentElement ? getComputedStyle(el.parentElement).rowGap : "0px";
        el.style.overflow = "hidden";
        el.animate(
          [
            { opacity: 1, height, marginBottom: "0px", easing: "ease-out" },
            { opacity: 0, height, marginBottom: "0px", offset: 0.65, easing: "ease-in-out" },
            { opacity: 0, height: "0px", marginBottom: `-${gap}` },
          ],
          { duration: 900, delay: 150, fill: "both" },
        ).finished.then(
          () => over() && setGone(true),
          () => {},
        );
      },
      { defer: true },
    ),
  );

  return (
    <Show when={!gone() && props.deal}>
      {(deal) => (
        <div ref={el}>
          <AdDealBanner deal={deal()} />
        </div>
      )}
    </Show>
  );
}
