import { Dialog } from "@kobalte/core/dialog";
import { signInLabel } from "~/lib/signInLabel";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { createSignal, For, Show } from "solid-js";
import { A } from "@solidjs/router";
import { useAuth } from "~/lib/auth";
import { useNavigationContent } from "~/lib/navigationContent";
import { NavIcon } from "./NavIcon";
import { ChevronIcon } from "./ChevronIcon";
import type { ResolvedNavigationItem } from "~/lib/navigationResolver";
import { pushToast } from "~/lib/toast";
import { CloseMark } from "./icons";
import coinMark from "~/assets/icons/charmiss-coin.png";

export function MobileMenu(props: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const auth = useAuth();
  const navigation = useNavigationContent();
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay class="fixed inset-0 z-40 bg-ink/40" />
        <div class="fixed inset-y-0 left-0 z-50 flex w-full max-w-[320px]">
          <Dialog.Content class="flex size-full flex-col gap-6 overflow-y-auto bg-white p-6 shadow-card">
            <div class="flex items-center justify-between">
              <CharmissWordmark class="h-6 text-brand-pink" />
              <Dialog.CloseButton class="group -mr-1.5 flex size-11 items-center justify-center">
                <CloseMark />
                <span class="sr-only">ปิดเมนู</span>
              </Dialog.CloseButton>
            </div>

            <Show
              when={auth.isAuthenticated()}
              fallback={
                <button
                  type="button"
                  class="flex min-h-[44px] items-center rounded-pill bg-surface-pink px-4 text-left text-ink"
                  onClick={() => {
                    props.onOpenChange(false);
                    auth.openAuthModal();
                  }}
                >
                  เข้าสู่ระบบ / สมัครสมาชิก
                </button>
              }
            >
              <MobileAccountRow onNavigate={() => props.onOpenChange(false)} />
            </Show>

            {/* Navigation Architecture (Blueprint v1 FINAL) — one resolved,
                already-filtered list from the standalone Navigation module,
                same source Header.tsx's desktop row reads. Nested items
                (`item.children`) render indented beneath their parent — the
                one place in the storefront that actually renders the
                parent/child relationship the data model supports. */}
            <nav aria-label="เมนูหลัก" class="flex flex-col gap-1">
              <For each={navigation.visibleTree()}>{(item) => <MobileNavRow item={item} depth={0} onNavigate={() => props.onOpenChange(false)} />}</For>
            </nav>

            <LanguageSwitcher tone="menu" />
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog>
  );
}

/**
 * Signed-in row: "[C] name | N คะแนน" + "v" (คะแนน Charmiss Club mark, no tier medal) — an accordion that reveals the same
 * two account actions as the desktop member badge (ดูโปรไฟล์ / ออกจากระบบ).
 */
function MobileAccountRow(props: { onNavigate: () => void }) {
  const auth = useAuth();
  const [expanded, setExpanded] = createSignal(false);
  return (
    <div class="flex flex-col gap-1">
      <button
        type="button"
        aria-expanded={expanded()}
        aria-controls="mobile-account-actions"
        onClick={() => setExpanded((v) => !v)}
        class="flex min-h-[44px] items-center gap-2 rounded-pill bg-surface-pink pl-2.5 pr-3 text-left font-medium text-ink"
      >
        <img src={coinMark} alt="" class="size-6 shrink-0" />
        <span class="min-w-0 truncate">{auth.user() ? signInLabel(auth.user()!) : ""}</span>
        <span aria-hidden="true" class="text-ink-placeholder">|</span>
        <span class="shrink-0 whitespace-nowrap">{(auth.user()?.coinBalance ?? 0).toLocaleString("th-TH")} คะแนน</span>
        <ChevronIcon class={`ml-auto size-5 text-ink-gray transition-transform duration-150 ${expanded() ? "rotate-180" : ""}`} />
      </button>
      <Show when={expanded()}>
        <div id="mobile-account-actions" class="flex flex-col gap-1">
          <A href="/account" class="flex min-h-[44px] items-center rounded-lg px-4 text-base font-medium text-ink lg:hover:bg-surface-pink" onClick={props.onNavigate}>
            ดูโปรไฟล์
          </A>
          <button
            type="button"
            class="flex min-h-[44px] items-center rounded-lg px-4 text-left text-base font-medium text-danger-strong lg:hover:bg-danger-soft"
            onClick={() => {
              auth.logout();
              props.onNavigate();
              pushToast("ออกจากระบบสำเร็จ", "success", "แล้วพบกันใหม่นะ");
            }}
          >
            ออกจากระบบ
          </button>
        </div>
      </Show>
    </div>
  );
}

