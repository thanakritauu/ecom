import { Show } from "solid-js";
import starGold from "~/assets/icons/star-gold-4.svg";
import type { Product } from "~/lib/types";

type MetaSource = Pick<Product, "rating" | "soldCount" | "reviewCount" | "reviews">;

/** Stars show only when the product has a rating and at least one review. */
export const shownRating = (p: MetaSource): number | undefined =>
  p.rating && ((p.reviewCount ?? 0) > 0 || (p.reviews?.length ?? 0) > 0) ? p.rating : undefined;

/** "ขายแล้ว" shows only once something has sold. */
export const shownSold = (p: MetaSource): number | undefined => (p.soldCount && p.soldCount > 0 ? p.soldCount : undefined);

/**
 * Rating + sold-count row ("★ 4.9/5 ขายแล้ว 1,850 ชิ้น") on every Product Card.
 * Each half shows on its own data (stars need reviews, "ขายแล้ว" needs sales);
 * with neither the row isn't rendered (the card's CTA stays pinned to the bottom).
 * A card can be as narrow as ~150px, so this line never wraps (11px, tight gaps).
 */
export function ProductMeta(props: { product: MetaSource }) {
  const rating = () => shownRating(props.product);
  const sold = () => shownSold(props.product);
  return (
    <Show when={rating() || sold()}>
      <div class="flex min-w-0 items-center gap-1 whitespace-nowrap text-[11px] text-ink-gray">
        <Show when={rating()}>
          {(r) => (
            <span class="flex shrink-0 items-center gap-0.5">
              <img src={starGold} alt="" class="size-3 shrink-0" />
              {r().toFixed(1)}/5
            </span>
          )}
        </Show>
        <Show when={sold()}>{(n) => <span>ขายแล้ว {n().toLocaleString("th-TH")} ชิ้น</span>}</Show>
      </div>
    </Show>
  );
}
