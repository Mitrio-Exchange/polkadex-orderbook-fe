import { act, render } from "@testing-library/react";
import { useContext } from "react";
import { encodeAddress } from "@polkadot/util-crypto";
import { afterEach, expect, it, vi } from "vitest";
import { activeNetwork } from "@/config/activeNetwork";
import { Context as ProfileContext } from "../../user/profile/context";
import { ProfileProvider } from "../../user/profile/provider";
import { Context } from "./context";
import { SettingProvider } from "./provider";
import { getNotifications, setNotifications } from "./helpers";
import { DEFAULTNOTIFICATIONNAME } from "./constants";
import type { Notification } from "./types";

const alice = encodeAddress(new Uint8Array(32).fill(12));
const bob = encodeAddress(new Uint8Array(32).fill(34));
vi.mock("@aksumite/react-providers", () => ({
  useUserAccounts: () => ({localAddresses: []}),
  useExtensionAccounts: () => ({extensionAccounts: [{address: alice}, {address: bob}]}),
}));
vi.mock("@orderbook/core/hooks", () => ({useProxyAccounts: () => ({allProxiesAccounts: []})}));
vi.mock("@orderbook/core/utils/orderbookService/venue/service", () => ({
  venueService: () => ({tradingAccounts: async () => []}),
}));
const message: Notification = { id:"example", active:true, date:123, type:"Success", category:"General", message:"Order filled", description:"Private trade" };
afterEach(() => {localStorage.clear(); vi.unstubAllGlobals();});

it("does not import legacy order alerts and keeps a wallet's alerts under its genesis and venue", () => {
  localStorage.setItem(DEFAULTNOTIFICATIONNAME, JSON.stringify([message]));
  expect(getNotifications(alice)).not.toContainEqual(message);
  setNotifications([message], alice);
  const original = {...activeNetwork};
  try {
    for (const changed of [{genesisHash:"0x" + "44".repeat(32)}, {venueId:"123"}]) {
      Object.assign(activeNetwork, original, changed);
      expect(getNotifications(alice)).not.toContainEqual(message);
    }
  } finally {Object.assign(activeNetwork, original);}
  expect(getNotifications(alice)).toContainEqual(message);
});

it("switches the visible activity with the wallet and records late alerts for the initiating wallet", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ok:false}));
  let settings!: React.ContextType<typeof Context>;
  let profile!: React.ContextType<typeof ProfileContext>;
  function Consumer() { settings = useContext(Context); profile = useContext(ProfileContext); return null; }
  render(<SettingProvider defaultToast={{onError: vi.fn(), onSuccess: vi.fn(), onInfo: vi.fn()}}>
    <ProfileProvider><Consumer /></ProfileProvider>
  </SettingProvider>);
  const select = (mainAddress: string) => act(async () => {await profile.onUserSelectMainAddress({mainAddress});});
  await select(alice);
  const finishAliceOrder = settings.onPushNotification;
  act(() => finishAliceOrder(message));
  await select(bob);
  expect(settings.notifications.some(n => n.description === message.description)).toBe(false);
  act(() => finishAliceOrder({...message, description:"Late result"}));
  expect(settings.notifications.some(n => n.description === "Late result")).toBe(false);
  act(() => settings.onReadAllNotifications());
  await select(alice);
  expect(settings.notifications.filter(n => n.active).map(n => n.description)).toEqual(expect.arrayContaining(["Private trade","Late result"]));
});
