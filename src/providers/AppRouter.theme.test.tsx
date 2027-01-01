import { afterEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { LEGAL_COPY } from "@/copy/legal";
import { LEGAL_DOCS } from "@/config/legal";
import { LEGAL } from "@/lib/routes/legal";
import { SHELL } from "@/copy/shell";
import { DEMO } from "@/copy/demo";
import { HELP } from "@/copy/help";
import { EXIT_RECOVERY } from "@/copy/exitRecovery";
import { EXIT_STATUS } from "@/copy/exitStatus";
import { AppRouter } from "./AppRouter";

const read = vi.hoisted(() => vi.fn());
vi.mock("@/core/utils/orderbookService/venue/exitRecovery", () => ({ readExitGate: read }));

const unavailable = { state: "unavailable", reason: EXIT_STATUS.unreadable };
const theme = "nova-theme";

afterEach(() => {
  history.replaceState(null, "", "/");
  document.documentElement.removeAttribute("data-theme");
  vi.unstubAllEnvs();
  read.mockReset();
});

for (const [mode, prefix] of [["production", ""], ["ipfs", "/nested/#"]] as const) {
  for (const route of ["/help?topic=waits", "/exit", "/demo"]) {
    it.each(["light", "dark", "other", null, "blocked"])(
      `reads the theme before opening ${prefix}${route} without the live exchange, preference %s`,
      async saved => {
        history.replaceState(null, "", prefix + route);
        const expected = saved === "light" ? "light" : "dark";
        document.documentElement.dataset.theme = "dark";
        const get = Storage.prototype.getItem;
        const reads = vi.spyOn(Storage.prototype, "getItem").mockImplementation(function (this: Storage, key) {
          if (key !== theme) return get.call(this, key);
          if (saved === "blocked") throw new DOMException("Denied", "SecurityError");
          return saved;
        });
        const writes = vi.spyOn(Storage.prototype, "setItem");
        const Live = vi.fn(() => null);
        read.mockResolvedValue(unavailable);
        const open = () => render(<AppRouter mode={mode}><Live /></AppRouter>);
        const check = () => {
          expect(document.documentElement).toHaveAttribute("data-theme", expected);
          expect(Live).not.toHaveBeenCalled();
          expect(writes.mock.calls.some(([key]) => key === theme)).toBe(false);
        };
        const view = open();
        const recovery = route === "/exit";
        const title = recovery ? EXIT_RECOVERY.title : route === "/demo" ? DEMO.title : HELP.title;
        if (recovery) expect(screen.getByText(EXIT_RECOVERY.checking)).toBeVisible();
        check();
        expect(await screen.findByRole("heading", { name: title, level: 1 }, { timeout: 5000 })).toBeVisible();
        if (recovery) {
          expect(await screen.findByText(EXIT_STATUS.unreadable)).toBeVisible();
          check();
          fireEvent.click(screen.getByRole("button", { name: EXIT_RECOVERY.again }));
          expect(screen.getByText(EXIT_RECOVERY.checking)).toBeVisible();
          check();
          expect(await screen.findByText(EXIT_STATUS.unreadable)).toBeVisible();
          expect(read).toHaveBeenCalledTimes(2);
        } else if (route === "/demo") {
          expect(screen.getByText(DEMO.label)).toBeVisible();
          expect(read).not.toHaveBeenCalled();
        } else {
          expect(screen.getByRole("searchbox", { name: HELP.search })).toBeVisible();
          expect(read).not.toHaveBeenCalled();
        }
        expect(reads).toHaveBeenCalledWith(theme);
        check();
        view.unmount();
        document.documentElement.dataset.theme = "dark";
        open();
        expect(await screen.findByRole("heading", { name: title, level: 1 })).toBeVisible();
        if (recovery) expect(await screen.findByText(EXIT_STATUS.unreadable)).toBeVisible();
        check();
      },
    );
  }
}

it("uses the saved theme before eligibility without starting a recovery check", async () => {
  vi.stubEnv("VITE_NETWORK", "mainnet");
  localStorage.setItem(theme, "light");
  history.replaceState(null, "", "/exit");
  read.mockResolvedValue(unavailable);
  const Live = vi.fn(() => null);
  render(<AppRouter mode="production"><Live /></AppRouter>);
  expect(screen.getByRole("heading", { name: LEGAL_COPY.accessTitle })).toBeVisible();
  expect(read).not.toHaveBeenCalled();
  expect(document.documentElement.dataset.theme).toBe("light");
  fireEvent.click(screen.getByRole("button", { name: LEGAL_COPY.confirm }));
  expect(await screen.findByText(EXIT_STATUS.unreadable)).toBeVisible();
  expect(document.documentElement.dataset.theme).toBe("light");
  expect(read).toHaveBeenCalledTimes(1);
  expect(Live).not.toHaveBeenCalled();
});

it("leaves a live page's appearance alone and reads storage only on the standalone routes", () => {
  history.replaceState(null, "", "/markets");
  document.documentElement.dataset.theme = "light";
  const reads = vi.spyOn(Storage.prototype, "getItem");
  const Live = vi.fn(() => null);
  render(<AppRouter mode="production"><Live /></AppRouter>);
  expect(Live).toHaveBeenCalled();
  expect(reads).not.toHaveBeenCalledWith(theme);
  expect(document.documentElement.dataset.theme).toBe("light");
});

it("falls back to dark if even obtaining local storage throws", () => {
  history.replaceState(null, "", "/help");
  document.documentElement.dataset.theme = "light";
  const block = vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
    throw new DOMException("Denied", "SecurityError");
  });
  try {
    render(<AppRouter mode="production">{null}</AppRouter>);
    expect(screen.getByRole("heading", { name: HELP.title, level: 1 })).toBeVisible();
    expect(document.documentElement.dataset.theme).toBe("dark");
  } finally {
    block.mockRestore();
  }
});

