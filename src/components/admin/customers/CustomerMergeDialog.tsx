import { Dialog } from "@kobalte/core/dialog";
import { createMemo, createSignal, For, Show } from "solid-js";
import { Button } from "~/components/shared/Button";
import { getCustomerCode, getCustomerFullName, type Customer } from "~/lib/adminCustomers";
import type { AdminOrder } from "~/lib/adminOrders";
import { getCustomerOrders } from "~/lib/customerResolvers";
import { adminMergeCustomers, memberPoints } from "~/lib/memberRegistry";
import { pushToast } from "~/lib/toast";

const digits = (s: string) => s.replace(/\D/g, "");

/**
 * Admin "รวมบัญชี": staff merge another customer into this one, for the cases the member can't merge
 * themselves (two Charmiss Club CRM members, two LINE accounts, a dormant high-points account that
 * failed the birth-date check). Pick the other account, check both side by side, give a reason, merge.
 * The other account's points, orders, addresses, wishlist, cards, coupons and sign-in links move here;
 * its phone and CRM id lead to this account from now on; the merge is written to "ประวัติการรวมบัญชี".
 */
export function CustomerMergeDialog(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  keep: Customer;
  customers: Customer[];
  orders: AdminOrder[];
}) {
  const [query, setQuery] = createSignal("");
  const [dropId, setDropId] = createSignal<string>();
  const [reason, setReason] = createSignal("");
  const [reasonTried, setReasonTried] = createSignal(false);
  const [saving, setSaving] = createSignal(false);

  const drop = () => props.customers.find((c) => c.id === dropId());
  const matches = createMemo(() => {
    const q = query().trim().toLowerCase();
    if (!q) return [];
    return props.customers
      .filter((c) => c.id !== props.keep.id)
      .filter((c) =>
        [getCustomerFullName(c), c.email, getCustomerCode(c), c.crmMemberId ?? ""].some((v) => v.toLowerCase().includes(q)) || (digits(q) && digits(c.phone).includes(digits(q))),
      )
      .slice(0, 6);
  });
  const ordersOf = (c: Customer) => getCustomerOrders(c.id, props.orders).length;

  const reset = () => {
    setQuery("");
    setDropId(undefined);
    setReason("");
    setReasonTried(false);
    setSaving(false);
  };
  const close = () => {
    props.onOpenChange(false);
    setTimeout(reset, 200);
  };

  const merge = async () => {
    const other = drop();
    setReasonTried(true);
    if (!other) return;
    if (!reason().trim()) return document.getElementById("merge-reason")?.focus();
    setSaving(true);
    await new Promise((resolve) => setTimeout(resolve, 500));
    try {
      const res = adminMergeCustomers(props.keep.id, other.id, reason().trim());
      pushToast("รวมบัญชีเรียบร้อย", "success", `ย้ายคำสั่งซื้อ ${res.ordersMoved.toLocaleString("th-TH")} รายการ คะแนนรวม ${res.points.toLocaleString("th-TH")} คะแนน`);
      close();
    } catch {
      pushToast("รวมบัญชีไม่สำเร็จ กรุณาลองอีกครั้ง", "error");
      setSaving(false);
    }
  };

  return (
    <Dialog open={props.open} onOpenChange={(open) => (open ? props.onOpenChange(true) : !saving() && close())}>
      <Dialog.Portal>
        <Dialog.Overlay class="fixed inset-0 z-40 bg-ink/40 motion-reduce:animate-none data-[expanded]:animate-overlay-in data-[closed]:animate-overlay-out" />
        <div class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4">
          <Dialog.Content class="flex max-h-[90vh] w-full max-w-2xl flex-col gap-4 overflow-y-auto rounded-card bg-surface-card p-5 shadow-card outline-none motion-reduce:animate-none data-[expanded]:animate-modal-in data-[closed]:animate-modal-out">
            <div>
              <Dialog.Title class="text-lg font-semibold text-ink">รวมบัญชี</Dialog.Title>
              <Dialog.Description class="mt-1 text-sm leading-[1.75] text-ink-gray">
                เลือกบัญชีที่จะรวมเข้ากับ {getCustomerFullName(props.keep)} ใช้เมื่อลูกค้ารวมบัญชีเองไม่ได้ และยืนยันตัวตนกับทีมงานแล้ว
              </Dialog.Description>
            </div>

            <Show
              when={drop()}
              fallback={
                <div class="flex flex-col gap-2">
                  <label for="merge-search" class="text-sm font-medium text-ink">
                    ค้นหาบัญชีที่จะรวมเข้ามา
                  </label>
                  <input
                    id="merge-search"
                    type="search"
                    value={query()}
                    onInput={(e) => setQuery(e.currentTarget.value)}
                    placeholder="ชื่อ เบอร์โทร อีเมล รหัสลูกค้า หรือรหัส CRM"
                    class="h-11 w-full rounded-card border border-border bg-surface-card px-3 text-sm text-ink outline-none placeholder:text-ink-placeholder focus:border-brand-pink"
                  />
                  <Show when={query().trim() && matches().length === 0}>
                    <p class="text-sm text-ink-gray">ไม่พบลูกค้าที่ตรงกับคำค้นหา</p>
                  </Show>
                  <ul class="flex flex-col divide-y divide-border">
                    <For each={matches()}>
                      {(c) => (
                        <li>
                          <button type="button" onClick={() => setDropId(c.id)} class="font-normal flex w-full items-center justify-between gap-3 rounded-card px-2 py-2.5 text-left lg:hover:bg-surface-pink">
                            <div class="min-w-0">
                              <p class="truncate text-sm font-medium text-ink">{getCustomerFullName(c)}</p>
                              <p class="truncate text-xs text-ink-gray">
                                {getCustomerCode(c)} {c.phone || "-"} {c.crmMemberId ?? ""}
                              </p>
                            </div>
                            <p class="shrink-0 text-sm text-ink">{memberPoints(c).toLocaleString("th-TH")} คะแนน</p>
                          </button>
                        </li>
                      )}
                    </For>
                  </ul>
                </div>
              }
            >
              {(other) => (
                <>
                  <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <AccountColumn label="บัญชีที่เก็บไว้" customer={props.keep} orders={ordersOf(props.keep)} />
                    <AccountColumn label="บัญชีที่จะรวมเข้ามา" customer={other()} orders={ordersOf(other())} />
                  </div>
                  <div class="grid grid-cols-2 gap-3 rounded-card bg-surface-pink p-3 text-center">
                    <div>
                      <p class="text-xs text-ink-gray">คะแนนหลังรวม</p>
                      <p class="text-xl font-bold text-brand-pink">{(memberPoints(props.keep) + memberPoints(other())).toLocaleString("th-TH")} คะแนน</p>
                    </div>
                    <div>
                      <p class="text-xs text-ink-gray">คำสั่งซื้อหลังรวม</p>
                      <p class="text-xl font-bold text-ink">{(ordersOf(props.keep) + ordersOf(other())).toLocaleString("th-TH")} รายการ</p>
                    </div>
                  </div>
                  <p class="text-xs leading-[1.75] text-ink-gray">
                    คะแนน คำสั่งซื้อ ที่อยู่ รายการโปรด บัตร คูปอง และช่องทางเข้าสู่ระบบของบัญชีที่รวมเข้ามา จะย้ายมาที่บัญชีนี้ เบอร์และรหัส CRM ของบัญชีนั้นจะพามาที่บัญชีนี้ บัญชีนั้นถูกลบ และย้อนกลับไม่ได้
                  </p>
                  <div class="flex flex-col gap-1.5">
                    <label for="merge-reason" class="text-sm font-medium text-ink">
                      เหตุผลในการรวม <span class="text-system-red">*</span>
                    </label>
                    <textarea
                      id="merge-reason"
                      rows={2}
                      value={reason()}
                      onInput={(e) => setReason(e.currentTarget.value)}
                      placeholder="เช่น ลูกค้าแจ้งทาง LINE ว่ามีสองบัญชี ยืนยันตัวตนแล้ว"
                      aria-invalid={reasonTried() && !reason().trim()}
                      class="w-full rounded-card border bg-surface-card px-3 py-2 text-sm leading-[1.75] text-ink outline-none placeholder:text-ink-placeholder focus:border-brand-pink"
                      classList={{ "border-system-red": reasonTried() && !reason().trim(), "border-border": !(reasonTried() && !reason().trim()) }}
                    />
                    <Show when={reasonTried() && !reason().trim()}>
                      <p class="text-xs text-system-red">กรุณาระบุเหตุผล</p>
                    </Show>
                  </div>
                  <button type="button" onClick={() => setDropId(undefined)} disabled={saving()} class="self-start text-sm font-medium text-brand-pink underline">
                    เลือกบัญชีอื่น
                  </button>
                </>
              )}
            </Show>

            <div class="flex gap-3">
              <Button type="button" variant="outline" class="flex-1" onClick={close} disabled={saving()}>
                ยกเลิก
              </Button>
              <Button type="button" variant="primary" class="flex-1" onClick={() => void merge()} loading={saving()} disabled={!drop()}>
                รวมบัญชี
              </Button>
            </div>
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog>
  );
}

