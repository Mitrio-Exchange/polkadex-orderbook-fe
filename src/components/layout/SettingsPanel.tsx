import { Modal, Segmented, Select } from "@/ui";
import { useTheme, useUpDown } from "@/lib/theme";
import { LegalLinks } from "@/components/common/LegalLinks";

/**
 * In-app settings - moved here (post-connect) instead of cluttering the top-level menu.
 * Unlike the old static block, these controls are wired and take effect immediately.
 */
export function SettingsPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { theme, setTheme } = useTheme();
  const { updown, setUpDown } = useUpDown();

  return (
    <Modal open={open} onClose={onClose} title="Settings">
      <div className="flex flex-col divide-y divide-border">
        <Row label="Language">
          <Select className="w-40" defaultValue="en">
            <option value="en">English</option>
            <option value="es">Español</option>
            <option value="zh">中文</option>
            <option value="ko">한국어</option>
          </Select>
        </Row>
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
        <Row label="Up / Down colors">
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
