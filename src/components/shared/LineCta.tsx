import { Index, Show } from "solid-js";
import { useLineCta, type LineCtaContent } from "~/lib/lineCta";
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

/**
 * The แอดไลน์ pill in the free space after the logo (below `lg`; from there the search bar fills it). It fits what each
 * width leaves: LINE's icon alone, the words from 360px (11px, then 12px from 375px), icon and words from 390px.
 * The margins let it use the empty edge inside the search button, so the icons on the right never move.
 * The same on every page, ชำระเงินสำเร็จ included; Checkout has none (Header's `noLinePill`). Words and on/off come from Admin (/admin/content/line).
 */
export function LinePill() {
  const line = useLineCta();
  return (
    <Show when={line()?.pillEnabled && line()}>
      {(content) => (
        <a
          href={content().link}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="เพิ่มเพื่อน LINE Charmiss"
          data-line-pill
          class="relative -ml-1 -mr-3 flex h-11 shrink-0 items-center min-[360px]:-ml-1.5 min-[360px]:-mr-4 min-[375px]:-ml-1 min-[375px]:-mr-3 min-[390px]:-ml-1.5 min-[390px]:-mr-4 min-[402px]:-ml-0.5 min-[402px]:-mr-3 min-[428px]:mx-0 lg:hidden"
        >
          <LinePillBody texts={content().pillTexts} />
        </a>
      )}
    </Show>
  );
}

/** The white pill itself. Also Admin's preview (/admin/content/line). */
export function LinePillBody(props: { texts: string[] }) {
  return (
    <span
      class="flex h-7 items-center gap-1 rounded-pill bg-white px-1 text-[11px] font-medium text-brand-pink min-[360px]:px-1.5 min-[375px]:px-2 min-[375px]:text-xs min-[390px]:pl-1.5 min-[402px]:pl-2 min-[402px]:pr-2.5"
      aria-hidden="true"
    >
      <img src={lineIcon} alt="" class="size-5 shrink-0 min-[360px]:hidden min-[390px]:block min-[390px]:size-[18px]" />
      <PillTexts texts={props.texts.map((t) => t.trim()).filter(Boolean)} class="hidden min-[360px]:grid" />
    </span>
  );
}

/** Seconds each message stays (its slide included). */
const PILL_SECONDS = 3;

/** Both messages share one spot as wide as the longer one, so the pill never changes size. A single message stays still. */
function PillTexts(props: { texts: string[]; class: string }) {
  return (
    <span class={`overflow-hidden ${props.class}`}>
      {/* Index: typing in Admin keeps each message's place in the round, so the two never overlap. */}
      <Index each={props.texts}>
        {(text, i) => (
          <span
            class="col-start-1 row-start-1 whitespace-nowrap text-center leading-7"
            classList={{ "line-pill-text": props.texts.length > 1, "opacity-0": i > 0 }}
            // Negative: every message is already in its place in the round from the first paint, the first one showing.
            style={{ "animation-delay": `${(i - props.texts.length) * PILL_SECONDS - 0.4}s` }}
          >
            {text()}
          </span>
        )}
      </Index>
    </span>
  );
}
