import { createSignal, For, onCleanup, onMount, Show, type JSX } from "solid-js";
import { isCrmLine, MOCK_GOOGLE_ACCOUNTS, MOCK_LINE_ACCOUNTS, type MockGoogleAccount, type MockLineAccount } from "~/lib/crm";
import { readProfiles, resolveAccountKey } from "~/lib/memberAccountStore";
import { CheckIcon } from "./icons";
import { Phrases } from "./AccountMergeStep";
import lineIconWhite from "~/assets/icons/social-line-white.svg";
import googleIcon from "~/assets/icons/social-google.svg";

/**
 * Stand-ins for LINE Login and Google sign-in (prototype: no real LINE / Google). The real ones open LINE's /
 * Google's own page, where the person picks the account and allows Charmiss; these mock that page, with a choice
 * of test accounts. Used for signing in / signing up (Auth Modal) and for "เชื่อมบัญชี LINE" on the profile.
 * Full page, no site header: they stand for a page that isn't Charmiss's.
 */

const LINE_SCOPES = ["ชื่อที่แสดงและรูปโปรไฟล์", "รหัสผู้ใช้ LINE (User ID)"];

function useTitle(title: string) {
  onMount(() => {
    const previous = document.title;
    document.title = title;
    onCleanup(() => (document.title = previous));
  });
}

function Shell(props: { header: JSX.Element; headerClass: string; children: JSX.Element; note: string }) {
  return (
    <div class="flex min-h-dvh flex-col items-center bg-[#f5f5f5] px-4 pb-6 pt-10 sm:justify-center sm:pt-6">
      <div class="flex w-full max-w-[420px] flex-col overflow-hidden rounded-[24px] bg-white shadow-card">
        <div class={`flex items-center justify-center gap-2 px-6 py-5 ${props.headerClass}`}>{props.header}</div>
        <div class="flex flex-col items-center gap-5 px-6 py-6">{props.children}</div>
      </div>
      <p class="mt-4 max-w-[420px] text-center text-xs leading-[1.75] text-ink-gray">
        <Phrases text={props.note} />
      </p>
    </div>
  );
}

const Initial = (props: { name: string; tone: string }) => (
  <span class={`flex size-11 shrink-0 items-center justify-center rounded-full text-lg font-semibold ${props.tone}`}>{props.name.slice(0, 1)}</span>
);

