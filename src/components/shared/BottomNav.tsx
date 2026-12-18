import { Show } from "solid-js";
import { A } from "@solidjs/router";
import { HomeIcon, CartIcon, UserIcon } from "./icons";
import couponIcon from "~/assets/icons/nav/coupon.svg";
import { useCart } from "~/lib/cart";
import { useNavigationContent } from "~/lib/navigationContent";

/**
 * Global Responsive + Navigation Foundation §4 — one shared Bottom Nav,
 * mounted once from `Header.tsx` (gated by the same `!minimal` flag that
 * already hides PromoStrip/SearchBar/MobileMenu there for Checkout), so
 * every page that renders `<Header />` gets it "for free" instead of each
 * route wiring it in by hand. Tablet + Mobile only (`lg:hidden` — this
 * project's Desktop cutoff everywhere else); Desktop never mounts it at all
 * rather than hiding it, so it can't affect Desktop layout.
 *
 * "คูปอง" resolves through the *same* Navigation config Header's own
 * category row reads (`useNavigationContent`), its คูปอง item, and falls
 * back to `/coupons` if that item is ever hidden. Its icon is that menu's
 * own blue coupon artwork, not a line icon.
 */
export function BottomNav() {
  const cart = useCart();
  const navigation = useNavigationContent();
  // "คูปอง" opens the coupons page: the nav's คูปอง item (same Navigation config), so an Admin change to it follows.
  const couponHref = () => navigation.visibleTree().find((item) => item.id === "nav-104")?.href ?? "/coupons";

  const itemClass =
    "flex min-h-11 flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-ink-gray transition-colors duration-150 [&.active]:text-brand-pink";

  return (
    <nav
      aria-label="เมนูหลัก"
      class="fixed inset-x-0 bottom-0 z-40 flex min-h-16 items-stretch border-t border-surface-gray bg-white lg:hidden"
      style={{ "padding-bottom": "env(safe-area-inset-bottom)" }}
    >
      <A href="/" end class={itemClass}>
        <HomeIcon class="size-6" />
        <span class="text-xs font-medium">หน้าแรก</span>
      </A>
      <A href={couponHref()} class={itemClass}>
        {/* The artwork fills only the middle of its 64px box: drawn at 30px (in a 24px slot) so it reads the size of the line icons. */}
        <img src={couponIcon} alt="" aria-hidden="true" class="-my-[3px] size-[30px]" />
        <span class="text-xs font-medium">คูปอง</span>
      </A>
      <A href="/cart" class={itemClass}>
        {/* Fly-to-cart target on tablet / mobile (see ~/lib/flyToCart). */}
        <span class="relative" data-cart-target="bottom-nav">
          <CartIcon class="size-6" />
          <Show when={cart.badgeCount() > 0}>
            <span
              data-cart-badge
              class="absolute -right-2 -top-1.5 flex size-4 animate-badge-pop items-center justify-center rounded-pill bg-system-red text-[10px] font-medium text-white"
              aria-hidden="true"
            >
              {cart.badgeCount()}
            </span>
          </Show>
        </span>
        <span class="text-xs font-medium">ตะกร้า</span>
      </A>
      <A href="/account" class={itemClass}>
        <UserIcon class="size-6" />
        <span class="text-xs font-medium">โปรไฟล์</span>
      </A>
    </nav>
  );
}
