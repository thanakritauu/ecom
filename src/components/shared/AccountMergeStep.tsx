import { Dialog } from "@kobalte/core/dialog";
import { createSignal, For, Match, Show, Switch } from "solid-js";
import { useAuth, type AccountSummary, type MemberChannel, type PhoneCheck, type PhoneProof } from "~/lib/auth";
import { birthDateBounds } from "~/lib/birthDate";
import { FieldError } from "./TextField";
import { formatThaiPhone } from "~/lib/validators";
import { Button } from "./Button";
import lineIcon from "~/assets/icons/social-line.svg";
import googleIcon from "~/assets/icons/social-google.svg";

/** Charmiss's LINE OA: where a member asks staff to merge accounts the website can't merge by itself. */
export const CHARMISS_LINE_OA = "https://page.line.me/charmiss";

const CHANNEL_LABEL: Record<MemberChannel, string> = { phone: "เบอร์โทร", line: "LINE", google: "Google" };

const maskPhone = (phone: string) => {
  const d = formatThaiPhone(phone).replace(/\D/g, "");
  return `+66 ${d.slice(0, 2)}-•••-${d.slice(5)}`;
};

type OpenCheck = Exclude<PhoneCheck, { kind: "ok" }>;
/** Wrong birth dates allowed on "ยืนยันตัวตนเพิ่มอีกขั้น" before it goes to Charmiss staff. */
const BIRTH_DATE_TRIES = 3;

/**
 * What happens after the OTP on a number (sign-in's phone step and the profile's "เปลี่ยนเบอร์"), shared so
 * both behave the same: `start()` checks the number and saves it when it's free, else opens the step;
 * LINE / birth-date proofs re-check with what was proven; "รวมเป็นบัญชีเดียว" saves with it.
 * `save` = `auth.linkPhone` / `auth.changePhone` and whatever the dialog does next.
 */
