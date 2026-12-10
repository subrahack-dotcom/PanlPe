import { useRouterState } from "@tanstack/react-router";

/** Thin bar at the top of the screen while a page is opening, so every click shows instant feedback. */
export function RouteProgress() {
  const pending = useRouterState({ select: (s) => s.status === "pending" });
  return <div className={`route-progress${pending ? " is-active" : ""}`} aria-hidden="true" />;
}
