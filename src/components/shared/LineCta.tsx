import { For, Show } from "solid-js";
import { LINE_BANNER_SIZE, useLineCta, type LineCtaContent } from "~/lib/lineCta";
import { SOCIAL_LINKS } from "~/lib/siteInfo";
import lineIcon from "~/assets/icons/social-line-green.svg";

/**
 * ชำระเงินสำเร็จ's แอดไลน์ banner: one picture at the desktop banner ratio (3:1) at every width, the whole of it the link.
 * Any wording is part of the picture. No picture yet = a grey mockup with the size to make. Also Admin's preview (/admin/content/line).
 */
export function LineBanner(props: { content: LineCtaContent }) {
  return (
    <a
      href={props.content.link}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="เพิ่มเพื่อน LINE Charmiss"
      class="block aspect-[3/1] w-full overflow-hidden rounded-media bg-surface-gray"
    >
      <Show
        when={props.content.image}
        fallback={
          <span class="flex size-full flex-col items-center justify-center text-center leading-[1.75] text-ink-gray">
            <span class="text-base font-semibold">แบนเนอร์เพิ่มเพื่อน LINE</span>
            <span class="text-sm">
              {LINE_BANNER_SIZE.width} x {LINE_BANNER_SIZE.height} px (3:1)
            </span>
          </span>
        }
      >
        <img src={props.content.image} alt="" class="size-full object-cover" />
      </Show>
    </a>
  );
}

/** Two messages take turns in the pill. `short`: phones, where the logo and the icons leave about 60px. */
const PILL_LINES = [
  { short: "แอดไลน์", long: "แอดไลน์ Charmiss" },
  { short: "ทักเลย", long: "ทักถามสินค้าได้เลย" },
];

/**
 * The แอดไลน์ pill in the free space after the logo (below `lg`; from there the search bar fills it). It fits what each
 * width leaves: LINE's icon alone from 360px, the short words from 380px, icon and words from 420px, the long words from 480px.
 */
export function LinePill() {
  const line = useLineCta();
  return (
    <a
      href={line()?.link ?? SOCIAL_LINKS.line.href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="เพิ่มเพื่อน LINE Charmiss"
      data-line-pill
      class="-ml-2 -mr-3.5 hidden h-11 shrink-0 items-center min-[360px]:flex min-[375px]:-ml-1 min-[375px]:-mr-3 min-[420px]:mx-0 lg:hidden"
    >
      <span class="flex h-7 items-center gap-1 rounded-pill bg-white px-1 text-xs font-medium text-brand-pink min-[380px]:px-1.5 min-[420px]:pr-2.5" aria-hidden="true">
        <img src={lineIcon} alt="" class="size-5 shrink-0 min-[380px]:hidden min-[420px]:block" />
        <span class="hidden overflow-hidden min-[380px]:grid">
          <For each={PILL_LINES}>
            {(l) => (
              <span class="line-pill-text col-start-1 row-start-1 whitespace-nowrap text-center leading-7">
                <span class="min-[480px]:hidden">{l.short}</span>
                <span class="hidden min-[480px]:inline">{l.long}</span>
              </span>
            )}
          </For>
        </span>
      </span>
    </a>
  );
}
