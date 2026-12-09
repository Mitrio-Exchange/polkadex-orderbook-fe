import { lazy } from "react";
import { Route } from "react-router-dom";
import { LEGAL } from "@/lib/routes/legal";

const pages = {
  root: lazy(() => import("./Legal").then(module => ({ default: module.Legal }))),
  terms: lazy(() => import("./Legal").then(module => ({ default: module.Terms }))),
  privacy: lazy(() => import("./Legal").then(module => ({ default: module.Privacy }))),
  risks: lazy(() => import("./Legal").then(module => ({ default: module.Risks }))),
};

export function legalRoutes() {
  return (Object.keys(LEGAL) as (keyof typeof LEGAL)[]).map(key => {
    const Page = pages[key];
    return <Route key={key} path={LEGAL[key]} element={<Page />} />;
  });
}
