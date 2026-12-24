import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import { UNLOCK as T } from "@/copy/unlock";
import { isLockedOut, onKeyOpened, setLockedOut } from "@/lib/account/lockedOut";
import { LockedNotice } from "./LockedNotice";

const { key } = vi.hoisted(() => ({ key: { address: "key", meta: {}, isLocked: true, unlock(password: string) {
  if (password !== "right") throw new Error("wrong"); key.isLocked = false; } } }));
vi.mock("@aksumite/react-providers", () => ({ useUserAccounts: () => ({ wallet: { getPair: () => key } }) }));
vi.mock("@orderbook/core/providers/user/profile", () => ({ useProfile: () => ({ selectedAddresses: { mainAddress: "main", tradeAddress: "key" } }) }));

let started: ReturnType<typeof vi.fn>;
const show = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><LockedNotice /></QueryClientProvider>);
  return client;
};
beforeEach(() => {
  key.isLocked = true;
  act(() => setLockedOut(false));
  started = vi.fn();
  return onKeyOpened(started);
});

it("says nothing while nothing waits for the key", () => {
  show();
  expect(document.body).not.toHaveTextContent(T.read);
});

it("asks for the key once, then starts the updates and reads again only what failed", async () => {
  const client = show();
  const failed = vi.fn().mockRejectedValueOnce(new Error("locked")).mockResolvedValue("balances");
  const fine = vi.fn().mockResolvedValue("prices");
  await client.prefetchQuery({ queryKey: ["failed"], queryFn: failed });
  await client.prefetchQuery({ queryKey: ["fine"], queryFn: fine });
  act(() => setLockedOut(true));
  expect(screen.getByRole("status")).toHaveTextContent(T.read);
  await userEvent.click(screen.getByRole("button", { name: T.unlock }));
  const prompt = screen.getByRole("dialog", { name: T.title });
  expect(prompt).toHaveTextContent(T.prompt(T.readPurpose));
  await userEvent.type(within(prompt).getByLabelText(T.password), "wrong");
  await userEvent.click(within(prompt).getByRole("button", { name: T.unlock }));
  expect(started).not.toHaveBeenCalled();
  expect(isLockedOut()).toBe(true);
  await userEvent.clear(within(prompt).getByLabelText(T.password));
  await userEvent.type(within(prompt).getByLabelText(T.password), "right");
  await userEvent.click(within(prompt).getByRole("button", { name: T.unlock }));
  await waitFor(() => expect(client.getQueryData(["failed"])).toBe("balances"));
  expect(fine).toHaveBeenCalledOnce();
  expect(started).toHaveBeenCalledOnce();
  expect(document.body).not.toHaveTextContent(T.read);
});

it("starts the updates without a prompt when the key is open already", async () => {
  show();
  key.isLocked = false;
  act(() => setLockedOut(true));
  await userEvent.click(screen.getByRole("button", { name: T.unlock }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(started).toHaveBeenCalledOnce();
  expect(document.body).not.toHaveTextContent(T.read);
});

it("stays when the person says not now", async () => {
  show();
  act(() => setLockedOut(true));
  await userEvent.click(screen.getByRole("button", { name: T.unlock }));
  await userEvent.click(screen.getByRole("button", { name: T.notNow }));
  expect(screen.getByRole("status")).toHaveTextContent(T.read);
  expect(started).not.toHaveBeenCalled();
});
