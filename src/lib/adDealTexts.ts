/**
 * Every text of an ads deal page (หน้าแคมเปญ's "คูปองนับเวลา (แอด)" and "สินค้าดีลแอด" sections), editable in the
 * page builder. An empty field uses its default below. `{นาที}` and `{จำนวน}` are filled in from the campaign, so a
 * text never disagrees with what is set in แฟลชเซล.
 */

/** The moments a shopper can see the page at (also what the builder can preview). */
export type AdDealState = "collect" | "collected" | "missed" | "over" | "ended";

export const AD_DEAL_STATES: { value: AdDealState; label: string }[] = [
  { value: "collect", label: "กำลังนับเวลา ยังไม่เก็บคูปอง" },
  { value: "collected", label: "เก็บคูปองแล้ว" },
  { value: "missed", label: "หมดเวลา ไม่ได้เก็บคูปอง" },
  { value: "over", label: "หมดเวลา หลังเก็บคูปองแล้ว" },
  { value: "ended", label: "ดีลสิ้นสุด (ปิดแฟลชเซล)" },
];

type AdTextField = {
  key: string;
  label: string;
  fallback: string;
  /** Longest text that still fits its place. */
  max: number;
  /** The moment this text shows at: the builder previews it while the field is being edited. */
  state?: AdDealState;
  /** Tokens this text can use. */
  tokens?: ("{นาที}" | "{จำนวน}")[];
};
export type AdTextGroup = { title: string; note?: string; fields: AdTextField[] };

export const AD_COUPON_TEXT_GROUPS = [
  {
    title: "หัวข้อ",
    fields: [
      { key: "heading", label: "หัวข้อ", fallback: "{นาที} นาที ดีลเดือด", max: 30, tokens: ["{นาที}"] },
      { key: "subheading", label: "ข้อความรอง", fallback: "เก็บไว ซื้อไว ลดหนัก!", max: 30, tokens: ["{นาที}"] },
    ],
  },
  {
    title: "ข้อความเหนือเวลา",
    fields: [
      { key: "timerCollect", label: "ก่อนเก็บคูปอง", fallback: "รีบเก็บคูปอง ก่อนหมดเวลา", max: 40, state: "collect", tokens: ["{นาที}"] },
      { key: "timerCollected", label: "เก็บคูปองแล้ว", fallback: "ดีลราคาพิเศษเหลือเวลาอีก", max: 40, state: "collected", tokens: ["{นาที}"] },
      { key: "timerMissed", label: "หมดเวลา ไม่ได้เก็บคูปอง", fallback: "หมดเวลาเก็บคูปองแล้ว", max: 40, state: "missed" },
      { key: "timerOver", label: "หมดเวลา หลังเก็บคูปองแล้ว", fallback: "คูปองหมดอายุแล้ว", max: 40, state: "over" },
      { key: "timerEnded", label: "ดีลสิ้นสุด", fallback: "ดีลนี้สิ้นสุดแล้ว", max: 40, state: "ended" },
    ],
  },
  {
    title: "ข้อความบนคูปอง",
    note: "ส่วนลด ขั้นต่ำ และรูป แก้ที่ตัวคูปอง",
    fields: [
      { key: "ticketCollect", label: "ปุ่มก่อนเก็บ", fallback: "เก็บ", max: 10, state: "collect" },
      { key: "ticketUse", label: "ปุ่มหลังเก็บ", fallback: "ใช้คูปอง", max: 10, state: "collected" },
      { key: "ticketCountdown", label: "หน้าเวลานับถอยหลัง", fallback: "หมดอายุใน", max: 14, state: "collect" },
      { key: "ticketMissed", label: "หมดเวลา ยังไม่ได้เก็บ", fallback: "หมดเวลาเก็บ", max: 18, state: "missed" },
      { key: "ticketExpired", label: "หมดเวลา เก็บแล้ว", fallback: "หมดอายุแล้ว", max: 18, state: "over" },
      { key: "terms", label: "เงื่อนไขในรายละเอียดคูปอง", fallback: "ใช้ได้ภายใน {นาที} นาทีนับจากเปิดหน้านี้ครั้งแรก รวมเวลาเก็บคูปองและชำระเงิน หมดเวลาแล้วใช้ไม่ได้", max: 160, tokens: ["{นาที}"] },
    ],
  },
  {
    title: "ปุ่มใต้คูปอง",
    fields: [
      { key: "collectAll", label: "เก็บทั้งหมด (ใช้ที่แถบล่างจอด้วย)", fallback: "เก็บคูปองทั้งหมด ({จำนวน})", max: 30, state: "collect", tokens: ["{จำนวน}"] },
      { key: "toDeals", label: "เก็บครบแล้ว", fallback: "เลือกสินค้าราคาพิเศษ", max: 30, state: "collected" },
      { key: "toProducts", label: "หมดเวลาหรือดีลสิ้นสุด", fallback: "ดูสินค้าทั้งหมด", max: 30, state: "missed" },
    ],
  },
  {
    title: "แถบล่างจอ",
    note: "แสดงเมื่อเลื่อนผ่านคูปองระหว่างนับเวลา ดูได้จากปุ่มดูตัวอย่าง",
    fields: [
      { key: "barCollect", label: "หน้าเวลา ก่อนเก็บคูปอง", fallback: "เหลือเวลาอีก", max: 26, state: "collect" },
      { key: "barCollected", label: "หน้าเวลา เก็บคูปองแล้ว", fallback: "ดีลราคาพิเศษเหลือเวลาอีก", max: 26, state: "collected" },
      { key: "barProducts", label: "ปุ่มเมื่อตะกร้าว่าง", fallback: "เลือกสินค้าเลย", max: 24, state: "collected" },
      { key: "barCheckout", label: "ปุ่มเมื่อมีสินค้าในตะกร้า", fallback: "ชำระเงิน", max: 24, state: "collected" },
    ],
  },
  {
    title: "ข้อความแจ้งเตือน",
    note: "ขึ้นหลังกดเก็บคูปอง",
    fields: [
      { key: "toastOne", label: "เก็บ 1 ใบ", fallback: "เก็บคูปองสำเร็จ", max: 40 },
      { key: "toastMany", label: "เก็บหลายใบ", fallback: "เก็บคูปองแล้ว {จำนวน} ใบ", max: 40, tokens: ["{จำนวน}"] },
      { key: "toastHint", label: "บรรทัดที่สอง", fallback: "รีบเลือกสินค้าและชำระเงินก่อนหมดเวลา", max: 60, tokens: ["{นาที}"] },
      { key: "toastMissed", label: "กดเก็บหลังหมดเวลา", fallback: "หมดเวลาเก็บคูปองแล้ว", max: 40 },
    ],
  },
] as const satisfies readonly AdTextGroup[];