function AccountColumn(props: { label: string; customer: Customer; orders: number }) {
  const rows = () => [
    ["รหัสลูกค้า", getCustomerCode(props.customer)],
    ["เบอร์โทร", props.customer.phone || "-"],
    ["อีเมล", props.customer.email || "-"],
    ["รหัส CRM", props.customer.crmMemberId ?? "-"],
    ["เป็นสมาชิกตั้งแต่", props.customer.memberSince || "-"],
    ["คำสั่งซื้อ", `${props.orders.toLocaleString("th-TH")} รายการ`],
    ["คะแนน", `${memberPoints(props.customer).toLocaleString("th-TH")} คะแนน`],
  ];
  return (
    <div class="flex flex-col gap-2 rounded-card border border-border p-3">
      <p class="text-xs font-medium text-ink-gray">{props.label}</p>
      <p class="text-base font-semibold text-ink">{getCustomerFullName(props.customer)}</p>
      <dl class="flex flex-col gap-1 text-sm">
        <For each={rows()}>
          {([label, value]) => (
            <div class="flex items-center justify-between gap-3">
              <dt class="text-ink-gray">{label}</dt>
              <dd class="min-w-0 truncate text-right text-ink">{value}</dd>
            </div>
          )}
        </For>
      </dl>
    </div>
  );
}
