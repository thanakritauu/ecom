// @refresh reload
import { mount, StartClient } from "@solidjs/start/client";
import { runAccountLinkReset } from "./lib/accountLinkReset";
import { runLegacyCopyCleanup } from "./lib/legacyCopyCleanup";

runAccountLinkReset();
runLegacyCopyCleanup();

mount(() => <StartClient />, document.getElementById("app")!);
