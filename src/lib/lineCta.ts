import { createSignal, onCleanup, onMount, type Accessor } from "solid-js";
import { currentLineHref, SOCIAL_LINKS } from "./siteInfo";

/**
 * The storefront's "แอดไลน์" banner (LINE Official Account) on ชำระเงินสำเร็จ: one picture, its link and on/off. The header's pill uses the same link.
 * Admin edits it at /admin/content/line; the storefront reads the same localStorage key live.
 */
export type LineCtaContent = {
  enabled: boolean;
  /** The add-friend link. */
  link: string;
  /** 3:1, wording included (`LINE_BANNER_SIZE`). Empty = a grey mockup with the size. */
  image: string;
  updatedAt?: string;
};

/** The picture's size: 3:1, over 3x the largest it is shown at (528 x 176). */
export const LINE_BANNER_SIZE = { width: 1920, height: 640 } as const;

export const LINE_CTA_STORAGE_KEY = "charmiss:admin:line-cta";
/** Same-tab signal after Admin saves (the `storage` event only reaches other tabs). */
const LINE_CTA_CHANGED_EVENT = "charmiss:line-cta-changed";

export function buildDefaultLineCta(): LineCtaContent {
  return { enabled: true, link: SOCIAL_LINKS.line.href, image: "" };
}

/** Keeps the default for anything missing. */
export function normalizeLineCta(raw: Partial<LineCtaContent> | undefined): LineCtaContent {
  const d = buildDefaultLineCta();
  return { enabled: raw?.enabled ?? d.enabled, link: currentLineHref(raw?.link || d.link), image: raw?.image ?? d.image, updatedAt: raw?.updatedAt };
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

/** As Admin last saved it. SSR and the first client paint show nothing (undefined), so a banner that is off never flashes in. */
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
