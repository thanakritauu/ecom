import { For } from "solid-js";
import { useLineCta, type LineCtaContent } from "~/lib/lineCta";
import { SOCIAL_LINKS } from "~/lib/siteInfo";
import lineIcon from "~/assets/icons/social-line-green.svg";
import defaultBanner from "~/assets/images/line/line-add-friend-banner.webp";

/**
 * ชำระเงินสำเร็จ's แอดไลน์ banner: one picture at the desktop banner ratio (3:1) at every width, the whole of it the link.
 * Any wording is part of the picture. No picture from Admin = the team's artwork. Also Admin's preview (/admin/content/line).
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
      <img src={props.content.image || defaultBanner} alt="" class="size-full object-cover" />
    </a>
  );
}

/** The pill's messages, taking turns. Short ones for phones, where the logo and the icons leave about 60px. */
const PILL_SHORT = ["แอดไลน์", "Charmiss", "ทักเลย"];
const PILL_LONG = ["แอดไลน์ Charmiss", "ทักถามสินค้าได้เลย"];

/**
 * The แอดไลน์ pill in the free space after the logo (below `lg`; from there the search bar fills it). It fits what each
 * width leaves: LINE's icon alone from 360px, the short words from 390px, icon and words from 425px, the long words from 480px.
 * The margins let it use the empty edge inside the search button, so the icons on the right never move.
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
      class="-ml-2 -mr-3.5 hidden h-11 shrink-0 items-center min-[360px]:flex min-[375px]:-ml-1 min-[375px]:-mr-3 min-[390px]:-ml-[7px] min-[390px]:-mr-4 min-[400px]:-ml-1 min-[480px]:mx-0 lg:hidden"
    >
      <span class="flex h-7 items-center gap-1 rounded-pill bg-white px-1 text-xs font-medium text-brand-pink min-[400px]:px-1.5 min-[425px]:pr-2 min-[480px]:pr-2.5" aria-hidden="true">
        <img src={lineIcon} alt="" class="size-5 shrink-0 min-[390px]:hidden min-[425px]:block" />
        <PillTexts texts={PILL_SHORT} class="hidden min-[390px]:grid min-[480px]:hidden" />
        <PillTexts texts={PILL_LONG} class="hidden min-[480px]:grid" />
      </span>
    </a>
  );
}

/** Seconds each message stays (its slide included). */
const PILL_SECONDS = 3;

/** All messages share one spot as wide as the longest, so the pill never changes size. */
function PillTexts(props: { texts: string[]; class: string }) {
  return (
    <span class={`overflow-hidden ${props.class}`}>
      <For each={props.texts}>
        {(text, i) => (
          <span
            class={`col-start-1 row-start-1 whitespace-nowrap text-center leading-7 ${props.texts.length === 3 ? "line-pill-text-3" : "line-pill-text-2"}`}
            classList={{ "opacity-0": i() > 0 }}
            // Negative: every message is already in its place in the round from the first paint, the first one showing.
            style={{ "animation-delay": `${(i() - props.texts.length) * PILL_SECONDS - 0.4}s` }}
          >
            {text}
          </span>
        )}
      </For>
    </span>
  );
}
