import { createMemo, createSignal, onMount, Show } from "solid-js";
import { Breadcrumb } from "~/components/shared/Breadcrumb";
import { PageHeader } from "~/components/shared/PageHeader";
import { Button } from "~/components/shared/Button";
import { TextField } from "~/components/shared/TextField";
import { LineBanner } from "~/components/shared/LineCta";
import { AdminFloatingBar } from "~/components/admin/AdminFloatingBar";
import { FormErrorSummary } from "~/components/admin/FormErrorSummary";
import { Toggle } from "~/components/admin/Toggle";
import { BannerUploader } from "~/components/admin/content/BannerUploader";
import { FormSection, SettingRow } from "~/components/admin/marketing/MarketingFormBlocks";
import { reportFormErrors, type FormErrors } from "~/lib/adminFormValidation";
import { formatOrderDateLabel } from "~/lib/adminOrders";
import { buildDefaultLineCta, LINE_BANNER_SIZE, readStoredLineCta, saveStoredLineCta, type LineCtaContent } from "~/lib/lineCta";
import { pushToast } from "~/lib/toast";

/** The "แอดไลน์" banner on ชำระเงินสำเร็จ: picture, link and on/off. Saves to the store the storefront reads live (`lineCta.ts`). */
const LABELS: Record<string, string> = { link: "ลิงก์เพิ่มเพื่อน" };

const isUrl = (v: string) => /^https:\/\/\S+$/.test(v.trim());
const bare = (c: LineCtaContent) => JSON.stringify({ ...c, updatedAt: undefined });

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

  onMount(() => {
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
    return e;
  });
  const shownErrors = createMemo<FormErrors>(() => (showErrors() ? errors() : {}));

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
      const next: LineCtaContent = { ...d, link: d.link.trim(), updatedAt: formatOrderDateLabel(new Date().toISOString()) };
      saveStoredLineCta(next);
      setSaved(next);
      setDraft(next);
      setShowErrors(false);
      pushToast("บันทึกแบนเนอร์เพิ่มเพื่อนไลน์แล้ว", "success");
    } catch {
      pushToast("บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง", "error", draft().image ? "รูปอาจใหญ่เกินไป ลองใช้รูปที่เล็กลง" : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div class="flex flex-col gap-6">
      <Breadcrumb items={[{ label: "แดชบอร์ด", href: "/admin" }, { label: "จัดการเนื้อหา", href: "/admin/promotion-pages" }, { label: "เพิ่มเพื่อนไลน์" }]} />
      <PageHeader title="เพิ่มเพื่อนไลน์" description="แบนเนอร์ชวนลูกค้าเพิ่มเพื่อน LINE Official ในหน้าชำระเงินสำเร็จ ลิงก์นี้ใช้กับปุ่มแอดไลน์หลังโลโก้บนมือถือและแท็บเล็ตด้วย" />
      <FormErrorSummary errors={shownErrors()} labels={LABELS} />

      <FormSection title="หน้าชำระเงินสำเร็จ">
        <SettingRow title="แสดงแบนเนอร์" hint="ใต้ปุ่มในหน้าชำระเงินสำเร็จ สัดส่วน 3:1">
          <Toggle checked={draft().enabled} onChange={(enabled) => patch({ enabled })} onLabel="แสดง" offLabel="ไม่แสดง" disabled={saving()} />
        </SettingRow>
        <TextField
          label="ลิงก์เพิ่มเพื่อน"
          required
          value={draft().link}
          data-field="link"
          error={shownErrors().link}
          disabled={saving()}
          onInput={(e) => patch({ link: e.currentTarget.value })}
        />
        <div class="max-w-[528px]">
          <BannerUploader
            label="รูปแบนเนอร์"
            hint={`ขนาด ${LINE_BANNER_SIZE.width} x ${LINE_BANNER_SIZE.height} px (สัดส่วน 3:1) ใส่ข้อความมาในรูปได้เลย ลูกค้ากดได้ทั้งรูป ถ้าไม่ใส่จะแสดงเป็นกรอบสีเทาด้านล่าง`}
            value={draft().image}
            onChange={(url) => void pickImage(url)}
          />
          <Show when={imageError()}>
            <p class="mt-1.5 text-sm text-system-red">{imageError()}</p>
          </Show>
        </div>
        <Show when={!draft().image}>
          <div class="flex max-w-[528px] flex-col gap-2">
            <p class="text-sm font-medium text-ink">ที่แสดงอยู่ตอนนี้</p>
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
