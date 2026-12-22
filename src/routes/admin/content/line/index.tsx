import { createMemo, createSignal, onMount, Show } from "solid-js";
import { Breadcrumb } from "~/components/shared/Breadcrumb";
import { PageHeader } from "~/components/shared/PageHeader";
import { Button } from "~/components/shared/Button";
import { TextField } from "~/components/shared/TextField";
import { LineBanner, LinePillBody } from "~/components/shared/LineCta";
import { AdminFloatingBar } from "~/components/admin/AdminFloatingBar";
import { FormErrorSummary } from "~/components/admin/FormErrorSummary";
import { Toggle } from "~/components/admin/Toggle";
import { BannerUploader } from "~/components/admin/content/BannerUploader";
import { FormSection, SettingRow } from "~/components/admin/marketing/MarketingFormBlocks";
import { reportFormErrors, type FormErrors } from "~/lib/adminFormValidation";
import { formatOrderDateLabel } from "~/lib/adminOrders";
import { buildDefaultLineCta, LINE_BANNER_SIZE, LINE_PILL_TEXT_MAX_PX, readStoredLineCta, saveStoredLineCta, type LineCtaContent } from "~/lib/lineCta";
import { pushToast } from "~/lib/toast";

/** The two "แอดไลน์" links: the pill after the header logo (words, on/off) and the banner on ชำระเงินสำเร็จ (picture, on/off), with one shared link. Saves to the store the storefront reads live (`lineCta.ts`). */
const LABELS: Record<string, string> = { link: "ลิงก์เพิ่มเพื่อน", pillText1: "ข้อความที่ 1", pillText2: "ข้อความที่ 2" };

const isUrl = (v: string) => /^https:\/\/\S+$/.test(v.trim());
const bare = (c: LineCtaContent) => JSON.stringify({ ...c, updatedAt: undefined });

/** Measured, not counted: Thai vowels and tone marks add letters but no width. */
let measureCtx: CanvasRenderingContext2D | null | undefined;
const pillFont = () => `500 12px ${getComputedStyle(document.body).fontFamily}`;
function fitsPill(text: string): boolean {
  measureCtx ??= document.createElement("canvas").getContext("2d");
  if (!measureCtx) return true;
  measureCtx.font = pillFont();
  return measureCtx.measureText(text.trim()).width <= LINE_PILL_TEXT_MAX_PX;
}
const PILL_TOO_LONG = "ข้อความยาวเกินปุ่ม กรุณาใช้คำที่สั้นลง";

/** The picked picture cropped to 3:1 and shrunk, so it fits in the stored record (an object URL would be gone after a reload). */
async function toBannerDataUrl(src: string): Promise<string> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const { width: w, height: h } = LINE_BANNER_SIZE;
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const [dw, dh] = [img.naturalWidth * scale, img.naturalHeight * scale];
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
  return canvas.toDataURL("image/jpeg", 0.85);
}