export function MobileNavRow(props: { item: ResolvedNavigationItem; depth: number; onNavigate: () => void }) {
  return (
    <>
      <A
        href={props.item.href}
        class="flex min-h-[44px] items-center gap-3 rounded-lg px-2 text-base text-ink hover:bg-surface-pink"
        classList={{ "font-medium": props.depth === 0, "pl-6 text-sm text-ink-gray": props.depth > 0 }}
        onClick={props.onNavigate}
      >
        <NavIcon icon={props.item.icon} class="size-5 shrink-0 rounded-full text-brand-pink" />
        {props.item.label}
      </A>
      <For each={props.item.children}>{(child) => <MobileNavRow item={child} depth={props.depth + 1} onNavigate={props.onNavigate} />}</For>
    </>
  );
}

/**
 * Same vector paths as ~/assets/icons/logo-charmiss.svg (the wordmark Header
 * renders via <img>, always white) but inlined with `fill="currentColor"` so
 * this one instance — used only inside the Hamburger Menu drawer — can be
 * recolored with a Tailwind text-color class. logo-charmiss.svg itself is
 * untouched; Header's own <img> usage is unaffected.
 */
function CharmissWordmark(props: { class?: string }) {
  return (
    <svg viewBox="0 0 154 24" fill="none" xmlns="http://www.w3.org/2000/svg" class={props.class} role="img" aria-label="Charmiss">
      <g clip-path="url(#charmiss-wordmark-clip)">
        <path d="M1.38823e-10 15.8958L0.00530628 14.1694C0.0849005 13.7971 0.174046 13.4333 0.22817 13.0291C0.497729 10.989 1.26608 9.09773 2.51624 7.46071C3.16785 6.60657 3.87465 5.84922 4.68226 5.14506C5.48988 4.4409 6.28795 3.96968 7.22185 3.54846C9.68927 2.43797 11.6972 2.15716 14.4066 2.34862C16.6755 2.50818 18.6516 3.29956 19.9548 5.2025C20.6117 6.16195 20.6478 7.20011 20.5841 8.35421C20.5035 8.45632 20.2987 8.56801 20.1681 8.56482L17.6211 8.48398C17.3494 8.47547 17.1648 8.24677 17.1404 8.00638C17.0693 7.28095 16.6819 6.67677 16.0547 6.30023C15.3394 5.8705 14.5137 5.64393 13.6754 5.65031C12.8826 5.65669 12.1832 5.95134 11.5624 6.42893C10.6242 7.15118 9.78585 7.96809 9.21701 9.02008C8.6694 10.0338 8.25445 11.0751 7.88832 12.1654C7.40333 13.611 7.41606 15.1682 7.69836 16.6659C7.92865 17.8923 8.60467 18.9985 9.65319 19.6825C11.226 20.7089 13.2551 20.6047 14.7589 19.5112C15.4901 18.9794 16.0653 18.3486 16.5736 17.6051L17.0024 17.0679C17.221 16.7946 17.6338 16.801 17.8875 17.0626C18.3587 17.5487 18.7471 18.0891 19.1578 18.6369C19.2852 18.8071 19.3414 19.0241 19.2003 19.2198C16.753 22.6193 13.218 24.4957 8.97505 23.8883L7.23777 23.6394C6.06296 23.4713 4.95819 23.1363 3.91073 22.5853C2.46742 21.8258 1.39555 20.6249 0.811861 19.1028C0.494546 18.2752 0.36295 17.4402 0.170862 16.5744L-0.00212251 15.8968L1.38823e-10 15.8958Z" fill="currentColor"/>
        <path d="M118.138 0L118.922 0.325489C120.044 0.774365 120.7 1.7636 120.82 2.95067C120.967 4.4175 120.213 5.76306 118.832 6.30448C117.715 6.74272 116.494 6.57466 115.571 5.81518C114.696 5.09613 114.234 3.97288 114.42 2.80388C114.621 1.46044 115.604 0.402074 116.928 0.108496L117.121 0H118.138Z" fill="currentColor"/>
        <path d="M89.3992 19.107L90.9699 13.8545C91.1354 13.3014 90.9444 12.7632 90.5528 12.443C90.1166 12.0867 89.5594 12.0335 89.0405 12.3228C88.373 12.6951 87.8678 13.3333 87.6863 14.1141L85.4927 23.5128C85.4205 23.8224 85.221 23.8989 84.9334 23.8989L79.2907 23.9096L78.7505 23.8575L82.0447 9.45619L82.1816 8.71799C82.2378 8.41484 82.4925 8.26167 82.8014 8.26805L84.5291 8.30422C85.5681 8.32655 86.7057 8.29358 87.4645 9.08603C87.8614 9.4998 88.1002 10.0157 88.1554 10.606L88.27 11.8346C88.2721 11.858 88.3347 11.9016 88.3666 11.9165L89.3281 10.5039C90.3617 8.98604 92.1245 8.24997 93.952 8.28507C95.1109 8.30741 96.1891 8.82436 96.8959 9.73488C97.3671 10.3412 97.5942 11.0602 97.6664 11.8208C97.6918 12.0909 97.7311 12.3218 97.8288 12.6143L98.699 11.1166C99.6212 9.52852 100.937 8.6563 102.741 8.32655C104.374 8.02872 106.249 8.71161 107.031 10.1986C107.52 11.1272 107.69 12.1718 107.469 13.2025L107.07 15.0565L105.908 19.9452C105.716 20.7526 106.615 20.96 106.7 21.1376L107.22 22.229C106.866 22.7087 106.444 23.1022 105.89 23.366C104.277 24.134 102.403 24.1755 100.773 23.4448C99.6477 22.9395 98.9993 21.8545 99.0312 20.6313C99.046 20.0792 99.1139 19.5612 99.271 19.0251L100.772 13.913C100.938 13.3472 100.868 12.8621 100.421 12.4707C100.022 12.1207 99.5151 12.0197 99.0131 12.2601C98.3498 12.5792 97.8617 13.1291 97.5857 13.8269L97.1273 15.4533L96.0787 20.042C95.9684 20.5228 96.3907 20.8366 96.7516 21.0515C97.2207 21.3301 97.4138 22.1066 97.1007 22.5587C96.8259 22.9555 96.3982 23.2182 95.9684 23.4182C94.3924 24.1521 92.5989 24.1691 91.0134 23.4767C89.3058 22.731 88.8813 20.8323 89.3971 19.106L89.3992 19.107Z" fill="currentColor"/>
        <path d="M37.2756 23.8245C35.6922 24.0415 34.2892 23.917 33.0305 22.9448C32.2325 22.3289 31.8324 21.3429 32.086 20.3324L33.3309 15.3745C33.5272 14.6055 33.68 13.8822 33.7819 13.0897C33.5824 12.3047 32.7472 11.9059 31.9979 12.1994C31.2296 12.5611 30.647 13.2036 30.4464 14.0577L28.2209 23.5267C28.1615 23.8192 27.9737 23.9096 27.6967 23.9096L21.4416 23.9043L23.527 14.8321L26.2629 2.65922C26.3011 2.49009 26.4179 2.27417 26.5696 2.22843C28.084 1.76998 29.8723 1.64446 31.3495 2.19864C32.1953 2.51562 32.6665 3.31126 32.5275 4.22178C32.3248 5.55458 31.9979 6.83952 31.6997 8.167L31.0502 11.0634L32.7812 9.56788C33.9485 8.6414 35.3738 8.15955 36.8627 8.2372C38.9672 8.41484 40.4063 9.92102 40.4593 12.025C40.4742 12.6313 40.4243 13.2121 40.2853 13.8109L38.8855 19.7942C38.7773 20.2569 38.8972 20.7004 39.3779 20.8781C39.587 20.9557 39.7377 21.1174 39.8321 21.3397L40.0433 21.8396C40.1452 22.0811 40.1357 22.347 39.9372 22.5406C39.2145 23.2427 38.3008 23.683 37.2745 23.8245H37.2756Z" fill="currentColor"/>
        <path d="M46.1487 23.8638C44.5813 23.6937 43.2441 22.7044 42.6423 21.2748C42.3261 20.5239 42.2911 19.7357 42.3866 18.9379C42.6243 16.9531 44.1217 15.566 46.0522 15.1948C48.1948 14.7831 50.3025 15.1905 52.3688 15.8149C52.4441 15.8373 52.6129 15.8319 52.6733 15.7968C52.7338 15.7617 52.7933 15.6479 52.8209 15.5586L53.4406 13.5354C53.6529 12.843 53.7452 12.1356 53.707 11.4166C53.6593 10.5124 53.049 9.81572 52.1671 9.66467C51.7681 9.5966 51.3882 9.6083 50.9626 9.62957L51.2364 10.6082C51.4699 11.441 51.2205 12.4335 50.4479 12.9217C49.3325 13.6269 47.9444 13.5897 46.7982 12.9961C46.4172 12.7983 46.118 12.5537 45.9429 12.1537C45.6266 11.4304 45.7009 10.5443 46.2315 9.92847C46.8258 9.23813 47.6409 8.79564 48.5366 8.61481L50.9233 8.2872C54.2185 8.01489 58.9008 8.87648 59.3678 12.6962C59.4622 13.4674 59.4527 14.2236 59.2966 14.9874L58.8806 17.0243L58.2736 19.9197C58.1961 20.2867 58.3702 20.5973 58.6716 20.7728L59.025 20.9781C59.3731 21.5216 59.6554 22.2087 59.2096 22.6119C58.2991 23.4373 57.1518 23.9309 55.9123 23.9404C54.7067 23.9489 52.7296 23.4065 52.183 22.3172L51.6874 21.3291L50.9806 22.1736C49.7867 23.6001 48.0325 24.067 46.1466 23.8617L46.1487 23.8638ZM51.7628 19.4091L52.3815 17.2583C52.4112 17.1562 52.2902 16.9882 52.1894 16.9765L51.0252 16.8424C50.3057 16.7595 49.6318 17.1339 49.2391 17.7242C48.6204 18.655 48.4973 19.7335 49.2879 20.5313C49.6063 20.8525 50.0202 20.8653 50.4214 20.7494C51.1059 20.5515 51.5601 20.1112 51.7617 19.4091H51.7628Z" fill="currentColor"/>
        <path d="M135.123 21.4237C132.911 24.0457 127.858 23.9575 124.671 23.4309C123.486 23.2352 122.399 22.8438 121.383 22.2311C120.199 21.5163 119.373 20.2696 120.169 19.039C120.702 18.2146 121.329 17.4817 121.98 16.7361C122.022 16.6871 122.173 16.6265 122.229 16.6478C122.285 16.6691 122.364 16.7712 122.387 16.8446C122.659 17.703 122.904 18.5284 123.314 19.3283C123.8 20.2782 124.463 21.0834 125.378 21.6439C126.446 22.2981 127.72 22.5076 128.945 22.2747C129.475 22.1736 129.895 21.7992 130.084 21.3855C130.328 20.8515 130.273 20.2771 129.956 19.8091C129.772 19.5357 129.527 19.274 129.23 19.1081L124.524 16.4914C123.919 16.1553 123.394 15.7756 122.898 15.3139C122.055 14.53 121.695 13.4737 121.794 12.325C121.956 10.4422 122.961 9.27749 124.706 8.60418C125.882 8.14998 127.096 7.92235 128.374 7.8947C129.745 7.86491 131.074 7.9766 132.416 8.22444C133.432 8.41165 134.373 8.74033 135.25 9.26366C136.128 9.78806 136.959 10.8986 136.491 11.6867L135.258 13.7631C135.18 13.896 135.077 13.9981 134.945 14.0928L134.22 12.7877C133.731 11.9059 133.029 11.173 132.206 10.5848C131.572 10.1316 130.883 9.82742 130.12 9.67744C129.616 9.57851 129.099 9.62425 128.613 9.76891C128.098 9.92208 127.724 10.3252 127.609 10.8422C127.338 12.0569 128.357 12.9525 129.416 13.4791L133.25 15.3873C134.429 15.9734 135.734 17.0031 135.929 18.338C136.088 19.424 135.838 20.5728 135.12 21.4227L135.123 21.4237Z" fill="currentColor"/>
        <path d="M141.897 23.3905C140.7 23.1735 139.622 22.7842 138.631 22.1471C137.528 21.4386 136.775 20.0441 137.588 19.0007L139.303 16.7999L139.686 16.5946L140.665 19.2357C141.43 20.9121 142.903 22.0598 144.729 22.346C145.321 22.4385 145.891 22.4332 146.466 22.2832C146.972 22.1513 147.33 21.8194 147.498 21.327C147.731 20.6419 147.575 19.9314 147.04 19.4283C146.772 19.1751 146.468 18.9943 146.133 18.8092L141.711 16.368C140.638 15.7756 139.603 14.9693 139.318 13.7567C139.163 13.0993 139.159 12.4388 139.261 11.774C139.42 10.7337 139.991 9.8689 140.851 9.27111C142.565 8.08084 144.988 7.76705 147.066 7.92022C148.515 8.02659 149.915 8.24997 151.309 8.63396C152.753 9.03284 154.642 10.4561 153.786 11.9239L152.481 14.03C152.436 14.0588 152.318 14.1205 152.287 14.0886L152.151 13.9513C151.533 12.1101 150.172 10.6826 148.366 9.95931C147.588 9.59021 146.725 9.51576 145.913 9.80721C145.28 10.0348 144.903 10.6443 144.95 11.3091C145.015 12.2409 145.787 13.011 146.595 13.412L150.235 15.215C151.714 15.9479 153.076 16.6808 153.344 18.4412C153.694 20.7345 152.025 22.4023 149.958 23.0852C148.687 23.5043 147.393 23.7032 146.042 23.7224C144.691 23.7415 143.298 23.6469 141.896 23.3926L141.897 23.3905Z" fill="currentColor"/>
        <path d="M76.1048 14.8033C75.0913 14.881 74.2115 14.4832 73.7032 13.629L73.0558 12.5419C72.8839 12.2537 72.6324 11.9505 72.2949 11.8378C71.8014 11.6729 71.2114 12.008 71.0798 12.5185L70.3199 15.483L68.519 23.6043C68.4733 23.7554 68.3481 23.9053 68.1783 23.9043L61.7365 23.8947L65.2503 8.59673C65.2896 8.42441 65.4806 8.29251 65.6387 8.29251H68.2367C69.4508 8.29464 70.5131 8.73182 70.9344 9.88911L71.3037 10.9039L71.8704 10.0093C72.9274 8.33932 75.0807 7.77875 76.8021 8.74777C77.6872 9.24664 78.2358 10.071 78.4131 11.073C78.723 12.8313 78.0459 14.6523 76.107 14.8023L76.1048 14.8033Z" fill="currentColor"/>
        <path d="M116.954 21.0121L116.303 23.6266C116.204 23.8064 116.056 23.8968 115.843 23.8968L109.531 23.9L111.814 14.3151L113.093 8.62332C113.167 8.29358 113.404 8.20742 113.705 8.20848L115.49 8.21593L117.086 8.32443C117.57 8.3574 118.01 8.57439 118.4 8.85521C119.049 9.3211 119.357 10.0944 119.193 10.8805L118.446 14.4651L116.954 21.011V21.0121Z" fill="currentColor"/>
      </g>
      <defs>
        <clipPath id="charmiss-wordmark-clip">
          <rect width="154" height="24" fill="white"/>
        </clipPath>
      </defs>
    </svg>
  );
}
