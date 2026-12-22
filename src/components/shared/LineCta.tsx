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
 * width leaves: LINE's icon alone from 360px, the words from 384px, icon and words from 428px.
 * The margins let it use the empty edge inside the search button, so the icons on the right never move; from 384 to
 * 401px `Header` also moves the logo 10px left to make room.
 * 10px words: "รับโปรก่อนใคร" at 12px is too wide for the 384 to 401px phones.
 * The icon is 16px next to the words and 20px alone.
 * The same on every page, Checkout and ชำระเงินสำเร็จ included. Words and on/off come from Admin (/admin/content/line).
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
          class="relative h-11 shrink-0 items-center lg:hidden -ml-2 -mr-3.5 hidden min-[360px]:flex min-[375px]:-ml-1 min-[375px]:-mr-3 min-[384px]:-ml-2 min-[384px]:-mr-5 min-[402px]:-ml-1.5 min-[480px]:mx-0"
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
      class="flex h-7 items-center gap-1 rounded-pill bg-white text-[10px] font-medium text-brand-pink px-1 min-[384px]:px-[3px] min-[390px]:px-1.5 min-[428px]:pl-2 min-[428px]:pr-2.5 min-[480px]:pr-3"
      aria-hidden="true"
    >
      <img src={lineIcon} alt="" class="shrink-0 size-5 min-[384px]:hidden min-[428px]:block min-[428px]:size-4" />
      <PillTexts texts={props.texts.map((t) => t.trim()).filter(Boolean)} class="hidden min-[384px]:grid" />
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
