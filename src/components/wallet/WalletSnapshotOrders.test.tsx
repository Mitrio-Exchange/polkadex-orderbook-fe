import { fireEvent, render, screen } from "@testing-library/react";
import { blake2AsHex } from "@polkadot/util-crypto";
import { hexToU8a } from "@polkadot/util";
import vector from "@/venue/fixtures/outcomes-vectors.json";
import { compact, concat } from "@/venue/scale";
import { verifyOutcomes } from "@/lib/indexer/outcomes";
import { WalletSnapshotOrders } from "./WalletSnapshotOrders";

it("accepts only a canonical record number and keeps an already withdrawn order file visible as withdrawn", () => {
  const check = vi.fn();
  render(<WalletSnapshotOrders genesis="network" account="wallet" from={new Date(0)} through={new Date(1)}
    indexed={null} withdrawn={new Set(["47"])} scope={{ reads: new Map(), check }} />);
  const input = screen.getByLabelText("Network record number");
  const submit = screen.getByRole("button", { name: "Read orders from this record" });
  for (const value of ["", "047", "18446744073709551616"]) {
    fireEvent.change(input, { target: { value } }); expect(submit).toBeDisabled();
  }
  fireEvent.change(input, { target: { value: "47" } }); fireEvent.click(submit);
  expect(screen.getByText("Network record withdrawn")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Save wallet orders from this file" })).toBeNull();
});

it.each(["same height on different forks", "same hash at different heights", "earlier file accepted later"])(
  "refuses to join signed order sources with %s", problem => {
    const account = "0xbcacc7d73823487111245b7de2fec81641560e082173a99ac184d4c510e3b403";
    const at = new Date(1700000021000);
    function source(id: string, index: number) {
      const bytes = hexToU8a(vector.records[index].scale);
      const anchor = { snapshotId: id, outcomesRoot: blake2AsHex(bytes), governance: false as const, status: "accepted" as const,
        blockNumber: id === "47" ? "300" : problem === "earlier file accepted later" ? "301" : "290",
        finalizedHeight: id === "44" && problem === "same hash at different heights" ? "401" : "400",
        finalizedHash: "0x" + (id === "44" && problem === "same height on different forks" ? "ef" : "ab").repeat(32) };
      return { anchor, file: verifyOutcomes(concat(compact(1), bytes), anchor) };
    }
    const reads = new Map([["44/", source("44", 2)], ["47/", source("47", 4)]]);
    render(<WalletSnapshotOrders genesis="network" account={account} from={at} through={at}
      scope={{ check: vi.fn(), reads }} indexed={null} withdrawn={new Set()} />);
    fireEvent.change(screen.getByLabelText("Network record number"), { target: { value: "47" } });
    fireEvent.click(screen.getByRole("button", { name: "Read orders from this record" }));
    fireEvent.change(screen.getByLabelText("Earlier record number"), { target: { value: "44" } });
    fireEvent.click(screen.getByRole("button", { name: "Read earlier order terms" }));
    expect(screen.getByText("Could not use the earlier record for these terms.")).toBeVisible();
    expect(screen.queryByRole("list", { name: "Wallet orders in the checked file" })).toBeNull();
});

it("retries a still-older outcome without exporting or rereading the selected terms", () => {
  const at = new Date(1700000021000);
  const account = "0xbcacc7d73823487111245b7de2fec81641560e082173a99ac184d4c510e3b403";
  function source(id: string, height: string, hashByte: string) {
    const bytes = hexToU8a(vector.outcomes_scale);
    const anchor = { snapshotId: id, blockNumber: id === "47" ? "300" : "290", finalizedHeight: height,
      finalizedHash: "0x" + hashByte.repeat(32), status: "accepted" as const, governance: false, outcomesRoot: vector.outcomes_root };
    return { anchor, file: verifyOutcomes(bytes, anchor) };
  }
  const reads = new Map([["47/", source("47", "400", "ab")], ["44/", source("44", "405", "cd")]]);
  const check = vi.fn();
  const view = () => <WalletSnapshotOrders genesis="network" account={account} from={at} through={at} indexed={null}
    withdrawn={new Set()} scope={{ reads, check }} />;
  const { rerender } = render(view());
  fireEvent.change(screen.getByLabelText("Network record number"), { target: { value: "47" } });
  fireEvent.click(screen.getByRole("button", { name: "Read orders from this record" }));
  const save = { name: "Save wallet orders from this file" };
  expect(screen.getByRole("button", save)).toBeVisible();
  fireEvent.change(screen.getByLabelText("Earlier record number"), { target: { value: "44" } });
  fireEvent.click(screen.getByRole("button", { name: "Read earlier order terms" }));
  expect(check).toHaveBeenCalledTimes(3);
  expect(screen.queryByRole("button", save)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Check the outcome file once more" }));
  expect(check.mock.calls.slice(2)).toEqual([[{ snapshotId: "47" }, "file"], [{ snapshotId: "47" }, "file"]]);
  reads.set("47/", source("47", "405", "cd"));
  rerender(view());
  expect(screen.getByLabelText("Earlier record number")).toHaveValue("44");
  expect(screen.queryByRole("button", { name: "Check the outcome file once more" })).toBeNull();
  expect(screen.getByRole("button", save)).toBeVisible();
});

it("shows the signed receipt in the independent order list", () => {
  const anchor = { snapshotId: "47", blockNumber: "300", finalizedHeight: "400", finalizedHash: "0x" + "ab".repeat(32),
    status: "accepted" as const, governance: false as const, outcomesRoot: vector.outcomes_root };
  const file = verifyOutcomes(hexToU8a(vector.outcomes_scale), anchor);
  const account = "0xbcacc7d73823487111245b7de2fec81641560e082173a99ac184d4c510e3b403";
  const at = new Date(1700000021000);
  render(<WalletSnapshotOrders genesis="network" account={account} from={at} through={at} indexed={null}
    withdrawn={new Set()} scope={{ reads: new Map([["47/", { anchor, file }]]), check: vi.fn() }} />);
  fireEvent.change(screen.getByLabelText("Network record number"), { target: { value: "47" } });
  fireEvent.click(screen.getByRole("button", { name: "Read orders from this record" }));
  expect(screen.getByText("Coin received").nextElementSibling).toHaveTextContent("native");
});

it("hides a discovered file choice after a newer individual check finds a dispute", async () => {
  const anchor = { snapshotId: "47", blockNumber: "300", finalizedHeight: "400", finalizedHash: "0x" + "ab".repeat(32),
    outcomesRoot: "0x" + "cd".repeat(32), status: "accepted" as const, governance: false as const };
  const page = { first: "47", last: "40", finalizedHeight: anchor.finalizedHeight, finalizedHash: anchor.finalizedHash, records: [anchor] };
  const scope = { discover: vi.fn().mockResolvedValue(page), reads: new Map(), check: vi.fn() };
  const props = { genesis: "network", account: "wallet", from: new Date(0), through: new Date(1), indexed: null, withdrawn: new Set<string>() };
  const view = render(<WalletSnapshotOrders {...props} scope={scope} />);
  fireEvent.click(screen.getByRole("button", { name: "Find network records" }));
  expect(await screen.findByRole("button", { name: "Read record 47" })).toBeVisible();
  const latest = { ...anchor, finalizedHeight: "401", finalizedHash: "0x" + "ef".repeat(32), status: "disputed" as const };
  view.rerender(<WalletSnapshotOrders {...props} scope={{ ...scope, reads: new Map([["47/", { anchor: latest }]]) }} />);
  expect(screen.queryByRole("button", { name: "Read record 47" })).toBeNull();
  expect(screen.getByText("Record 47. This network record is in dispute.")).toBeVisible();
});
