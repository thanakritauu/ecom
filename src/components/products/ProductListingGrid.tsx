import { createEffect, For, on, onCleanup, onMount, Show } from "solid-js";
import type { Product } from "~/lib/types";
import { ProductCard } from "../shared/ProductCard";
import { ProductCardSkeleton } from "./ProductCardSkeleton";
import { Button } from "../shared/Button";
import { EmptyState } from "../shared/EmptyState";
import { SearchIcon, CartIcon } from "../shared/icons";
import type { ListingView } from "./ProductListingToolbar";

export function ProductListingGrid(props: {
  products: Product[];
  view: ListingView;
  status: "idle" | "loading" | "error";
  hasActiveFilters: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  onRetry: () => void;
  onClearFilters: () => void;
  /**
   * Defaults to `false` — All Products' own grid caps at 3 columns because a
   * 280px Filter Sidebar shares the row with it. Category Listing pages have
   * no sidebar and use the full Container width, so they opt into `true` to
   * reach 5 columns at desktop — the exact same 2→3→4→5 breakpoint set
   * `HomepageSections.tsx`'s full-width "Product Grid" section already
   * established, not a new one invented here.
   */
  fullWidth?: boolean;
  /** Flash Sale cards (countdown + stock bar) — the Flash Sale menu page only. */
  flashSale?: boolean;
  /** The typed search, when the listing is search results — the empty state then talks about the search, not filters. */
  searchQuery?: string;
  /** Empty state title for a fixed product set (a category, a Promotion page) — defaults to a generic one. */
  emptyTitle?: string;
}) {
  /**
   * User-test feedback (Global Responsive pass) — Tablet must stay at 2
   * columns like Mobile, not jump to 3 early; the old `sm:`/`md:` triggers
   * (640/768px) sat inside the Tablet band itself. Moving that first step to
   * `lg:` (1024px, this project's Desktop cutoff) is the only change — every
   * column count from `lg:` up is untouched, so Desktop looks exactly as it
   * did before.
   */
  const gridClass = () =>
    props.view === "list"
      ? "grid grid-cols-1 gap-4"
      : props.fullWidth
        ? "grid grid-cols-2 gap-4 lg:grid-cols-4 lg:gap-5 xl:grid-cols-5 xl:gap-6"
        : "grid grid-cols-2 gap-4 lg:grid-cols-3 lg:gap-5 xl:grid-cols-4"; // beside the filter sidebar: 4 across from 1280px

  /*
   * No "load more" button: scrolling to the end loads the next page by itself, until every product is in.
   * Any new filter / sort starts from the first page again.
   */
  // A scroll check, not an IntersectionObserver: a fast flick to the Footer jumps right past the
  // trigger point, and "reached or already passed it" still has to load.
  let sentinel: HTMLDivElement | undefined;
  const watchSentinel = (el: HTMLDivElement) => (sentinel = el);
  const maybeLoad = () => {
    if (!sentinel?.isConnected || props.loadingMore || !props.hasMore) return;
    if (sentinel.getBoundingClientRect().top < window.innerHeight + 600) props.onLoadMore();
  };
  let frame = 0;
  const onScroll = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(maybeLoad);
  };
  // Browser only (onMount never runs during server rendering, and neither does its cleanup).
  onMount(() => {
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    onCleanup(() => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    });
  });
  // After a page lands the shopper may still be at the end (short page, tall screen, a flick): check again.
  createEffect(on(() => props.loadingMore, (loading, was) => !loading && was && onScroll(), { defer: true }));

  return (
    <div class="flex w-full flex-col items-center gap-6">
      <Show
        when={props.status !== "error"}
        fallback={
          <div class="flex w-full flex-col items-center gap-4 py-20 text-center">
            <p class="text-ink-gray">ไม่สามารถโหลดสินค้าได้</p>
            <Button type="button" variant="primary" onClick={props.onRetry}>
              ลองอีกครั้ง
            </Button>
          </div>
        }
      >
        <Show
          when={props.status === "loading"}
          fallback={
            <Show
              when={props.products.length > 0}
              fallback={
                <Show
                  when={props.searchQuery?.trim()}
                  fallback={
                    <Show
                      when={props.hasActiveFilters}
                      fallback={
                        <EmptyState
                          icon={CartIcon}
                          title={props.emptyTitle ?? "ยังไม่มีสินค้าในหน้านี้"}
                          description="ระหว่างนี้เลือกดูสินค้าอื่นของ Charmiss ได้เลย"
                          action={{ label: "ดูสินค้าทั้งหมด", href: "/products" }}
                        />
                      }
                    >
                      <EmptyState
                        icon={SearchIcon}
                        title="ไม่พบสินค้าที่ตรงกับตัวกรอง"
                        description="ลองเลือกตัวกรองอื่น หรือล้างตัวกรองเพื่อดูสินค้าทั้งหมด"
                        action={{ label: "ล้างตัวกรอง", onClick: props.onClearFilters, variant: "outline" }}
                      />
                    </Show>
                  }
                >
                  {(q) => (
                    <EmptyState
                      icon={SearchIcon}
                      title={`ไม่พบสินค้าที่ตรงกับ "${q()}"`}
                      description="ลองค้นหาด้วยชื่อสินค้าหรือคำอื่น"
                      action={{ label: "ดูสินค้าทั้งหมด", onClick: props.onClearFilters, variant: "outline" }}
                    />
                  )}
                </Show>
              }
            >
              <div class={`w-full ${gridClass()}`}>
                <For each={props.products}>{(product) => <ProductCard product={product} variant={props.view} flashSale={props.flashSale} />}</For>
              </div>
            </Show>
          }
        >
          <div class={`w-full ${gridClass()}`}>
            <For each={Array.from({ length: 9 })}>{() => <ProductCardSkeleton variant={props.view} />}</For>
          </div>
        </Show>
      </Show>

      <Show when={props.status === "idle" && props.products.length > 0 && props.hasMore}>
        {/* Reaching this (600px early, or scrolling past it) loads the next page by itself; a spinner while it comes in. */}
        <div ref={watchSentinel} class="flex min-h-11 items-center justify-center" role="status" aria-live="polite">
          <Show when={props.loadingMore}>
            <span class="loading loading-spinner loading-md text-brand-pink" aria-hidden="true" />
            <span class="sr-only">กำลังโหลดสินค้าเพิ่มเติม</span>
          </Show>
        </div>
      </Show>
    </div>
  );
}
