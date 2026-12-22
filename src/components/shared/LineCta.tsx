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

/** The pill's two messages, taking turns at every width that has room for words. */
const PILL_TEXTS = ["แอดไลน์ตอนนี้", "รับโปรก่อนใคร"];

/**
 * The แอดไลน์ pill in the free space after the logo (below `lg`; from there the search bar fills it). It fits what each
 * width leaves: LINE's icon alone from 360px, the words from 384px, icon and words from 428px.
 * The margins let it use the empty edge inside the search button, so the icons on the right never move; from 384 to
 * 401px `Header` also moves the logo 10px left to make room.
 * 10px words: "รับโปรก่อนใคร" at 12px is too wide for the 384 to 401px phones.
 * The icon is 16px next to the words and 20px alone.
 * `roomy`: the `minimal` header (Checkout, ชำระเงินสำเร็จ) has no menu or search button, so the words fit at every width and the icon from 360px.
 */
export function LinePill(props: { roomy?: boolean }) {
  const line = useLineCta();
  return (
    <a
      href={line()?.link ?? SOCIAL_LINKS.line.href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="เพิ่มเพื่อน LINE Charmiss"
      data-line-pill
      class={`relative h-11 shrink-0 items-center lg:hidden ${
        props.roomy
          ? "flex"
          : "-ml-2 -mr-3.5 hidden min-[360px]:flex min-[375px]:-ml-1 min-[375px]:-mr-3 min-[384px]:-ml-2 min-[384px]:-mr-5 min-[402px]:-ml-1.5 min-[480px]:mx-0"
      }`}
    >
      <span
        class={`flex h-7 items-center gap-1 rounded-pill bg-white text-[10px] font-medium text-brand-pink ${
          props.roomy ? "px-2 min-[360px]:pr-3" : "px-1 min-[384px]:px-[3px] min-[390px]:px-1.5 min-[428px]:pl-2 min-[428px]:pr-2.5 min-[480px]:pr-3"
        }`}
        aria-hidden="true"
      >
        <img src={lineIcon} alt="" class={`shrink-0 ${props.roomy ? "hidden size-4 min-[360px]:block" : "size-5 min-[384px]:hidden min-[428px]:block min-[428px]:size-4"}`} />
        <PillTexts class={props.roomy ? "grid" : "hidden min-[384px]:grid"} />
      </span>
    </a>
  );
}

/** Seconds each message stays (its slide included). */
const PILL_SECONDS = 3;

/** Both messages share one spot as wide as the longer one, so the pill never changes size. */
function PillTexts(props: { class: string }) {
  return (
    <span class={`overflow-hidden ${props.class}`}>
      <For each={PILL_TEXTS}>
        {(text, i) => (
          <span
            class="line-pill-text col-start-1 row-start-1 whitespace-nowrap text-center leading-7"
            classList={{ "opacity-0": i() > 0 }}
            // Negative: every message is already in its place in the round from the first paint, the first one showing.
            style={{ "animation-delay": `${(i() - PILL_TEXTS.length) * PILL_SECONDS - 0.4}s` }}
          >
            {text}
          </span>
        )}
      </For>
    </span>
  );
}
