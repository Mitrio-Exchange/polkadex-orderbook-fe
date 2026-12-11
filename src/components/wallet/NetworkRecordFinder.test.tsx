import { fireEvent, render, screen } from "@testing-library/react";
import { NetworkRecordFinder } from "./NetworkRecordFinder";

const hash = "0x" + "ab".repeat(32);
const base = { snapshotId: "47", blockNumber: "300", finalizedHeight: "400", finalizedHash: hash, governance: false as const,
  status: "accepted" as const, outcomesRoot: "0x" + "ac".repeat(32) };
const page = { first: "47", last: "40", finalizedHash: hash, finalizedHeight: "400", records: [base,
  { ...base, snapshotId: "46", status: "disputed" as const }, { ...base, snapshotId: "45", status: "revoked" as const },
  { ...base, snapshotId: "44", outcomesRoot: "0x" + "00".repeat(32) }, { ...base, snapshotId: "43" }] };

it("shows the checked range and head, opens only usable records and reads the next older page on request", async () => {
  const discover = vi.fn().mockResolvedValueOnce(page).mockResolvedValueOnce({ ...page, first: "39", last: "32", records: [] });
  const onRead = vi.fn();
  render(<NetworkRecordFinder discover={discover} withdrawn={new Set(["43"])} onRead={onRead} />);
  expect(discover).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Find network records" }));
  expect(await screen.findByText("Checked records 47 to 40.")).toBeVisible();
  expect(screen.getByText("These records cover all wallets. Read a file to check your wallet for these dates.")).toBeVisible();
  expect(screen.getByText(hash)).toBeVisible();
  expect(screen.getByText("400")).toBeVisible();
  expect(screen.getByText("Record 46. This network record is in dispute.")).toBeVisible();
  expect(screen.getByText("Record 45. Network record withdrawn")).toBeVisible();
  for (const id of ["46", "45", "44", "43"]) expect(screen.queryByRole("button", { name: "Read record " + id })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Read record 47" }));
  expect(onRead).toHaveBeenCalledWith("47");
  fireEvent.click(screen.getByRole("button", { name: "Find older records" }));
  expect(await screen.findByText("Checked records 39 to 32.")).toBeVisible();
  expect(discover.mock.calls).toEqual([[], ["40"]]);
  expect(screen.queryByRole("button", { name: "Read record 47" })).toBeNull();
  expect(screen.getByText("No order or trade files found in this range.")).toBeVisible();
});

it("keeps a failed older lookup distinct from an empty page and retries the same range", async () => {
  const discover = vi.fn().mockResolvedValueOnce(page).mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ ...page, first: "39", last: "32", records: [] });
  render(<NetworkRecordFinder discover={discover} withdrawn={new Set()} onRead={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "Find network records" }));
  fireEvent.click(await screen.findByRole("button", { name: "Find older records" }));
  expect(await screen.findByText("Could not read the network records.")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Read record 47" })).toBeNull();
  expect(screen.queryByText("No order or trade files found in this range.")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("Checked records 39 to 32.")).toBeVisible();
  expect(discover.mock.calls).toEqual([[], ["40"], ["40"]]);
});

it("shows a confirmed empty venue without suggesting an older page", async () => {
  render(<NetworkRecordFinder discover={vi.fn().mockResolvedValue({ ...page, first: null, last: null, records: [] })}
    withdrawn={new Set()} onRead={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "Find network records" }));
  expect(await screen.findByText("The network has no records yet.")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Find older records" })).toBeNull();
});
