import { createSignal, onCleanup, onMount, type Accessor } from "solid-js";
import { currentLineHref, SOCIAL_LINKS } from "./siteInfo";

/**
 * The storefront's two "แอดไลน์" links (LINE Official Account): the banner on ชำระเงินสำเร็จ (picture, on/off) and the pill
 * after the header logo (words, on/off). Both open the same link.
 * Admin edits it at /admin/content/line; the storefront reads the same localStorage key live.
 */
export type LineCtaContent = {
  /** The banner. */
  enabled: boolean;
  /** The add-friend link. */
  link: string;
  /** 3:1, wording included (`LINE_BANNER_SIZE`). Empty = the default artwork. */
  image: string;
  pillEnabled: boolean;
  /** The pill's words, taking turns. An empty second one = the first stays. */
  pillTexts: [string, string];
  updatedAt?: string;
};

/** The widest words the pill can show, at its 12px medium text (measured for a 390px phone). "รับโปรก่อนใคร" just fits. */
export const LINE_PILL_TEXT_MAX_PX = 73;

/** The picture's size: 3:1, over 3x the largest it is shown at (528 x 176). */
export const LINE_BANNER_SIZE = { width: 1920, height: 640 } as const;

export const LINE_CTA_STORAGE_KEY = "charmiss:admin:line-cta";
/** Same-tab signal after Admin saves (the `storage` event only reaches other tabs). */
const LINE_CTA_CHANGED_EVENT = "charmiss:line-cta-changed";

export function buildDefaultLineCta(): LineCtaContent {
  return { enabled: true, link: SOCIAL_LINKS.line.href, image: "", pillEnabled: true, pillTexts: ["แอดไลน์ตอนนี้", "รับโปรก่อนใคร"] };
}

/** Keeps the default for anything missing. */
export function normalizeLineCta(raw: Partial<LineCtaContent> | undefined): LineCtaContent {
  const d = buildDefaultLineCta();
  return {
    enabled: raw?.enabled ?? d.enabled,
    link: currentLineHref(raw?.link || d.link),
    image: raw?.image ?? d.image,
    pillEnabled: raw?.pillEnabled ?? d.pillEnabled,
    pillTexts: [raw?.pillTexts?.[0] || d.pillTexts[0], raw?.pillTexts?.[1] ?? d.pillTexts[1]],
    updatedAt: raw?.updatedAt,
  };
}

/** Saved content (or the defaults). Safe on the server. */
export function readStoredLineCta(): LineCtaContent {
  if (typeof localStorage === "undefined") return buildDefaultLineCta();
  try {
    const raw = localStorage.getItem(LINE_CTA_STORAGE_KEY);
    return raw ? normalizeLineCta(JSON.parse(raw) as LineCtaContent) : buildDefaultLineCta();
  } catch {
    return buildDefaultLineCta();
  }
}

/** Throws when the browser's storage is full (a big picture), so Admin can say it wasn't saved. */
export function saveStoredLineCta(content: LineCtaContent) {
  localStorage.setItem(LINE_CTA_STORAGE_KEY, JSON.stringify(content));
  window.dispatchEvent(new Event(LINE_CTA_CHANGED_EVENT));
}

/** As Admin last saved it. SSR and the first client paint show nothing (undefined), so a banner or pill that is off never flashes in. */
export function useLineCta(): Accessor<LineCtaContent | undefined> {
  const [state, setState] = createSignal<LineCtaContent>();
  onMount(() => {
    const refresh = () => setState(readStoredLineCta());
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === LINE_CTA_STORAGE_KEY) refresh();
    };
    refresh();
    window.addEventListener("storage", onStorage);
    window.addEventListener(LINE_CTA_CHANGED_EVENT, refresh);
    onCleanup(() => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(LINE_CTA_CHANGED_EVENT, refresh);
    });
  });
  return state;
}
