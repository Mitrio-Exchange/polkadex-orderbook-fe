import { Link } from "react-router-dom";
import { venueConfig } from "@/config/venue";
import { HISTORY } from "@/copy/history";
import { recordLink, type RecordClaim, type TransferTarget } from "@/lib/routes/transferRecord";

export function TransferRecordLink({ kind, record }: { kind: TransferTarget["kind"]; record: { blockNumber: string; id: string } & Partial<RecordClaim> }) {
  const href = venueConfig.ok ? recordLink(venueConfig.config, kind, record) : null;
  return href ? <Link to={href} className="block text-text underline trade-focus">{HISTORY.viewNetworkRecord}</Link> : null;
}
