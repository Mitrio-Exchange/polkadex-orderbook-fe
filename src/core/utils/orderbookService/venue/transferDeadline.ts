/** Bound the wait even when an RPC/fetch implementation ignores cancellation. */
export async function transferDeadline<T>(read: (signal: AbortSignal) => Promise<T>, ms: number, signal?: AbortSignal): Promise<T> {
  signal?.throwIfAborted();
  const stop = new AbortController(); const abort = () => stop.abort(signal?.reason);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    signal?.addEventListener("abort", abort, { once: true });
    const cancelled = new Promise<never>((_, reject) => {
      stop.signal.addEventListener("abort", () => reject(stop.signal.reason), { once: true });
      timer = setTimeout(() => stop.abort(new Error("Transfer check timed out")), ms);
    });
    const result = await Promise.race([read(stop.signal), cancelled]);
    stop.signal.throwIfAborted();
    return result;
  } finally { clearTimeout(timer); signal?.removeEventListener("abort", abort); }
}
