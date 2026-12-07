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
  const { theme, setTheme } = useTheme();
  const { updown, setUpDown } = useUpDown();

  return (
    <Modal open={open} onClose={onClose} title="Settings">
      <div className="flex flex-col divide-y divide-border">
        <Row label="Appearance">
          <Segmented
            className="w-44"
            value={theme}
            onChange={(v) => setTheme(v as "dark" | "light")}
            items={[
              { value: "dark", label: "Dark" },
              { value: "light", label: "Light" },
            ]}
          />
        </Row>
        <Row label={SHELL.priceColors}>
          <Segmented
            className="w-44"
            value={updown}
            onChange={(v) => setUpDown(v as "greenup" | "redup")}
            items={[
              { value: "greenup", label: "🟢 Up" },
              { value: "redup", label: "🔴 Up" },
            ]}
          />
        </Row>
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
