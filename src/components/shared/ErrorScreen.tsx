import { onMount } from "solid-js";
import logo from "~/assets/icons/logo-charmiss-pink.svg";
import { WarningIcon } from "../checkout/WarningIcon";
import { Button } from "./Button";

/**
 * Shown when a page throws (the app-wide ErrorBoundary in `app.tsx`), in place of the framework's
 * bare "Error | Uncaught Client Exception" line. It stands alone (no Header / Footer: those may be
 * what broke), on the site background with the same card, icon and buttons as the payment alerts.
 * "ลองอีกครั้ง" reloads the page; "กลับหน้าแรก" starts clean from Home.
 */
export function ErrorScreen(props: { error: unknown }) {
  onMount(() => console.error(props.error));
  return (
    <main class="flex min-h-dvh flex-col items-center justify-center gap-8 px-4 py-10">
      <a href="/" class="shrink-0" aria-label="Charmiss หน้าแรก">
        <img src={logo} alt="Charmiss" class="h-8 w-auto" />
      </a>
      <section
        role="alert"
        class="flex w-full max-w-[400px] flex-col items-center gap-4 rounded-card bg-white px-5 pb-6 pt-8 text-center shadow-card sm:max-w-[460px] sm:px-8 sm:pb-8"
      >
        <span class="flex size-16 shrink-0 items-center justify-center rounded-pill bg-surface-pink text-brand-pink ring-2 ring-brand-pink" aria-hidden="true">
          <WarningIcon class="size-8" />
        </span>
        <div class="flex flex-col gap-1">
          <h1 class="text-2xl font-bold leading-[1.75] text-ink">เกิดข้อผิดพลาด</h1>
          <p class="text-balance text-sm leading-[1.75] text-ink-gray sm:text-base sm:leading-[1.75]">ขออภัย หน้านี้โหลดไม่สำเร็จ ลองอีกครั้ง หรือกลับไปหน้าแรก</p>
        </div>
        <div class="mt-1 flex w-full flex-col gap-2">
          <Button type="button" variant="primary" size="lg" class="w-full" onClick={() => window.location.reload()}>
            ลองอีกครั้ง
          </Button>
          <Button type="button" variant="outline" size="lg" class="w-full" onClick={() => window.location.assign("/")}>
            กลับหน้าแรก
          </Button>
        </div>
      </section>
    </main>
  );
}