export function createMergeFlow(opts: { phone: () => string; save: (proof: PhoneProof) => Promise<void>; failed: (err: unknown) => void }) {
  const auth = useAuth();
  const [check, setCheck] = createSignal<OpenCheck>();
  const [proof, setProof] = createSignal<PhoneProof>({});
  const [busy, setBusy] = createSignal(false);
  const [birthDateError, setBirthDateError] = createSignal<string>();
  let wrongBirthDates = 0;

  // Re-check with `p`; save if the number may now be used, else show what is still needed.
  const recheck = async (p: PhoneProof, onStillOpen: (c: OpenCheck) => OpenCheck | undefined = (c) => c) => {
    setBusy(true);
    try {
      setProof(p);
      const c = await auth.checkPhone(opts.phone(), p);
      if (c.kind === "ok") {
        await opts.save(p);
        return "saved" as const;
      }
      const next = onStillOpen(c);
      if (next) setCheck(next);
      return "open" as const;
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
    birthDateError,
    /** After the OTP. Resolves "saved" (number free, already used), "open" (the step shows) or "failed". */
    start: () => recheck({}),
    merge: async () => {
      setBusy(true);
      try {
        await opts.save(proof());
      } catch (err) {
        opts.failed(err);
      } finally {
        setBusy(false);
      }
    },
    // "ยืนยันด้วย LINE": the LINE that comes back must be the one on the old account, else staff merge it.
    proveLine: async () => {
      setBusy(true);
      let line: string;
      try {
        line = await auth.proveLine();
      } catch (err) {
        setBusy(false);
        return opts.failed(err);
      }
      await recheck({ ...proof(), line }, (c) => (c.kind === "needs-line" ? { kind: "blocked", reason: "line" } : c));
    },
    // "ยืนยันตัวตนเพิ่มอีกขั้น": the birth date on record; after a few wrong tries it goes to staff.
    proveBirthDate: async (iso: string) => {
      setBirthDateError(undefined);
      await recheck({ ...proof(), birthDate: iso }, (c) => {
        if (c.kind !== "needs-birthdate") return c;
        wrongBirthDates += 1;
        if (wrongBirthDates >= BIRTH_DATE_TRIES) return { kind: "blocked", reason: "risk" };
        setBirthDateError(`วันเกิดไม่ตรงกับที่ลงทะเบียนไว้ ลองได้อีก ${BIRTH_DATE_TRIES - wrongBirthDates} ครั้ง`);
        return undefined;
      });
    },
    reset: () => {
      setCheck(undefined);
      setProof({});
      setBirthDateError(undefined);
      wrongBirthDates = 0;
    },
  };
}
export type MergeFlow = ReturnType<typeof createMergeFlow>;

/**
 * The step after an OTP when the number belongs to another account: "พบบัญชีเดิมของคุณ" to merge,
 * "ยืนยันด้วย LINE" when that account has a LINE account this one hasn't proven, "ยืนยันตัวตนเพิ่มอีกขั้น"
 * (birth date) for a dormant account with many points, or "รวมบัญชีอัตโนมัติไม่ได้" with the way to staff.
 * Lives inside a Kobalte Dialog (uses its Title), same card as the Login popup.
 */
export function AccountMergeStep(props: { flow: MergeFlow; onUseOther: () => void }) {
  const [birthDate, setBirthDate] = createSignal("");
  const [birthTried, setBirthTried] = createSignal(false);
  const bounds = birthDateBounds();
  const useOther = (
    <button type="button" onClick={() => props.onUseOther()} disabled={props.flow.busy()} class="min-h-11 text-sm font-medium text-ink-gray underline">
      ใช้เบอร์อื่น
    </button>
  );
  return (
    <Switch>
      <Match when={props.flow.check()?.kind === "merge" && (props.flow.check() as Extract<OpenCheck, { kind: "merge" }>)}>
        {(check) => (
          <>
            <Header title="พบบัญชีเดิมของคุณ" text={`เบอร์ ${maskPhone(check().other.phone)} เป็นของบัญชี Charmiss Club อีกบัญชี รวมเป็นบัญชีเดียว เพื่อใช้คะแนนและประวัติคำสั่งซื้อร่วมกัน`} />
            <div class="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
              <AccountCard label="บัญชีที่ใช้อยู่" account={check().current} />
              <AccountCard label="บัญชีเดิม" account={check().other} />
            </div>
            <div class="flex w-full flex-col items-center gap-1 rounded-card bg-surface-pink px-4 py-4 text-center">
              <p class="text-sm text-ink-gray">คะแนนรวมหลังรวมบัญชี</p>
              <p class="text-2xl font-bold text-brand-pink">{(check().current.coins + check().other.coins).toLocaleString("th-TH")} คะแนน</p>
            </div>
            <p class="text-center text-xs leading-[1.75] text-ink-gray">
              <Phrases text="คะแนน ประวัติคำสั่งซื้อ คูปอง และที่อยู่ จะอยู่ในบัญชีเดียว เข้าสู่ระบบได้ทุกช่องทางที่เชื่อมไว้ รวมแล้วแยกกลับเองไม่ได้" />
            </p>
            <div class="flex w-full flex-col items-center gap-2">
              <Button type="button" variant="primary" class="w-full" loading={props.flow.busy()} onClick={() => void props.flow.merge()}>
                รวมเป็นบัญชีเดียว
              </Button>
              {useOther}
            </div>
          </>
        )}
      </Match>

      <Match when={props.flow.check()?.kind === "needs-line" && (props.flow.check() as Extract<OpenCheck, { kind: "needs-line" }>)}>
        {(check) => (
          <>
            <Header title="ยืนยันว่าเป็นบัญชีของคุณ" text={`บัญชีเดิมของเบอร์ ${maskPhone(check().other.phone)} เชื่อมกับ LINE ไว้ เข้าสู่ระบบด้วย LINE ของบัญชีนั้น เพื่อยืนยันว่าเป็นคุณ`} />
            <AccountCard label="บัญชีเดิม" account={check().other} />
            <div class="flex w-full flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => void props.flow.proveLine()}
                disabled={props.flow.busy()}
                class="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-pill bg-[#06c755] px-4 py-2.5 text-base font-medium text-white transition-opacity duration-150 disabled:opacity-60"
              >
                <Show when={props.flow.busy()} fallback={<img src={lineIcon} alt="" class="size-5 shrink-0" />}>
                  <span class="loading loading-spinner loading-sm" aria-hidden="true" />
                </Show>
                ยืนยันด้วย LINE
              </button>
              {useOther}
            </div>
          </>
        )}
      </Match>

      <Match when={props.flow.check()?.kind === "needs-birthdate" && (props.flow.check() as Extract<OpenCheck, { kind: "needs-birthdate" }>)}>
        {(check) => (
          <>
            <Header
              title="ยืนยันตัวตนเพิ่มอีกขั้น"
              text={`บัญชีของเบอร์ ${maskPhone(check().other.phone)} มีคะแนนสะสมสูง และไม่ได้ใช้งานมานาน เพื่อความปลอดภัยของคะแนน กรุณายืนยันวันเกิดที่ลงทะเบียนไว้`}
            />
            <AccountCard label="บัญชีเดิม" account={check().other} />
            <form
              novalidate
              class="flex w-full flex-col gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                setBirthTried(true);
                if (!birthDate()) return document.getElementById("merge-birth-date")?.focus();
                void props.flow.proveBirthDate(birthDate());
              }}
            >
              <label for="merge-birth-date" class="text-base font-medium text-ink">
                วันเกิด
              </label>
              <input
                id="merge-birth-date"
                type="date"
                min={bounds.min}
                max={bounds.max}
                value={birthDate()}
                onInput={(e) => setBirthDate(e.currentTarget.value)}
                aria-invalid={!!props.flow.birthDateError() || (birthTried() && !birthDate())}
                aria-describedby="merge-birth-date-error"
                class="h-[54px] w-full rounded-[16px] border bg-white px-[18px] text-base text-ink outline-none transition-colors duration-150 focus:border-brand-pink"
                classList={{
                  "border-system-red": !!props.flow.birthDateError() || (birthTried() && !birthDate()),
                  "border-surface-gray": !props.flow.birthDateError() && !(birthTried() && !birthDate()),
                }}
              />
              <FieldError id="merge-birth-date-error" message={birthTried() && !birthDate() ? "กรุณาเลือกวันเกิด" : props.flow.birthDateError()} />
              <Button type="submit" variant="primary" class="mt-2 w-full" loading={props.flow.busy()}>
                ยืนยัน
              </Button>
            </form>
            {useOther}
          </>
        )}
      </Match>

      <Match when={props.flow.check()?.kind === "blocked" && (props.flow.check() as Extract<OpenCheck, { kind: "blocked" }>)}>
        {(check) => (
          <>
            <Header
              title="รวมบัญชีอัตโนมัติไม่ได้"
              text={
                check().reason === "two-crm"
                  ? "เบอร์นี้เป็นของสมาชิก Charmiss Club อีกบัญชีหนึ่ง เพื่อความปลอดภัยของคะแนน ทีมงาน Charmiss จะช่วยตรวจสอบและรวมบัญชีให้"
                  : check().reason === "line"
                    ? "บัญชีของเบอร์นี้เชื่อมกับ LINE อีกบัญชีหนึ่ง เพื่อความปลอดภัยของคะแนน ทีมงาน Charmiss จะช่วยตรวจสอบและรวมบัญชีให้"
                    : "ยืนยันตัวตนไม่สำเร็จ เพื่อความปลอดภัยของคะแนน ทีมงาน Charmiss จะช่วยตรวจสอบและรวมบัญชีให้"
              }
            />
            <div class="flex w-full flex-col items-center gap-2">
              <Button href={CHARMISS_LINE_OA} target="_blank" rel="noopener" variant="primary" class="w-full">
                ติดต่อ Charmiss ทาง LINE
              </Button>
              {useOther}
            </div>
          </>
        )}
      </Match>
    </Switch>
  );
}

