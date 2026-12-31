import type { ReactNode } from "react";
import { SHELL } from "@/copy/shell";

/** Dismissing the explanation keeps a way to connect and a way back to the guide. */
export function ConnectPrompt({ children }: { children: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface-2 px-[16px] py-3 md:px-4">
      <p className="min-w-0 text-sm text-muted [overflow-wrap:anywhere]">{SHELL.connectPrompt}</p>
      {children}
    </div>
  );
}