for (const [mode, network, prefix] of [
  ["production", "mainnet", ""],
  ["ipfs", "testnet", "/nested/#"],
  ["ipfs", "mainnet", "/nested/#"],
] as const) {
  for (const key of ["root", "terms", "risks", "privacy"] as const) {
    const path = prefix + LEGAL[key];
    const title = key === "root" ? LEGAL_COPY.title : LEGAL_DOCS[key].title;
    it.each(["light", "dark", null, "unknown", "blocked"])(
      `themes the standalone ${network} ${path} from first render, preference %s`,
      async saved => {
        vi.stubEnv("VITE_NETWORK", network);
        history.replaceState(null, "", path + "?from=link");
        const original = location.href;
        const expected = saved === "light" ? "light" : "dark";
        document.documentElement.dataset.theme = expected === "light" ? "dark" : "light";
        if (saved === "blocked") {
          vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
            throw new DOMException("Unavailable", "SecurityError");
          });
        } else if (saved === null) localStorage.removeItem(theme);
        else localStorage.setItem(theme, saved);
        const writes = vi.spyOn(Storage.prototype, "setItem");
        const Live = vi.fn(() => null);
        render(<AppRouter mode={mode}><Live /></AppRouter>);
        expect.soft(document.documentElement.dataset.theme).toBe(expected);
        expect(await screen.findByRole("heading", { name: title, level: 1 })).toBeVisible();
        expect(document.documentElement.dataset.theme).toBe(expected);
        expect(location.href).toBe(original);
        expect(writes).not.toHaveBeenCalled();
        expect(Live).not.toHaveBeenCalled();
        expect(read).not.toHaveBeenCalled();
      },
    );
  }
}

