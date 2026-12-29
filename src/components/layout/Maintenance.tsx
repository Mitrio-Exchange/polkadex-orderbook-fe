import { EXIT_PATH } from "@/lib/routes/appPaths";
import { EXIT_RECOVERY } from "@/copy/exitRecovery";
import { routeHref } from "@/config/hosting";
import { SHELL } from "@/copy/shell";
import { RiToolsLine } from "@remixicon/react";

import { LegalLinks } from "@/components/common/LegalLinks";
import { Logo } from "./Logo";

// Settings lives in the unavailable shell. Read only the display preference.
function maintenanceTheme() {
  try {
    return localStorage.getItem("nova-theme") === "light" ? "light" : "dark";
  } catch {
    // A blocked preference must never hide the independent exit.
    return "dark";
  }
}

/**
 * What the whole app renders while the exchange is deliberately closed.
 *
 * DELIBERATELY NOT INSIDE AppShell. The shell carries the market nav, the
 * connect button and the settings panel, all of which lead somewhere that is
 * not working. A maintenance notice framed by a full navigation invites the
 * user to go and find out for themselves, one dead route at a time.
 *
 * NO RETRY BUTTON EITHER. The flag is baked into the served config, so retrying
 * cannot help until an operator changes it - and a button that cannot succeed
 * is the "does nothing" defect with the stakes raised, because the person
 * pressing it is already worried about their money. Reloading is what the
 * browser is for, and anyone who wants to will.
 */
export function Maintenance({ message }: { message: string }) {
  return (
    <main data-theme={maintenanceTheme()} className="bg-bg text-text min-h-dvh flex flex-col items-center justify-center gap-5 px-6 text-center">
      <Logo />
      <RiToolsLine className="w-8 h-8 text-muted" aria-hidden="true" />
      <h1 className="text-lg font-bold">{SHELL.unavailable}</h1>
      {/*
        role="status" rather than "alert". This is not an error and it is not
        urgent - it is the state of the page, and "alert" interrupts whatever a
        screen reader was saying to announce something the user cannot act on.
      */}
      <p role="status" className="text-sm text-muted max-w-md leading-relaxed">
        {message}
      </p>
      <a className="text-text underline" href={routeHref(EXIT_PATH)}>{EXIT_RECOVERY.title}</a>
      <LegalLinks />
    </main>
  );
}
