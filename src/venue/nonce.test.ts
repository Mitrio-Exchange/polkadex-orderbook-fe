// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import { VenueError } from "./errors";
import { nonceKeeper, withNonce } from "./nonce";

const stale = () =>
  new VenueError({ kind: "bad_nonce", status: 409, message: "the nonce must be greater than the last one this account used" });

describe("nonceKeeper (api.md §6)", () => {
  it("starts above the last nonce the gateway reports, and counts up from there", async () => {
    const fetch = vi.fn().mockResolvedValue(3);
    const keeper = nonceKeeper(fetch);
    expect([await keeper.next(), await keeper.next(), await keeper.next()]).toEqual([4, 5, 6]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("gives callers at the same moment different nonces from one fetch", async () => {
    const fetch = vi.fn().mockResolvedValue(10);
    const keeper = nonceKeeper(fetch);
    const nonces = await Promise.all([keeper.next(), keeper.next(), keeper.next()]);
    expect([...nonces].sort((a, b) => a - b)).toEqual([11, 12, 13]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("takes a nonce a read reported, and never goes below what it issued", async () => {
    const fetch = vi.fn();
    const keeper = nonceKeeper(fetch);
    keeper.observe(20);
    expect(await keeper.next()).toBe(21);
    keeper.observe(5);
    expect(await keeper.next()).toBe(22);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("withNonce (api.md §6)", () => {
  it("retries once with a fresh nonce after a stale one, which never reached the log", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(3).mockResolvedValueOnce(9);
    const keeper = nonceKeeper(fetch);
    const attempt = vi.fn().mockRejectedValueOnce(stale()).mockResolvedValueOnce("logged");
    expect(await withNonce(keeper, attempt)).toBe("logged");
    expect(attempt.mock.calls.map(([nonce]) => nonce)).toEqual([4, 10]);
  });

  it("does not retry twice, and does not retry any other refusal", async () => {
    const keeper = nonceKeeper(vi.fn().mockResolvedValue(1));
    const twice = vi.fn().mockRejectedValue(stale());
    await expect(withNonce(keeper, twice)).rejects.toMatchObject({ kind: "bad_nonce" });
    expect(twice).toHaveBeenCalledTimes(2);

    const closed = vi.fn().mockRejectedValue(new VenueError({ kind: "order_entry_closed", message: "closed" }));
    await expect(withNonce(keeper, closed)).rejects.toMatchObject({ kind: "order_entry_closed" });
    expect(closed).toHaveBeenCalledTimes(1);
  });
});
