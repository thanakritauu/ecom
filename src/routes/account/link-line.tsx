import { onMount } from "solid-js";
import { useNavigate } from "@solidjs/router";
import { useAuth } from "~/lib/auth";
import { LineLoginMock } from "~/components/shared/ProviderLoginMock";

/** What LINE hands back to the profile page (router state, never the URL). */
export type LineLinkReturn = { lineUserId?: string; cancelled?: boolean };

/**
 * "เชื่อมบัญชี LINE" on the profile leaves Charmiss for LINE Login (mocked here; the real one is on LINE's own
 * site). "อนุญาต" returns to the profile with the LINE account picked, which then shows "ยืนยันการรวมบัญชี".
 */
export default function LinkLinePage() {
  const auth = useAuth();
  const navigate = useNavigate();
  onMount(() => {
    // Signed out (or the session ended): nothing to link to.
    if (!localStorage.getItem("charmiss:auth")) navigate("/account/profile", { replace: true });
  });
  const back = (state: LineLinkReturn) => navigate("/account/profile", { replace: true, state });
  return (
    <main>
      <LineLoginMock
        purpose="link"
        onAllow={async (account) => back({ lineUserId: await auth.proveLine(account.lineUserId) })}
        onCancel={() => back({ cancelled: true })}
      />
    </main>
  );
}
