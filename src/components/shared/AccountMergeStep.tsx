import { Dialog } from "@kobalte/core/dialog";
import { createSignal, For } from "solid-js";
import type { LinkCheck } from "~/lib/auth";
import { Button } from "./Button";
import coinMark from "~/assets/icons/charmiss-coin.png";

/** Charmiss's LINE OA: where a member asks staff for help with their account. */
export const CHARMISS_LINE_OA = "https://page.line.me/charmiss";

type MergeCheck = Extract<LinkCheck, { kind: "merge" }>;

/**
 * What happens after a phone / email / LINE is verified on the profile (เพิ่มเบอร์, เชื่อมบัญชี Email,
 * เชื่อมบัญชี LINE), shared so all of them behave the same: `start()` opens the confirm step with that account's
 * points (0 when it has none); "ยืนยันรวมบัญชี" links it and adds that account's points (nothing else moves).
 */
export function createMergeFlow(opts: { check: () => Promise<LinkCheck>; save: () => Promise<void>; failed: (err: unknown) => void }) {
  const [check, setCheck] = createSignal<MergeCheck>();
  const [busy, setBusy] = createSignal(false);
  const run = async (work: () => Promise<"saved" | "open">) => {
    setBusy(true);
    try {
      return await work();
    } catch (err) {
      opts.failed(err);
      return "failed" as const;
    } finally {
      setBusy(false);
    }
  };
  return {
    check,
    busy,
    /** After the verification. Resolves "saved" (free, linked), "open" (confirm step shows) or "failed". */
    start: () =>
      run(async () => {
        const c = await opts.check();
        if (c.kind === "ok") {
          await opts.save();
          return "saved";
        }
        setCheck(c);
        return "open";
      }),
    confirm: () => run(async () => (await opts.save(), "saved")),
    reset: () => setCheck(undefined),
  };
}
export type MergeFlow = ReturnType<typeof createMergeFlow>;

/**
 * "ยืนยันการรวมบัญชี": the account behind what the member just verified, its points, and the account they
 * will be added to. Lives inside a Kobalte Dialog (uses its Title).
 */
export function AccountMergeStep(props: { check: MergeCheck; busy: boolean; onConfirm: () => void; onCancel: () => void }) {
  const coins = () => props.check.other.coins;
  // Same layout, type sizes and colours as the welcome-back popup in AuthModal (the DSL reference for this modal).
  return (
    <div class="flex w-full flex-col items-center gap-5 text-center">
      <img src={coinMark} alt="" class="size-16" />
      <div class="flex flex-col gap-1">
        <Dialog.Title as="h2" class="text-2xl font-semibold text-ink">
          ยืนยันการรวมบัญชี
        </Dialog.Title>
        <p class="text-base text-ink-gray">
          บัญชี: <span class="break-all">{props.check.label}</span>
        </p>
      </div>
      <div class="flex w-full flex-col items-center gap-1 rounded-card bg-surface-pink px-4 py-5">
        <p class="text-sm text-ink-gray">คะแนนของบัญชีนี้</p>
        <p class="text-3xl font-bold text-brand-pink">
          {coins() > 0 ? "+" : ""}
          {coins().toLocaleString("th-TH")} คะแนน
        </p>
        <p class="mt-1 text-sm leading-[1.75] text-ink">
          <Phrases text="จะถูกนำมารวมกับคะแนนของ" />{" "}
          <span class="inline-block">
            บัญชี: <span class="break-all font-medium">{props.check.currentLabel}</span>
          </span>{" "}
          <Phrases text="หลังกดยืนยันรวมบัญชี" />
        </p>
      </div>
      <div class="flex w-full flex-col gap-2">
        <Button type="button" variant="primary" class="w-full" loading={props.busy} onClick={() => props.onConfirm()}>
          ยืนยันรวมบัญชี
        </Button>
        <button
          type="button"
          disabled={props.busy}
          onClick={() => props.onCancel()}
          class="flex min-h-11 items-center justify-center text-sm font-medium text-brand-pink underline disabled:opacity-50"
        >
          ยกเลิก
        </button>
      </div>
    </div>
  );
}

/** Thai has no spaces between words: each space-separated phrase stays whole, lines break only at the spaces. */
export function Phrases(props: { text: string }) {
  return (
    <For each={props.text.split(" ")}>
      {(phrase, i) => (
        <>
          {i() > 0 ? " " : ""}
          <span class="inline-block">{phrase}</span>
        </>
      )}
    </For>
  );
}
