import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { concat, compact } from "@/venue/scale";
import { merkleLevels } from "@/venue/exit";
import { hexToU8a, u8aToHex } from "@polkadot/util";
import health from "@/lib/indexer/fixtures/health.json";
import vector from "@/venue/fixtures/outcomes-vectors.json";
import { readHealth } from "@/lib/indexer/rows";
import { withdrawnSnapshotKey } from "@/components/wallet/collectedSends";
import { IndexedOrderExport } from "@/components/wallet/IndexedHistoryExport";
import { PastOrderLookup } from "./PastOrderLookup";

const chain = vi.hoisted(() => vi.fn());
vi.mock("@orderbook/core/utils/orderbookService/venue/service", () => ({ venueService: () => ({ tradeSnapshotAnchor: chain }) }));
const source = readHealth(health.data._metadata, "health");
const owner = "0x507f203af3d289ede60f603843b3fb0dd86468f96c8f719a268aa79818f4d23d";
const anchor = { snapshotId: "47", blockNumber: "300", finalizedHeight: "500", finalizedHash: "0x" + "ab".repeat(32),
  status: "accepted", governance: false, outcomesRoot: vector.outcomes_root, archiveUrl: "https://archive.example" };
const closed = { account: owner, market: "native_local:1", id: "23", snapshotId: "47", side: "sell", type: "limit",
  price: "300", lots: "4", filledLots: "0", tsMs: "1700000025000", outcome: "closed", reason: "Expired", revoked: false };
const props = { url: "/order-index", genesis: source.genesisHash!, account: owner, market: closed.market };
let client: QueryClient;
beforeEach(() => { client = new QueryClient(); chain.mockReset().mockResolvedValue(anchor); });
afterEach(() => { vi.unstubAllGlobals(); client.clear(); });

