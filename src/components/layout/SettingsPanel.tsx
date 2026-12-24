import { useState } from "react";
import { ORDER_OPTIONS as O } from "@/copy/orderOptions";
import { saveSkipAdvancedReview, useSkipAdvancedReview } from "@/lib/trade/orderReviewPreference";
import { SHELL } from "@/copy/shell";
import { Modal, Segmented } from "@/ui";
import { useTheme, useUpDown } from "@/lib/theme";
import { LegalLinks } from "@/components/common/LegalLinks";

/**
 * In-app settings - moved here (post-connect) instead of cluttering the top-level menu.
 * Unlike the old static block, these controls are wired and take effect immediately.
 *
 * There is no language control. The app has one language and no translations,
 * so a language select changed nothing (review 2026-11-18, 3.1 C8). A control
 * that does nothing is worse than no control (learnings 5.8a).
 */
export function SettingsPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const skip = useSkipAdvancedReview();
  const [failed, setFailed] = useState(false);
  const { theme, setTheme } = useTheme();
  const { updown, setUpDown } = useUpDown();

  return (
    <Modal open={open} onClose={onClose} title={SHELL.settings}>
      <div className="flex flex-col divide-y divide-border">
        <Row label={SHELL.appearance}>
          <Segmented
            className="w-44"
            value={theme}
            onChange={(v) => setTheme(v as "dark" | "light")}
            items={[
              { value: "dark", label: SHELL.dark },
              { value: "light", label: SHELL.light },
            ]}
          />
        </Row>
        <Row label={SHELL.priceColors}>
          <Segmented
            className="w-44"
            value={updown}
            onChange={(v) => setUpDown(v as "greenup" | "redup")}
            items={[
              { value: "greenup", label: SHELL.greenUp },
              { value: "redup", label: SHELL.redUp },
            ]}
          />
        </Row>
        <div className="py-3.5">
          <label className="flex items-center justify-between gap-2 text-sm font-semibold">
            {O.skipReview}<input type="checkbox" checked={skip} onChange={e => setFailed(!saveSkipAdvancedReview(e.target.checked))} />
          </label>
          <p className="text-xs text-muted mt-1">{O.skipHelp}</p>
          {failed && <p role="alert" className="text-xs text-failure">{O.settingFailed}</p>}
        </div>
      </div>
      <LegalLinks className="pt-4 border-t border-border" />
    </Modal>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between py-3.5">
      <span className="text-sm font-semibold">{label}</span>
      {children}
    </div>
  );
}
