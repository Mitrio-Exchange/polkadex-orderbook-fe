import { describe, expect, it, vi } from "vitest";

import { VenueError, refusal } from "./errors";
import { nonceKeeper, nonceKeepers, withNonce } from "./nonce";

const stale = () =>
  new VenueError({ kind: "bad_nonce", status: 409, message: "the nonce must be greater than the last one this account used" });

describe("two counters, read from GET /v1/orders (api.md §6, pallet spec §18.14 ruling 73)", () => {
  it("count trading requests from nonce and withdrawals from withdrawal_nonce, on one read", async () => {
    const fetch = vi.fn().mockResolvedValue({ nonce: 3, withdrawal_nonce: 1 });
    const keepers = nonceKeepers(fetch);
    const [order, withdrawal] = await Promise.all([keepers.trading.next(), keepers.withdrawal.next()]);
    expect([order, withdrawal]).toEqual([4, 2]);
    expect([await keepers.trading.next(), await keepers.trading.next(), await keepers.withdrawal.next()]).toEqual([5, 6, 3]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("keep a trading key from ever blocking a withdrawal: each counter moves on its own", async () => {
    const keepers = nonceKeepers(vi.fn().mockResolvedValue({ nonce: 2 ** 32, withdrawal_nonce: 0 }));
    expect(await keepers.trading.next()).toBe(2 ** 32 + 1);
    expect(await keepers.withdrawal.next()).toBe(1);
  });

  it("retry a stale nonce on its own counter only, re-reading the account once", async () => {
    const fetch = vi.fn().mockResolvedValueOnce({ nonce: 3, withdrawal_nonce: 1 }).mockResolvedValueOnce({ nonce: 3, withdrawal_nonce: 9 });
    const keepers = nonceKeepers(fetch);
    expect(await keepers.trading.next()).toBe(4);
    // The gateway's own sentence since ruling 73, read into a stale nonce as every 409 of its kind.
    const refused = refusal(409, { error: "the nonce must be greater than the last one this account used for this kind of request, and at most 2^32 greater" }, "POST /v1/withdrawals");
    expect(refused.kind).toBe("bad_nonce");
    const attempt = vi.fn().mockRejectedValueOnce(refused).mockResolvedValueOnce("logged");
    expect(await withNonce(keepers.withdrawal, attempt)).toBe("logged");
    expect(attempt.mock.calls.map(([nonce]) => nonce)).toEqual([2, 10]);
    expect(await keepers.trading.next()).toBe(5);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("take both counters from a read that carries them, never going below what they issued", async () => {
    const fetch = vi.fn();
    const keepers = nonceKeepers(fetch);
    keepers.observe({ nonce: 20, withdrawal_nonce: 7 });
    expect([await keepers.trading.next(), await keepers.withdrawal.next()]).toEqual([21, 8]);
    keepers.observe({ nonce: 5, withdrawal_nonce: 5 });
    expect([await keepers.trading.next(), await keepers.withdrawal.next()]).toEqual([22, 9]);
    expect(fetch).not.toHaveBeenCalled();
  });
});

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