function responses(rows: typeof closed[], fails = false, height = 4840, archive = hexToU8a(vector.outcomes_scale),
  earlier?: Uint8Array) {
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (String(url) === anchor.archiveUrl + "/snapshots/47/outcomes.scale") return new Response(Uint8Array.from(archive));
    if (earlier && String(url) === anchor.archiveUrl + "/snapshots/44/outcomes.scale") return new Response(Uint8Array.from(earlier));
    if (fails) return new Response(null, { status: 503 });
    const meta = { ...health.data._metadata, lastProcessedHeight: height };
    const query = JSON.parse(String(init?.body)).query;
    return new Response(JSON.stringify({ data: { _metadata: meta, ...(query.includes("venueOrders") && {
      venueOrders: { nodes: rows, pageInfo: { hasNextPage: false, endCursor: rows.length ? "end" : null } },
    }) } }));
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
const tree = (settings = props) => <QueryClientProvider client={client}><PastOrderLookup {...settings} /></QueryClientProvider>;
function check(id = "23") {
  fireEvent.change(screen.getByLabelText("Order ID"), { target: { value: id } });
  fireEvent.click(screen.getByRole("button", { name: "Check past order" }));
}

it.each([["expired", closed, "Expired"], ["filled", { ...closed, id: "20", lots: "10", filledLots: "10",
  price: "250", outcome: "filled", reason: "Filled", tsMs: "1700000022000" }, "Filled"]])(
  "displays an %s outcome only after checking the snapshot and gives exact lot counts", async (_case, fixture, label) => {
    const row = fixture as typeof closed; responses([row]); render(tree()); check(row.id);
    const group = within(await screen.findByRole("group", { name: "Past order " + row.id }));
    await group.findByText("This order matches the file.");
    expect(group.getAllByText(String(label)).length).toBeGreaterThan(0);
    expect(group.getByText("Lots traded").nextElementSibling).toHaveTextContent(row.filledLots);
    expect(group.getByText("Lots still waiting").nextElementSibling).toHaveTextContent("0");
    expect(group.getByText("Index height").nextElementSibling).toHaveTextContent("4840");
    expect(group.getByText(anchor.finalizedHash)).toBeVisible();
    expect(chain).toHaveBeenCalledTimes(2);
  });

it.each([["missing", [], false, "The index has no match for this order. Check the order ID and pair, then try again."],
  ["failed", [], true, "Could not read this order from the index. Try again in a moment."],
  ["withdrawn", [{ ...closed, revoked: true }], false, "Network record withdrawn"],
  ["wrong terms", [{ ...closed, lots: "9" }], false, "This order and the file do not match."]])(
  "keeps the past outcome unknown for %s", async (_case, rows, fail, expected) => {
    responses(rows as typeof closed[], fail === true);
    render(tree()); check();
    expect(await screen.findByText(String(expected))).toBeVisible();
    expect(screen.queryByText("Recorded outcome")).toBeNull();
    if (_case !== "wrong terms") expect(chain).not.toHaveBeenCalled();
  });

it.each([
  ["missing", /check.*order ID.*pair/i],
  ["failed", /try.*again|check.*again/i],
  ["behind", /wait.*check|check.*later/i],
] as const)("offers recovery for lookup state %s and retries only on request", async (kind, remedy) => {
  const fetch = responses(kind === "behind" ? [closed] : [], kind === "failed", kind === "behind" ? 299 : 4840);
  render(tree()); check();
  const reason = kind === "failed" ? /could not read this order/i :
    kind === "missing" ? /no match for this order/i : /has not reached this order/i;
  const notice = await screen.findByText(reason);
  const action = screen.getByRole("button", { name: "Check past order" });
  if (kind !== "behind") expect(action).toHaveAccessibleDescription(remedy);
  expect(notice).toHaveTextContent(remedy);
  expect(screen.queryByText("Recorded outcome")).toBeNull();
  expect(screen.getByLabelText("Order ID")).toHaveValue("23");
  const indexReads = fetch.mock.calls.filter(([url]) => String(url) === props.url);
  expect(indexReads).toHaveLength(kind === "failed" ? 1 : 2);
  const retry = responses([closed]);
  fireEvent.click(screen.getByRole("button", { name: "Check past order" }));
  await screen.findByText("This order matches the file.");
  expect(retry.mock.calls.filter(([url]) => String(url) === props.url)).toHaveLength(2);
  expect(screen.queryByText(reason)).toBeNull();
  expect(action).not.toHaveAttribute("aria-describedby");
});

it("keeps the lookup button focusable while pending and describes a failed retry", async () => {
  let finish!: (value: Response) => void;
  const pending = new Promise<Response>(resolve => { finish = resolve; });
  const fetch = vi.fn(() => pending);
  vi.stubGlobal("fetch", fetch);
  render(tree());
  const submit = screen.getByRole("button", { name: "Check past order" });
  fireEvent.change(screen.getByLabelText("Order ID"), { target: { value: "23" } });
  submit.focus();
  fireEvent.click(submit);
  expect(submit).toHaveAttribute("aria-disabled", "true");
  expect(submit).not.toHaveAttribute("disabled");
  expect(submit).toHaveAccessibleDescription(/looking up this order/i);
  fireEvent.click(submit);
  fireEvent.submit(submit.closest("form")!);
  expect(fetch).toHaveBeenCalledTimes(1);
  finish(new Response(null, { status: 503 }));
  await screen.findByText(/could not read this order/i);
  expect(submit).toHaveFocus();
  expect(submit).not.toHaveAttribute("aria-disabled", "true");
  expect(submit).toHaveAccessibleDescription(/try again/i);
  fireEvent.change(screen.getByLabelText("Order ID"), { target: { value: "24" } });
  expect(submit).not.toHaveAttribute("aria-describedby");
});

it("suppresses a receipt outside index coverage or after another history view learns a withdrawal", async () => {
  responses([closed], false, 299); render(tree()); check();
  expect(await screen.findByText("The index has not reached this order record. Wait for the index to catch up, then check again.")).toBeVisible();
  expect(screen.queryByText("Recorded outcome")).toBeNull();
  responses([closed]); check();
  await screen.findByText("This order matches the file.");
  act(() => { client.setQueryData(withdrawnSnapshotKey(props.url, props.genesis, source.deployment), new Set(["47"])); });
  await screen.findByText("Network record withdrawn");
  expect(screen.queryByText("Recorded outcome")).toBeNull();
});

it("drops an unfinished lookup when the wallet or pair changes", async () => {
  let finish!: (value: Response) => void;
  const fetch = vi.fn(() => new Promise<Response>(yes => { finish = yes; }));
  vi.stubGlobal("fetch", fetch);
  const view = render(tree()); check();
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  view.rerender(tree({ ...props, account: "0x" + "ab".repeat(32), market: "native_local:2" }));
  await act(async () => finish(new Response(JSON.stringify(health))));
  expect(screen.getByLabelText("Order ID")).toHaveValue("");
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(chain).not.toHaveBeenCalled();
});

it("shares a finalized withdrawal learned in Simple with Wallet History", async () => {
  responses([closed]); chain.mockResolvedValue({ ...anchor, status: "revoked" });
  render(<QueryClientProvider client={client}>
    <PastOrderLookup {...props} />
    <IndexedOrderExport url={props.url} genesis={props.genesis} account={props.account}
      from={new Date(0)} through={new Date(1800000000000)} />
  </QueryClientProvider>);
  check();
  await screen.findByText("Network record withdrawn");
  fireEvent.change(screen.getByLabelText("Network record number"), { target: { value: "47" } });
  fireEvent.click(screen.getByRole("button", { name: "Read orders from this record" }));
  expect(screen.getAllByText("Network record withdrawn")).toHaveLength(2);
  expect(chain).toHaveBeenCalledTimes(1);
});

it("keeps an affirmative index withdrawal across a retry that returns an unflagged row", async () => {
  responses([{ ...closed, revoked: true }]); render(tree()); check();
  await screen.findByText("Network record withdrawn");
  responses([closed]); check();
  await screen.findByText("Network record withdrawn");
  expect(chain).not.toHaveBeenCalled();
  expect(screen.queryByText("Recorded outcome")).toBeNull();
});

it("removes a previous receipt when a retry contradicts its finalized block", async () => {
  responses([closed]); render(tree()); check();
  await screen.findByText("This order matches the file.");
  chain.mockResolvedValue({ ...anchor, finalizedHash: "0x" + "cd".repeat(32) });
  check();
  await screen.findByText("Could not check the order file.");
  expect(screen.queryByText("Recorded outcome")).toBeNull();
});

it.each([
  ["023", /leading zero|zero at the start/i],
  ["-1", /digits|numbers only/i],
  ["18446744073709551616", /too large|too long|too high/i],
] as const)("links a correction to invalid order ID %s until corrected", (value, guidance) => {
  const fetch = responses([]);
  render(tree());
  const field = screen.getByLabelText("Order ID");
  const submit = screen.getByRole("button", { name: "Check past order" });
  expect(field).not.toHaveAttribute("aria-invalid", "true");
  field.focus();
  fireEvent.change(field, { target: { value } });
  expect(field).toHaveAttribute("aria-invalid", "true");
  expect(field).toHaveAccessibleDescription(guidance);
  expect(screen.getByRole("alert")).toHaveTextContent(guidance);
  expect(field).toHaveValue(value);
  expect(submit).toBeDisabled();
  fireEvent.submit(submit.closest("form")!);
  expect(screen.queryByText("Looking up this order...")).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
  fireEvent.change(field, { target: { value: "18446744073709551615" } });
  expect(field).toHaveFocus();
  expect(field).not.toHaveAttribute("aria-invalid", "true");
  expect(field).not.toHaveAccessibleDescription(guidance);
  expect(screen.queryByRole("alert")).toBeNull();
  expect(submit).toBeEnabled();
  expect(fetch).not.toHaveBeenCalled();
});

it("clears a checked result on edit and requires an exact u64 order ID", async () => {
  responses([closed]); render(tree()); check();
  await screen.findByText("This order matches the file.");
  for (const id of ["023", "-1", "18446744073709551616", ""]) {
    fireEvent.change(screen.getByLabelText("Order ID"), { target: { value: id } });
    expect(screen.getByRole("button", { name: "Check past order" })).toBeDisabled();
    expect(screen.queryByText("Recorded outcome")).toBeNull();
  }
});

it.each(["lower height", "older snapshot", "missing row"])(
  "withholds an outcome after the same index contradicts an earlier lookup (%s)", async reason => {
    responses([closed]); render(tree()); check();
    await screen.findByText("This order matches the file.");
    responses(reason === "missing row" ? [] : [{ ...closed, snapshotId: reason === "older snapshot" ? "46" : "47" }],
      false, reason === "lower height" ? 4839 : 4841);
    check();
    expect(await screen.findByText("The index changed. Check this order again.")).toBeVisible();
    expect(screen.getByRole("button", { name: "Check past order" })).toHaveAccessibleDescription(/index changed/i);
    expect(screen.queryByText("Recorded outcome")).toBeNull();
    expect(chain).toHaveBeenCalledTimes(2);
    responses([closed], false, 4842); check();
    expect(await screen.findByText("This order matches the file.")).toBeVisible();
  });

it("shows a partial fill at the record and explains where to check current holds", async () => {
  // This constructed window ends after four of the maker's ten lots have traded.
  const records = vector.records.slice(0, 4);
  const window = concat(compact(records.length), ...records.map(record => hexToU8a(record.scale)));
  const levels = merkleLevels(records.map(record => hexToU8a(record.leaf_hash)));
  chain.mockResolvedValue({ ...anchor, outcomesRoot: u8aToHex(levels[levels.length - 1][0]) });
  responses([{ ...closed, id: "20", lots: "10", filledLots: "4", price: "250", outcome: "resting",
    reason: "", tsMs: "1700000021000" }], false, 4840, window);
  render(tree()); check("20");
  await screen.findByText("This order matches the file.");
  expect(screen.getByText("Lots still waiting").nextElementSibling).toHaveTextContent(/^6$/);
  expect(screen.getByText("Lots traded").nextElementSibling).toHaveTextContent(/^4$/);
  expect(screen.getByText("Check waiting trades for funds held now.")).toBeVisible();
});

it("using a followed order clears the previous proof while retaining finalized checks on retry", async () => {
  responses([closed]);
  const withChoice = (id: string) => <QueryClientProvider client={client}>
    <PastOrderLookup {...props} choice={{ id }} />
  </QueryClientProvider>;
  const page = render(withChoice("23"));
  expect(screen.getByLabelText("Order ID")).toHaveValue("23");
  expect(chain).not.toHaveBeenCalled();
  check();
  await screen.findByText("This order matches the file.");
  page.rerender(withChoice("20"));
  expect(screen.queryByText("Recorded outcome")).toBeNull();
  expect(screen.getByLabelText("Order ID")).toHaveValue("20");
  expect(chain).toHaveBeenCalledTimes(2);
  page.rerender(withChoice("23"));
  chain.mockResolvedValue({ ...anchor, finalizedHash: "0x" + "cd".repeat(32) });
  check();
  expect(await screen.findByText("Could not check the order file.")).toBeVisible();
});

// Order 23 opens in record 44 and expires in record 47. The two intervening files are unknown.
function splitOrderFiles(indexed = closed, earlierChanges: Partial<typeof anchor> = {},
  windows = { terms: vector.records.slice(9, 11), outcome: vector.records.slice(11, 12) }) {
  function file(snapshotId: string, blockNumber: string, records: typeof vector.records) {
    const levels = merkleLevels(records.map(record => hexToU8a(record.leaf_hash)));
    return {
      observation: { ...anchor, snapshotId, blockNumber, outcomesRoot: u8aToHex(levels[levels.length - 1][0]) },
      bytes: concat(compact(records.length), ...records.map(record => hexToU8a(record.scale))),
    };
  }
  const earlier = file("44", "290", windows.terms);
  const later = file("47", "300", windows.outcome);
  chain.mockImplementation(async ({ snapshotId }) => snapshotId === "44" ? { ...earlier.observation, ...earlierChanges } : later.observation);
  responses([indexed], false, 4840, later.bytes, earlier.bytes);
}

async function readEarlierOrder() {
  await screen.findByText("Check an earlier file for the order terms.");
  fireEvent.change(screen.getByLabelText("Earlier record number"), { target: { value: "44" } });
  fireEvent.click(screen.getByRole("button", { name: "Read earlier order terms" }));
}

it("checks an expired Simple order across two files and keeps unobserved fills unknown", async () => {
  // The indexed one-lot fill could be in an intervening window. Neither checked file proves it.
  splitOrderFiles({ ...closed, filledLots: "1" });
  render(tree()); check();
  await readEarlierOrder();
  const group = within(screen.getByRole("group", { name: "Past order 23" }));
  expect(await group.findByText("Expired")).toBeVisible();
  expect(group.getByText("Order terms record").nextElementSibling).toHaveTextContent(/^44$/);
  expect(group.getByText("Lots traded in the checked files").nextElementSibling).toHaveTextContent(/^0$/);
  expect(group.queryByText("Lots traded")).toBeNull();
  expect(group.getByText("Lots still waiting").nextElementSibling).toHaveTextContent(/^0$/);
  expect(group.queryByText("This order matches the file.")).toBeNull();
  act(() => { client.setQueryData(withdrawnSnapshotKey(props.url, props.genesis, source.deployment), new Set(["44"])); });
  await group.findByText("The network withdrew the file you chose for the terms.");
  expect(group.queryByText("Expired")).toBeNull();
});

it("withholds an indexed outcome when the earlier file contradicts the order terms", async () => {
  splitOrderFiles({ ...closed, price: "301" });
  render(tree()); check();
  await readEarlierOrder();
  await screen.findByText("This order and the file do not match.");
  expect(screen.queryByText("Recorded outcome")).toBeNull();
});

it.each([
  ["a conflicting finalized head", { finalizedHash: "0x" + "ed".repeat(32) }],
  ["a later acceptance block", { blockNumber: "301" }],
  ["a disputed earlier file", { status: "disputed" }],
])("refuses to show cross-file Simple terms from %s", async (_, changes) => {
  splitOrderFiles(closed, changes as Partial<typeof anchor>); render(tree()); check();
  await readEarlierOrder();
  expect(await screen.findByText("Could not use the earlier record for these terms.")).toBeVisible();
  expect(screen.queryByText("Recorded outcome")).toBeNull();
});

it("uses an explicit filled close for lifetime lots without fabricating an unobserved receipt", async () => {
  const indexed = { ...closed, id: "20", price: "250", lots: "10", filledLots: "10", tsMs: "1700000022000",
    outcome: "filled", reason: "Filled" };
  splitOrderFiles(indexed, {}, { terms: vector.records.slice(0, 2), outcome: [vector.records[6]] });
  render(tree()); check("20"); await readEarlierOrder();
  await screen.findByText("Order terms record");
  expect(screen.getByText("Lots traded").nextElementSibling).toHaveTextContent(/^10$/);
  expect(screen.getByText("Lots traded in the checked files").nextElementSibling).toHaveTextContent(/^0$/);
  expect(screen.queryByText("Fee (smallest units)")).toBeNull();
  act(() => { client.setQueryData(withdrawnSnapshotKey(props.url, props.genesis, source.deployment), new Set(["47"])); });
  await screen.findByText("Network record withdrawn");
  expect(screen.queryByText("Order terms record")).toBeNull();
});

it("clears the displayed earlier proof when a different record is typed", async () => {
  splitOrderFiles(); render(tree()); check(); await readEarlierOrder();
  await screen.findByText("Expired");
  expect(screen.queryByText("Check an earlier file for the order terms.")).toBeNull();
  expect(screen.getByText("The total number of lots traded is unknown.")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Earlier record number"), { target: { value: "43" } });
  expect(screen.queryByText("Expired")).toBeNull();
  expect(screen.queryByText("Order terms record")).toBeNull();
  expect(screen.getByText("Check an earlier file for the order terms.")).toBeVisible();
});

it.each(["accepted", "revoked", "stale"])("rechecks the closing file after a newer terms observation (%s)", async outcome => {
  const newer = { finalizedHeight: "505", finalizedHash: "0x" + "cd".repeat(32) };
  splitOrderFiles(closed, newer);
  const observe = chain.getMockImplementation()!;
  let currentReads = 0;
  chain.mockImplementation(async (target, ...args) => {
    const result = await observe(target, ...args);
    if (target.snapshotId !== "47" || ++currentReads <= 2 || outcome === "stale") return result;
    return { ...result, ...newer, status: outcome };
  });
  render(tree()); check(); await readEarlierOrder();
  const expected = outcome === "revoked" ? "Network record withdrawn" :
    outcome === "stale" ? "Could not use the earlier record for these terms." : "Expired";
  expect(await screen.findByText(expected)).toBeVisible();
  expect(currentReads).toBe(outcome === "revoked" ? 3 : 4);
  if (outcome !== "accepted") expect(screen.queryByText("Recorded outcome")).toBeNull();
});

it("lets the reader retry a stale closing file while keeping the checked terms", async () => {
  const newer = { finalizedHeight: "505", finalizedHash: "0x" + "cd".repeat(32) };
  splitOrderFiles(closed, newer);
  const observe = chain.getMockImplementation()!;
  let caughtUp = false;
  chain.mockImplementation(async (target, ...args) => {
    const result = await observe(target, ...args);
    return caughtUp && target.snapshotId === "47" ? { ...result, ...newer } : result;
  });
  render(tree()); check(); await readEarlierOrder();
  await screen.findByText("Could not use the earlier record for these terms.");
  caughtUp = true;
  fireEvent.click(screen.getByRole("button", { name: "Check the outcome file once more" }));
  expect(await screen.findByText("Expired")).toBeVisible();
  expect(screen.getByLabelText("Earlier record number")).toHaveValue("44");
  expect(chain.mock.calls.filter(([target]) => target.snapshotId === "44")).toHaveLength(2);
  expect(screen.queryByRole("button", { name: "Check the outcome file once more" })).toBeNull();
});
