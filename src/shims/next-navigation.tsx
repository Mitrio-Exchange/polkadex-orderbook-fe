/**
 * Shim for `next/navigation`, the only Next.js coupling inside @orderbook/core.
 * Backed by react-router so core's providers/hooks work unchanged in this Vite app.
 */
import {
  useLocation,
  useNavigate,
  useParams as useRRParams,
  useSearchParams as useRRSearchParams,
} from "react-router-dom";

export function usePathname(): string {
  return useLocation().pathname;
}

export function useParams<T = Record<string, string>>(): T {
  return useRRParams() as unknown as T;
}

export function useSearchParams(): URLSearchParams {
  const [params] = useRRSearchParams();
  return params;
}

export function useRouter() {
  const navigate = useNavigate();
  return {
    push: (href: string) => navigate(href),
    replace: (href: string) => navigate(href, { replace: true }),
    back: () => navigate(-1),
    forward: () => navigate(1),
    refresh: () => {
      /* no-op in SPA */
    },
    prefetch: () => Promise.resolve(),
  };
}

export const RedirectType = { push: "push", replace: "replace" } as const;
export type RedirectType = (typeof RedirectType)[keyof typeof RedirectType];

export function redirect(href: string) {
  if (typeof window !== "undefined") window.location.assign(href);
}
export function permanentRedirect(href: string) {
  if (typeof window !== "undefined") window.location.assign(href);
}
export function notFound() {
  /* no-op */
}
