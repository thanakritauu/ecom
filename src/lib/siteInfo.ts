/**
 * Company contact details + the help/about/legal page list — one source for
 * the Footer (contact block, sitemap columns) and the info pages' own
 * sidebar/contact cards, so the address or a page title is never typed twice.
 */
export const CONTACT = {
  address: "188/49 โครงการ DRAGON TOWN อาคาร C14 ถนนจรัสเมือง แขวงวังใหม่ เขตปทุมวัน กรุงเทพมหานคร 10330",
  phoneLabel: "(+66) 61 172 7257",
  phoneHref: "tel:+66611727257",
  email: "hello@charmiss.co",
  hours: "จันทร์ - ศุกร์: 09:00 - 18:00 น.",
  lineId: "@576hvccn",
} as const;

/** Official profiles — LINE first (Footer order). External links: open in a new tab. */
export const SOCIAL_LINKS = {
  // The add-friend link: phones open the LINE app, desktop shows the QR to scan.
  line: { label: "LINE", href: "https://line.me/R/ti/p/@576hvccn" },
  instagram: { label: "Instagram", href: "https://www.instagram.com/charmiss.cosmetics/" },
  tiktok: { label: "TikTok", href: "https://www.tiktok.com/@charmiss_official" },
  facebook: { label: "Facebook", href: "https://www.facebook.com/Charmiss" },
  youtube: { label: "YouTube", href: "https://www.youtube.com/@charmisscosmetics" },
} as const;

/** The LINE link used before the real account's was known (it opened nothing): saves that still hold it get the real one. */
export const currentLineHref = (href: string) => (href === "https://page.line.me/charmiss?openQrModal=true" ? SOCIAL_LINKS.line.href : href);

export type InfoPageLink = { label: string; href: string };

export const INFO_PAGES = {
  tracking: { label: "ติดตามคำสั่งซื้อ", href: "/tracking" },
  howToOrder: { label: "วิธีสั่งซื้อ", href: "/help/how-to-order" },
  shipping: { label: "เงื่อนไขการจัดส่ง", href: "/help/shipping" },
  faq: { label: "คำถามที่พบบ่อย", href: "/help/faq" },
  contact: { label: "ติดต่อเรา", href: "/about/contact" },
  about: { label: "เกี่ยวกับเรา", href: "/about" },
  returnPolicy: { label: "นโยบายคืนสินค้า", href: "/about/return-policy" },
  careers: { label: "ร่วมงานกับเรา", href: "/about/careers" },
  terms: { label: "เงื่อนไขการใช้งาน", href: "/legal/terms" },
  privacy: { label: "นโยบายความเป็นส่วนตัว", href: "/legal/privacy" },
} satisfies Record<string, InfoPageLink>;

/**
 * The shipping terms + return policy a customer accepts at Checkout (`TermsConsent`). Bump `version` whenever
 * either page's wording changes, so each order records which text was agreed to.
 */
export const CHECKOUT_TERMS = { version: "2026-09-01", label: "ฉบับ 1 ก.ย. 2569" } as const;

/** Sidebar groups on the info pages — same grouping as the Footer's columns, plus the legal pair from the Footer's bottom row. */
export const INFO_PAGE_GROUPS: { title: string; links: InfoPageLink[] }[] = [
  { title: "ช่วยเหลือ", links: [INFO_PAGES.tracking, INFO_PAGES.howToOrder, INFO_PAGES.shipping, INFO_PAGES.returnPolicy, INFO_PAGES.faq] },
  { title: "เกี่ยวกับ Charmiss", links: [INFO_PAGES.about, INFO_PAGES.contact, INFO_PAGES.careers] },
  { title: "ข้อกำหนด", links: [INFO_PAGES.terms, INFO_PAGES.privacy] },
];
