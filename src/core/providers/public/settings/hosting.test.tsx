import { render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SettingProvider } from "./provider";

const toast = { onError: vi.fn(), onSuccess: vi.fn(), onInfo: vi.fn() };
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
it("retains the hosted announcement read", () => {
  vi.stubEnv("MODE", "production");
  const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => [] });
  vi.stubGlobal("fetch", fetch);
  render(<SettingProvider defaultToast={toast}><div /></SettingProvider>);
  expect(fetch).toHaveBeenCalledWith("/api/announcements");
});
it("does not request a nonexistent app server on IPFS", () => {
  vi.stubEnv("MODE", "ipfs");
  const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => [] });
  vi.stubGlobal("fetch", fetch);
  render(<SettingProvider defaultToast={toast}><div /></SettingProvider>);
  expect(fetch).not.toHaveBeenCalled();
});