for (const [mode, prefix] of [["production", ""], ["ipfs", "/nested/#"]] as const) {
  it(`uses the saved theme on the ${mode} Terms link without reversing a declined answer`, async () => {
    vi.stubEnv("VITE_NETWORK", "mainnet");
    history.replaceState(null, "", prefix + "/markets");
    document.documentElement.dataset.theme = "dark";
    localStorage.setItem(theme, "light");
    const writes = vi.spyOn(Storage.prototype, "setItem");
    const Live = vi.fn(() => null);
    render(<AppRouter mode={mode}><Live /></AppRouter>);
    fireEvent.click(screen.getByRole("button", { name: LEGAL_COPY.decline }));
    for (const key of ["terms", "risks", "privacy"] as const) {
      const title = LEGAL_DOCS[key].title;
      fireEvent.click(screen.getByRole("link", { name: title }));
      expect(await screen.findByRole("heading", { name: title, level: 1 })).toBeVisible();
      const heading = screen.getByRole("heading", { name: title, level: 1 });
      expect.soft(heading).toHaveFocus();
      expect.soft(heading.nextElementSibling).toHaveTextContent(/Last updated/);
      expect.soft(heading.nextElementSibling?.nextElementSibling).toHaveTextContent(/interim wording/i);
      expect.soft(document.documentElement.dataset.theme).toBe("light");
      expect(location.pathname + location.hash).toBe(prefix + LEGAL[key]);
    }
    fireEvent.click(screen.getByRole("link", { name: SHELL.backToMarkets }));
    expect(screen.getByRole("alert")).toHaveTextContent(LEGAL_COPY.declined);
    expect(writes).not.toHaveBeenCalled();
    expect(Live).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
  });
}

it("leaves ordinary testnet legal visits under the app's theme and providers", () => {
  vi.stubEnv("VITE_NETWORK", "testnet");
  history.replaceState(null, "", LEGAL.terms);
  document.documentElement.dataset.theme = "light";
  localStorage.setItem(theme, "dark");
  const reads = vi.spyOn(Storage.prototype, "getItem");
  const Live = vi.fn(() => null);
  render(<AppRouter mode="production"><Live /></AppRouter>);
  expect(Live).toHaveBeenCalled();
  expect(reads).not.toHaveBeenCalledWith(theme);
  expect(document.documentElement.dataset.theme).toBe("light");
});

it("matches encoded Legal links like the router and checks the current preference for the next document", async () => {
  vi.stubEnv("VITE_NETWORK", "mainnet");
  history.replaceState(null, "", "/%74ERMS/?source=help");
  document.documentElement.dataset.theme = "dark";
  localStorage.setItem(theme, "light");
  const Live = vi.fn(() => null);
  render(<AppRouter mode="production"><Live /></AppRouter>);
  expect(await screen.findByRole("heading", { name: LEGAL_DOCS.terms.title, level: 1 })).toBeVisible();
  expect(document.documentElement.dataset.theme).toBe("light");
  // A reader can change their preference in another tab while this one stays open.
  localStorage.setItem(theme, "dark");
  fireEvent.click(screen.getByRole("link", { name: LEGAL_DOCS.privacy.title }));
  expect(await screen.findByRole("heading", { name: LEGAL_DOCS.privacy.title, level: 1 })).toBeVisible();
  expect(document.documentElement.dataset.theme).toBe("dark");
  expect(Live).not.toHaveBeenCalled();
});

it("does not treat a child of a legal path as a standalone document", () => {
  vi.stubEnv("VITE_NETWORK", "mainnet");
  history.replaceState(null, "", "/nested/#/terms/extra");
  document.documentElement.dataset.theme = "dark";
  localStorage.setItem(theme, "light");
  const reads = vi.spyOn(Storage.prototype, "getItem");
  const Live = vi.fn(() => null);
  render(<AppRouter mode="ipfs"><Live /></AppRouter>);
  expect(screen.getByRole("heading", { name: LEGAL_COPY.accessTitle })).toBeVisible();
  expect(reads).not.toHaveBeenCalledWith(theme);
  expect(document.documentElement.dataset.theme).toBe("dark");
  expect(Live).not.toHaveBeenCalled();
});
