"use client";
// The measurement kit's watcher (platform-owned: rewritten on every build, like lib/shipsite-events.ts). Header,
// Footer and ToolFrame mount it, so every page built on the kit reports without a line of the site's own; it renders
// nothing, and however many are mounted, one watches.
//   - page_view on every page and every client-side navigation;
//   - the tool's steps from ToolFrame or a native tool's state: task_start when it starts working, task_complete or task_error (its
//     data-error code) when that run ends; never on page load;
//   - export on a press of a[download] or anything marked data-shipsite-export;
//   - paywall_shown and cta_click from the selling funnel's marks (lib/shipsite-funnel.js), unless the site installed it.
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { mayReport, pageView, track, trackSeen } from "../lib/shipsite-events";
import { installShipsiteFunnel } from "../lib/shipsite-funnel";
import { TOOL_FRAME, toolState, toolStep, type ToolRun } from "../lib/shipsite-steps";

function watch(): void {
  const w = window as any;
  if (w.__shipsiteKit) return;
  w.__shipsiteKit = true;
  const runs = new WeakMap<Element, ToolRun>();
  // Observe transitions only. Initial, restored and newly mounted results have no working transition.
  // MutationObserver delivers a batch after the DOM has settled. The next oldValue on the same root
  // is the current change's new value, even when working and success were committed in the same tick.
  new MutationObserver((changes) => {
    const next = new Map<Element, string | null>();
    const transitions: Array<{ root: Element; before: ReturnType<typeof toolState>; after: ReturnType<typeof toolState> }> = [];
    for (const change of changes.reverse()) {
      const root = change.target as Element;
      if (!root.matches(TOOL_FRAME)) continue;
      const after = next.has(root) ? next.get(root) : root.getAttribute("data-state");
      next.set(root, change.oldValue);
      transitions.push({ root, before: toolState(change.oldValue), after: toolState(after) });
    }
    for (const { root, before, after } of transitions.reverse()) {
      const run = runs.get(root) ?? { started: 0, open: false };
      runs.set(root, run);
      const step = toolStep(run, before, after, root.getAttribute("data-error") || root.getAttribute("data-task-reason"));
      if (step) trackSeen(step.name, step.props);
    }
  }).observe(document.documentElement, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ["data-state"] });
  document.addEventListener("click", (event) => {
    const target = event.target as Element | null;
    const control = target?.closest?.("[data-shipsite-export], [data-tool-download], a[download]");
    if (!control) return;
    const format = control.getAttribute("data-shipsite-export") || control.getAttribute("data-tool-download") || "";
    trackSeen("export", /^[a-z0-9][a-z0-9_.-]{0,19}$/i.test(format) ? { format } : {});
  }, true);
  try { installShipsiteFunnel((name, props) => track(name, props, { kit: true }), mayReport); } catch { /* the page keeps working */ }
}

export function SiteEvents(): null {
  const path = usePathname();
  useEffect(() => { watch(); }, []);
  useEffect(() => { pageView(); }, [path]);
  return null;
}
