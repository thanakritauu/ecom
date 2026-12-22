import { For, Show } from "solid-js";
import { A } from "@solidjs/router";
import { SelectField } from "~/components/admin/SelectField";
import { TextField } from "~/components/shared/TextField";
import { useAdminMarketing } from "~/lib/adminMarketingStore";
import { marketingPhase, MARKETING_PHASE_META } from "~/lib/adminMarketing";
import { flashCampaignPhase, readStoredFlashCampaigns } from "~/lib/flashSaleCampaigns";
import { adPreviewState, setAdPreviewState } from "~/lib/adDealPage";
import { AD_COUPON_TEXT_GROUPS, AD_DEAL_STATES, AD_PRODUCT_TEXT_GROUPS, normalizeAdDealSettings, type AdDealSettings, type AdDealState, type AdTextGroup, type AdTextKey } from "~/lib/adDealTexts";
import { adDealSettings, type HomepageSection } from "~/lib/pageSections";
import type { FormErrors } from "~/lib/adminFormValidation";

/** What an ads section needs before its page can go live, keyed `campaignId`. */
export function adSectionFieldErrors(section: HomepageSection): FormErrors {
  const id = adDealSettings(section).campaignId;
  if (!id) return { campaignId: "กรุณาเลือกแคมเปญแฟลชเซล" };
  const campaigns = readStoredFlashCampaigns();
  if (!campaigns) return {};
  const campaign = campaigns.find((c) => c.id === id);
  if (campaign?.schedule !== "personal") return { campaignId: "แคมเปญที่เลือกถูกลบหรือไม่ได้นับเวลาเฉพาะคนแล้ว กรุณาเลือกใหม่" };
  if (campaign.status === "draft") return { campaignId: "แคมเปญนี้ยังเป็นแบบร่าง กรุณาเผยแพร่แฟลชเซลก่อน" };
  return {};
}

/**
 * Settings of the ads deal sections: which แฟลชเซล campaign (the page builder keeps every ads section of the page on
 * the same one) and every text. Time, coupons, products and prices are edited in the campaign.
 */
export function AdDealFields(props: { section: HomepageSection; patch: (next: Partial<HomepageSection>) => void; errors?: FormErrors }) {
  const marketing = useAdminMarketing();
  const s = () => adDealSettings(props.section);
  // Normalised as it is stored (key order, no empty texts), so the builder can tell when nothing is left to publish.
  const set = (next: Partial<AdDealSettings>) => props.patch({ adDeal: normalizeAdDealSettings({ ...s(), ...next }) });
  const campaigns = () => marketing.flashSales.items().filter((c) => c.schedule === "personal");
  const campaign = () => campaigns().find((c) => c.id === s().campaignId);
  const isCoupons = () => props.section.type === "ad_coupons";
  const groups = (): readonly AdTextGroup[] => (isCoupons() ? AD_COUPON_TEXT_GROUPS : AD_PRODUCT_TEXT_GROUPS);
  const pickedCoupons = () => (campaign()?.personal?.couponIds ?? []).flatMap((id) => marketing.coupons.getById(id) ?? []);

  return (
    <div class="flex flex-col gap-4">
      <div class="flex flex-col gap-3 rounded-card bg-surface-gray/60 p-3">
        <SelectField
          label="แคมเปญแฟลชเซล"
          required
          placeholder="เลือกแคมเปญ"
          value={s().campaignId}
          options={campaigns().map((c) => ({ value: c.id, label: `${c.name} (${MARKETING_PHASE_META[flashCampaignPhase(c)].label})` }))}
          onChange={(campaignId) => set({ campaignId })}
          error={props.errors?.campaignId}
          hint="เลือกได้เฉพาะแฟลชเซลที่ตั้งเป็นนับเวลาเฉพาะคน (แอด) ส่วนของแอดในหน้านี้ใช้แคมเปญเดียวกันทั้งหมด"
        />
        <Show
          when={campaign()}
          fallback={
            <A href="/admin/marketing/flash-sale/new" target="_blank" class="w-fit text-sm font-medium text-brand-pink hover:underline">
              สร้างแฟลชเซล
            </A>
          }
        >
          {(c) => (
            <div class="flex flex-col gap-2 text-sm">
              <p class="text-ink-gray">
                เวลา {c().personal?.minutes} นาที, คูปอง {pickedCoupons().length} ใบ, สินค้า {c().items.length} รายการ
              </p>
              <Show when={isCoupons()}>
                <ul class="flex flex-col gap-1">
                  <For each={pickedCoupons()}>
                    {(coupon) => (
                      <li class="flex items-center justify-between gap-3">
                        <span class="min-w-0 truncate text-ink">
                          {coupon.code} <span class="text-ink-gray">({MARKETING_PHASE_META[marketingPhase(coupon)].label})</span>
                        </span>
                        <A href={`/admin/marketing/coupons/${coupon.id}/edit`} target="_blank" class="shrink-0 font-medium text-brand-pink hover:underline">
                          แก้ไข
                        </A>
                      </li>
                    )}
                  </For>
                </ul>
              </Show>
              <A href={`/admin/marketing/flash-sale/${c().id}/edit`} target="_blank" class="w-fit font-medium text-brand-pink hover:underline">
                แก้เวลา คูปอง สินค้า และราคา
              </A>
            </div>
          )}
        </Show>
      </div>

      <AdPreviewStateSelect />

      <p class="text-xs text-ink-gray">
        ช่องที่เว้นว่างใช้ข้อความเริ่มต้นที่เห็นในช่อง พิมพ์ {"{นาที}"} หรือ {"{จำนวน}"} ในช่องที่รองรับ ระบบจะใส่ตัวเลขให้
      </p>
      <For each={groups()}>
        {(group) => (
          <div class="flex flex-col gap-3 rounded-card border border-border p-3">
            <div>
              <p class="text-sm font-semibold text-ink">{group.title}</p>
              <Show when={group.note}>
                <p class="text-xs text-ink-gray">{group.note}</p>
              </Show>
            </div>
            <For each={group.fields}>
              {(field) => (
                <div class="flex flex-col gap-1">
                  <TextField
                    label={field.label}
                    placeholder={field.fallback}
                    // The default is what the shopper reads, so it is shown as real text, not as a grey hint.
                    class="placeholder:!text-ink"
                    maxLength={field.max}
                    value={s().texts[field.key as AdTextKey] ?? ""}
                    onFocus={() => field.state && setAdPreviewState(field.state)}
                    onInput={(e) => set({ texts: { ...s().texts, [field.key]: e.currentTarget.value } })}
                  />
                  <Show when={field.tokens}>{(tokens) => <p class="text-xs text-ink-gray">ใช้ {tokens().join(" ")} ได้</p>}</Show>
                </div>
              )}
            </For>
          </div>
        )}
      </For>
    </div>
  );
}

/** Which moment the previews show; also follows the text field being edited. */
export function AdPreviewStateSelect(props: { class?: string }) {
  return (
    <SelectField
      class={props.class}
      label="สถานะที่ดูตัวอย่าง"
      value={adPreviewState()}
      options={AD_DEAL_STATES}
      onChange={(v) => setAdPreviewState(v as AdDealState)}
      hint="ใช้ดูตัวอย่างเท่านั้น ไม่มีผลกับหน้าร้าน"
    />
  );
}