export const AD_PRODUCT_TEXT_GROUPS = [
  {
    title: "ระหว่างนับเวลา",
    fields: [
      { key: "productsHeading", label: "หัวข้อ", fallback: "กดซื้อให้ไว ลด 2 ต่อ", max: 40, state: "collect", tokens: ["{นาที}"] },
      { key: "productsNote", label: "ข้อความรอง", fallback: "สินค้าราคาพิเศษ ใช้คู่กับคูปองได้ รีบช้อปก่อนหมดเวลา", max: 90, state: "collect", tokens: ["{นาที}"] },
    ],
  },
  {
    title: "หมดเวลาหรือดีลสิ้นสุด",
    fields: [
      { key: "productsHeadingOver", label: "หัวข้อ", fallback: "สินค้าแนะนำ", max: 40, state: "missed" },
      { key: "productsNoteOver", label: "ข้อความรอง", fallback: "ราคาพิเศษหมดเวลาแล้ว", max: 90, state: "missed" },
    ],
  },
] as const satisfies readonly AdTextGroup[];

export type AdTextKey = (typeof AD_COUPON_TEXT_GROUPS)[number]["fields"][number]["key"] | (typeof AD_PRODUCT_TEXT_GROUPS)[number]["fields"][number]["key"];
export type AdTexts = Partial<Record<AdTextKey, string>>;

const FALLBACKS = Object.fromEntries([...AD_COUPON_TEXT_GROUPS, ...AD_PRODUCT_TEXT_GROUPS].flatMap((g) => g.fields.map((f) => [f.key, f.fallback]))) as Record<AdTextKey, string>;

/** One text as the shopper reads it: Admin's, or the default when left empty, with its numbers filled in. */
export function adText(texts: AdTexts | undefined, key: AdTextKey, values: { minutes?: number; count?: number } = {}): string {
  return (texts?.[key]?.trim() || FALLBACKS[key]).replaceAll("{นาที}", String(values.minutes ?? "")).replaceAll("{จำนวน}", String(values.count ?? ""));
}

/** An ads section's settings: the แฟลชเซล campaign (its time, coupons, products and prices) and the section's texts. */
export type AdDealSettings = { campaignId: string; texts: AdTexts };

export function normalizeAdDealSettings(raw: Partial<AdDealSettings> | undefined): AdDealSettings {
  const texts: AdTexts = {};
  for (const key of Object.keys(FALLBACKS) as AdTextKey[]) {
    const v = raw?.texts?.[key];
    if (typeof v === "string" && v) texts[key] = v;
  }
  return { campaignId: typeof raw?.campaignId === "string" ? raw.campaignId : "", texts };
}
