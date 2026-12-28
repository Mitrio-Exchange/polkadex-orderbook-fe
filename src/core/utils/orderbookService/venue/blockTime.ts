import type { ApiPromise } from "@polkadot/api";
import type { Codec } from "@polkadot/types/types";

/**
 * Measuring the block time when the chain publishes none.
 *
 * A development chain can run with no BABE constant and a timestamp minimum
 * period of 0, so no constant says how long a block takes. The chain's own
 * clock still does: `timestamp.now` at the finalized head, and 25, 50, 75 and
 * 100 blocks before it.
 *
 * A person reads the result, as hours and days, before approving a key. An
 * average hides a stall: 11.5 hours stopped would turn a 12 hour limit into
 * about 840. So the four quarters must agree, and anything that prevents the
 * measurement, or makes it doubtful or slow, keeps the block time unknown. The
 * review then says it could not check, rather than guessing.
 */
export const MEASURE_BLOCKS = 100;
const QUARTER = MEASURE_BLOCKS / 4;
/** The quarters may differ by this share of the shortest: a late block passes, a stall does not. */
const QUARTERS_AGREE = 0.1;
/** Well inside the setup check's own limit, so a slow measurement never fails the setup. */
const MEASURE_TIMEOUT_MS = 3_000;
type Clocked = { babe?: { expectedBlockTime?: Codec }; timestamp?: { minimumPeriod?: Codec } };
export type ClockAt = { consts?: unknown; query: { timestamp?: { now?: () => Promise<Codec> } } };
const measuredBlockTime = async (api: ApiPromise, at: ClockAt, block: number): Promise<number | null> => {
  // Genesis has no timestamp, so the earliest block read is block 1.
  if (block <= MEASURE_BLOCKS) return null;
  const timeAt = async (state: ClockAt): Promise<number> => Number((await state.query.timestamp?.now?.())?.toString());
  const timeBefore = async (blocks: number): Promise<number> =>
    timeAt(await api.at(await api.rpc.chain.getBlockHash(block - blocks)) as unknown as ClockAt);
  const measure = async (): Promise<number | null> => {
    const times = await Promise.all([timeAt(at), ...[1, 2, 3, 4].map((quarters) => timeBefore(quarters * QUARTER))]);
    if (!times.every((time) => Number.isSafeInteger(time))) return null;
    const quarters = times.slice(1).map((time, i) => times[i] - time);
    const shortest = Math.min(...quarters);
    if (shortest <= 0 || Math.max(...quarters) - shortest > shortest * QUARTERS_AGREE) return null;
    return Math.round((times[0] - times[4]) / MEASURE_BLOCKS);
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([measure(), new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), MEASURE_TIMEOUT_MS);
    })]);
  } catch {
    return null;
  } finally { clearTimeout(timer); }
};

const whole = (value: Codec | undefined): number => {
  const n = Number(value?.toString());
  return Number.isSafeInteger(n) && n > 0 ? n : 0;
};

/** What the network publishes, else what its clock shows, else null. It never rejects. */
export const blockTimeAt = async (api: ApiPromise, at: ClockAt, block: number): Promise<number | null> => {
  const consts = (at.consts ?? api.consts) as Clocked;
  const published = consts.babe?.expectedBlockTime
    ? whole(consts.babe.expectedBlockTime) : whole(consts.timestamp?.minimumPeriod) * 2;
  return published > 0 ? published : measuredBlockTime(api, at, block);
};

/** One answer for each connection. An unknown one is asked for again, and a failure is unknown. */
export const blockTimeReader = (ready: () => Promise<ApiPromise>) => {
  let known: number | null = null;
  return async (): Promise<number | null> => {
    if (known !== null) return known;
    try {
      const api = await ready();
      const hash = await api.rpc.chain.getFinalizedHead();
      const [at, header] = await Promise.all([api.at(hash), api.rpc.chain.getHeader(hash)]);
      known = await blockTimeAt(api, at as unknown as ClockAt, Number(header.number.toString()));
    } catch { return null; }
    return known;
  };
};