function Header(props: { title: string; text: string }) {
  return (
    <div class="mt-4 flex flex-col items-center gap-2 text-center">
      <Dialog.Title as="h2" class="text-2xl font-semibold text-ink">
        {props.title}
      </Dialog.Title>
      <p class="text-base leading-[1.75] text-ink-gray">
        <Phrases text={props.text} />
      </p>
    </div>
  );
}

function AccountCard(props: { label: string; account: AccountSummary }) {
  return (
    <div class="flex w-full flex-col gap-2 rounded-card border border-border bg-surface-card p-4 text-left">
      <p class="text-xs font-medium text-ink-gray">{props.label}</p>
      <Show when={props.account.name}>
        <p class="text-base font-semibold text-ink">{props.account.name}</p>
      </Show>
      <div class="flex flex-wrap gap-1.5">
        <For each={props.account.channels}>
          {(c) => (
            <span class="inline-flex items-center gap-1 rounded-pill bg-surface-gray px-2.5 py-0.5 text-xs text-ink">
              <Show when={c === "line"}>
                <img src={lineIcon} alt="" class="size-3.5" />
              </Show>
              <Show when={c === "google"}>
                <img src={googleIcon} alt="" class="size-3.5" />
              </Show>
              {CHANNEL_LABEL[c]}
            </span>
          )}
        </For>
      </div>
      <Show when={props.account.googleEmail}>
        <p class="truncate text-xs text-ink-gray">{props.account.googleEmail}</p>
      </Show>
      <Show when={props.account.memberSince}>
        <p class="text-xs text-ink-gray">สมาชิกตั้งแต่ {props.account.memberSince}</p>
      </Show>
      <p class="text-sm text-ink">
        <span class="font-semibold text-brand-pink">{props.account.coins.toLocaleString("th-TH")}</span> คะแนน
      </p>
    </div>
  );
}

/** Thai has no spaces between words: each space-separated phrase stays whole, lines break only at the spaces. */
function Phrases(props: { text: string }) {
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