/** LINE Login: pick the LINE account, see what Charmiss gets, "อนุญาต" or "ยกเลิก". */
export function LineLoginMock(props: { purpose: "signin" | "link"; onAllow: (account: MockLineAccount) => void | Promise<void>; onCancel: () => void }) {
  useTitle("เข้าสู่ระบบด้วย LINE");
  const [picked, setPicked] = createSignal(MOCK_LINE_ACCOUNTS[0]);
  const [busy, setBusy] = createSignal(false);
  const allow = async () => {
    setBusy(true);
    try {
      await props.onAllow(picked());
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell
      headerClass="bg-[#06c755]"
      header={
        <>
          <img src={lineIconWhite} alt="" class="size-7" />
          <span class="text-lg font-semibold text-white">LINE Login</span>
        </>
      }
      note="หน้าจำลองสำหรับ prototype ของจริงจะเปิดหน้า LINE Login"
    >
      <h1 class="text-center text-xl font-semibold text-ink">
        <Phrases text={props.purpose === "link" ? "Charmiss ขอเชื่อมกับ บัญชี LINE ของคุณ" : "เข้าสู่ระบบ Charmiss ด้วย LINE"} />
      </h1>

      <fieldset class="flex w-full flex-col gap-2">
        <legend class="mb-2 text-sm font-medium text-ink">เลือกบัญชี LINE</legend>
        <For each={MOCK_LINE_ACCOUNTS}>
          {(account) => {
            const on = () => picked().lineUserId === account.lineUserId;
            return (
              <label
                class="flex min-h-11 cursor-pointer items-center gap-3 rounded-card border p-3 transition-colors duration-150"
                classList={{ "border-[#06c755] bg-[#06c755]/5": on(), "border-border lg:hover:bg-surface-gray/60": !on() }}
              >
                <input type="radio" name="line-account" class="sr-only" checked={on()} onChange={() => setPicked(account)} />
                <Initial name={account.name} tone="bg-[#06c755]/15 text-[#06c755]" />
                <span class="min-w-0 flex-1">
                  <span class="flex items-center gap-2">
                    <span class="truncate text-base font-semibold text-ink">{account.name}</span>
                    <AgeNote old={isOldAccount(`line:${account.lineUserId}`, isCrmLine(account.lineUserId))} />
                  </span>
                  <span class="block text-xs text-ink-gray">บัญชี LINE</span>
                </span>
                <Show when={on()}>
                  <CheckIcon class="size-5 shrink-0 text-[#06c755]" />
                </Show>
              </label>
            );
          }}
        </For>
      </fieldset>

      <div class="flex w-full flex-col gap-2">
        <p class="text-sm font-medium text-ink">Charmiss จะได้รับข้อมูลต่อไปนี้</p>
        <ul class="flex flex-col gap-2">
          <For each={LINE_SCOPES}>
            {(scope) => (
              <li class="flex items-center gap-2 text-sm text-ink">
                <CheckIcon class="size-4 shrink-0 text-[#06c755]" />
                {scope}
              </li>
            )}
          </For>
        </ul>
      </div>

      <div class="flex w-full flex-col gap-3">
        <button
          type="button"
          onClick={() => void allow()}
          disabled={busy()}
          class="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-pill bg-[#06c755] px-4 text-base font-medium text-white transition-opacity duration-150 disabled:opacity-60 lg:hover:opacity-90"
        >
          <Show when={busy()}>
            <span class="loading loading-spinner loading-sm" aria-hidden="true" />
          </Show>
          อนุญาต
        </button>
        <button
          type="button"
          onClick={() => props.onCancel()}
          disabled={busy()}
          class="flex min-h-[48px] w-full items-center justify-center rounded-pill border border-border bg-white px-4 text-base font-medium text-ink-gray transition-colors duration-150 lg:hover:bg-surface-gray"
        >
          ยกเลิก
        </button>
      </div>
    </Shell>
  );
}

/** Google sign-in: "เลือกบัญชี", tap an account to continue, or "ยกเลิก". */
export function GoogleLoginMock(props: { onPick: (account: MockGoogleAccount) => void; onCancel: () => void }) {
  useTitle("ลงชื่อเข้าใช้ด้วย Google");
  return (
    <Shell
      headerClass="border-b border-border"
      header={
        <>
          <img src={googleIcon} alt="" class="size-6" />
          <span class="text-base font-medium text-ink">ลงชื่อเข้าใช้ด้วย Google</span>
        </>
      }
      note="หน้าจำลองสำหรับ prototype ของจริงจะเปิดหน้าของ Google"
    >
      <div class="flex flex-col items-center gap-1 text-center">
        <h1 class="text-xl font-semibold text-ink">เลือกบัญชี</h1>
        <p class="text-sm leading-[1.75] text-ink-gray">เพื่อไปยัง Charmiss</p>
      </div>

      <ul class="flex w-full flex-col divide-y divide-border rounded-card border border-border">
        <For each={MOCK_GOOGLE_ACCOUNTS}>
          {(account) => (
            <li>
              <button
                type="button"
                onClick={() => props.onPick(account)}
                class="flex min-h-11 w-full items-center gap-3 p-3 text-left font-normal transition-colors duration-150 lg:hover:bg-surface-gray/60"
              >
                <Initial name={account.name} tone="bg-[#4285f4]/15 text-[#4285f4]" />
                <span class="min-w-0 flex-1">
                  <span class="flex items-center gap-2">
                    <span class="truncate text-base font-semibold text-ink">{account.name}</span>
                    <AgeNote old={isOldAccount(`google:${account.email}`, false)} />
                  </span>
                  <span class="block truncate text-sm text-ink-gray">{account.email}</span>
                </span>
              </button>
            </li>
          )}
        </For>
      </ul>

      <p class="text-center text-xs leading-[1.75] text-ink-gray">
        <Phrases text="Google จะแชร์ชื่อ อีเมล และรูปโปรไฟล์ของคุณ กับ Charmiss" />
      </p>

      <button
        type="button"
        onClick={() => props.onCancel()}
        class="flex min-h-[48px] w-full items-center justify-center rounded-pill border border-border bg-white px-4 text-base font-medium text-ink-gray transition-colors duration-150 lg:hover:bg-surface-gray"
      >
        ยกเลิก
      </button>
    </Shell>
  );
}

/**
 * Prototype remark on each test account: "บัญชีเก่า" when it is already a member (in the CRM, signed in on the
 * web before, or linked into another account), else "บัญชีใหม่". The real LINE / Google pages show no such thing.
 */
function isOldAccount(channelKey: string, inCrm: boolean): boolean {
  if (inCrm) return true;
  try {
    return resolveAccountKey(channelKey) !== channelKey || channelKey in readProfiles();
  } catch {
    return false;
  }
}

function AgeNote(props: { old: boolean }) {
  return (
    <span
      class="shrink-0 rounded-pill px-2 py-0.5 text-xs font-medium"
      classList={{ "bg-surface-pink text-brand-pink": props.old, "bg-surface-gray text-ink-gray": !props.old }}
    >
      {props.old ? "บัญชีเก่า" : "บัญชีใหม่"}
    </span>
  );
}