export default function AdminLinePage() {
  const [saved, setSaved] = createSignal<LineCtaContent>(buildDefaultLineCta());
  const [draft, setDraft] = createSignal<LineCtaContent>(buildDefaultLineCta());
  const [saving, setSaving] = createSignal(false);
  const [showErrors, setShowErrors] = createSignal(false);
  const [imageError, setImageError] = createSignal<string>();

  /** Widths are only right once the site's font is in. */
  const [fontReady, setFontReady] = createSignal(false);

  onMount(() => {
    void document.fonts.load(pillFont(), "ก").finally(() => setFontReady(true));
    const stored = readStoredLineCta();
    setSaved(stored);
    setDraft(stored);
  });

  const dirty = createMemo(() => bare(draft()) !== bare(saved()));
  const patch = (next: Partial<LineCtaContent>) => setDraft((d) => ({ ...d, ...next }));

  const errors = createMemo(() => {
    const d = draft();
    const e: FormErrors = {};
    if (!isUrl(d.link)) e.link = d.link.trim() ? "ลิงก์ต้องขึ้นต้นด้วย https://" : "กรุณากรอกลิงก์เพิ่มเพื่อน";
    if (d.pillEnabled) {
      if (!d.pillTexts[0].trim()) e.pillText1 = "กรุณากรอกข้อความที่ 1";
      else if (fontReady() && !fitsPill(d.pillTexts[0])) e.pillText1 = PILL_TOO_LONG;
      if (fontReady() && !fitsPill(d.pillTexts[1])) e.pillText2 = PILL_TOO_LONG;
    }
    return e;
  });
  const shownErrors = createMemo<FormErrors>(() => (showErrors() ? errors() : {}));
  /** Too long shows while typing; an empty field only after a save. */
  const pillError = (key: "pillText1" | "pillText2") => shownErrors()[key] ?? (errors()[key] === PILL_TOO_LONG ? PILL_TOO_LONG : undefined);

  const pickImage = async (url: string) => {
    setImageError(undefined);
    if (!url.startsWith("blob:")) return patch({ image: url });
    try {
      patch({ image: await toBannerDataUrl(url) });
    } catch {
      setImageError("อ่านไฟล์รูปไม่ได้ กรุณาเลือกไฟล์รูปภาพอื่น");
    }
  };

  const save = async () => {
    setShowErrors(true);
    if (reportFormErrors(errors(), LABELS)) return;
    setSaving(true);
    try {
      await new Promise((r) => setTimeout(r, 300));
      const d = draft();
      const next: LineCtaContent = { ...d, link: d.link.trim(), pillTexts: [d.pillTexts[0].trim(), d.pillTexts[1].trim()], updatedAt: formatOrderDateLabel(new Date().toISOString()) };
      saveStoredLineCta(next);
      setSaved(next);
      setDraft(next);
      setShowErrors(false);
      pushToast("บันทึกเพิ่มเพื่อนไลน์แล้ว", "success");
    } catch {
      pushToast("บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง", "error", draft().image ? "รูปอาจใหญ่เกินไป ลองใช้รูปที่เล็กลง" : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div class="flex flex-col gap-6">
      <Breadcrumb items={[{ label: "แดชบอร์ด", href: "/admin" }, { label: "จัดการเนื้อหา", href: "/admin/promotion-pages" }, { label: "เพิ่มเพื่อนไลน์" }]} />
      <PageHeader title="เพิ่มเพื่อนไลน์" description="ปุ่มแอดไลน์หลังโลโก้ และแบนเนอร์ในหน้าชำระเงินสำเร็จ ชวนลูกค้าเพิ่มเพื่อน LINE Official" />
      <FormErrorSummary errors={shownErrors()} labels={LABELS} />

      <FormSection title="ลิงก์" description="ใช้กับทั้งปุ่มแอดไลน์และแบนเนอร์">
        <TextField
          label="ลิงก์เพิ่มเพื่อน"
          required
          value={draft().link}
          data-field="link"
          error={shownErrors().link}
          disabled={saving()}
          onInput={(e) => patch({ link: e.currentTarget.value })}
        />
      </FormSection>

      <FormSection title="ปุ่มแอดไลน์หลังโลโก้" description="แสดงทุกหน้าในมือถือและแท็บเล็ต ยกเว้นหน้า Checkout ไม่แสดงในคอมพิวเตอร์">
        <SettingRow title="แสดงปุ่ม">
          <Toggle checked={draft().pillEnabled} onChange={(pillEnabled) => patch({ pillEnabled })} onLabel="แสดง" offLabel="ไม่แสดง" disabled={saving()} />
        </SettingRow>
        <Show when={draft().pillEnabled}>
          <div class="flex flex-col gap-2">
            <div class="grid gap-4 sm:grid-cols-2">
              <TextField
                label="ข้อความที่ 1"
                required
                value={draft().pillTexts[0]}
                data-field="pillText1"
                error={pillError("pillText1")}
                disabled={saving()}
                onInput={(e) => patch({ pillTexts: [e.currentTarget.value, draft().pillTexts[1]] })}
              />
              <TextField
                label="ข้อความที่ 2"
                value={draft().pillTexts[1]}
                data-field="pillText2"
                error={pillError("pillText2")}
                disabled={saving()}
                onInput={(e) => patch({ pillTexts: [draft().pillTexts[0], e.currentTarget.value] })}
              />
            </div>
            <p class="text-xs text-ink-gray">2 ข้อความสลับกันทุก 3 วินาที ถ้าไม่ใส่ข้อความที่ 2 จะแสดงข้อความที่ 1 ตลอด ใส่ได้ยาวประมาณ "รับโปรก่อนใคร"</p>
          </div>
          <div class="flex flex-col gap-2">
            <p class="text-sm font-medium text-ink">ตัวอย่าง</p>
            <div class="flex h-14 w-fit items-center rounded-card bg-brand-pink px-4">
              <LinePillBody texts={draft().pillTexts} />
            </div>
          </div>
        </Show>
      </FormSection>

      <FormSection title="หน้าชำระเงินสำเร็จ">
        <SettingRow title="แสดงแบนเนอร์" hint="ใต้ปุ่มในหน้าชำระเงินสำเร็จ สัดส่วน 3:1">
          <Toggle checked={draft().enabled} onChange={(enabled) => patch({ enabled })} onLabel="แสดง" offLabel="ไม่แสดง" disabled={saving()} />
        </SettingRow>
        <div class="max-w-[528px]">
          <BannerUploader
            label="รูปแบนเนอร์"
            hint={`ขนาด ${LINE_BANNER_SIZE.width} x ${LINE_BANNER_SIZE.height} px (สัดส่วน 3:1) ใส่ข้อความมาในรูปได้เลย ลูกค้ากดได้ทั้งรูป ถ้าไม่ใส่จะใช้รูปด้านล่าง`}
            value={draft().image}
            onChange={(url) => void pickImage(url)}
          />
          <Show when={imageError()}>
            <p class="mt-1.5 text-sm text-system-red">{imageError()}</p>
          </Show>
        </div>
        <Show when={!draft().image}>
          <div class="flex max-w-[528px] flex-col gap-2">
            <p class="text-sm font-medium text-ink">รูปที่ใช้อยู่ตอนนี้</p>
            {/* Look only: the link doesn't open from Admin. */}
            <div class="pointer-events-none select-none" inert>
              <LineBanner content={draft()} />
            </div>
          </div>
        </Show>
      </FormSection>

      <AdminFloatingBar>
        <div class="flex w-full justify-end gap-3">
          <Button type="button" variant="outline" onClick={() => (setDraft(saved()), setShowErrors(false))} disabled={saving() || !dirty()}>
            ยกเลิก
          </Button>
          <Button type="button" variant="primary" onClick={() => void save()} loading={saving()} disabled={!dirty()}>
            บันทึก
          </Button>
        </div>
      </AdminFloatingBar>
      <div class="h-16" aria-hidden="true" />
    </div>
  );
}
