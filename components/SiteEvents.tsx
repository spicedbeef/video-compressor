"use client";
// The measurement kit's watcher (platform-owned: rewritten on every build, like lib/shipsite-events.ts). Header,
// Footer and ToolFrame mount it, so every page built on the kit reports without a line of the site's own; it renders
// nothing, and however many are mounted, one watches.
//   - page_view on every page and every client-side navigation;
//   - the tool's steps from ToolFrame's data-state (lib/shipsite-steps.ts TOOL_FRAME, the kit's frame only, never a
//     site's own [data-operation] element): task_start when it starts working, task_complete or task_error (its
//     data-error code) when that run ends; never on page load;
//   - export on a press of a[download] or anything marked data-shipsite-export;
//   - paywall_shown and cta_click from the selling funnel's marks (lib/shipsite-funnel.js), unless the site installed it.
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { pageView, track, trackSeen } from "../lib/shipsite-events";
import { installShipsiteFunnel } from "../lib/shipsite-funnel";
import { TOOL_FRAME, toolState, toolStep, type ToolRun, type ToolState } from "../lib/shipsite-steps";

function watch(): void {
  const w = window as any;
  if (w.__shipsiteKit) return;
  w.__shipsiteKit = true;
  const runs = new WeakMap<Element, ToolRun>();
  const states = new WeakMap<Element, ToolState>();
  const read = (frame: Element) => {
    const after = toolState(frame.getAttribute("data-state"));
    const before = states.get(frame) ?? "idle";
    states.set(frame, after);
    const run = runs.get(frame) ?? { started: 0, open: false };
    runs.set(frame, run);
    const step = toolStep(run, before, after, frame.getAttribute("data-error"));
    if (step) trackSeen(step.name, step.props);
  };
  // A frame already showing a result on load (restored, server-rendered) is its starting state, not a step.
  document.querySelectorAll(TOOL_FRAME).forEach((frame) => states.set(frame, toolState(frame.getAttribute("data-state"))));
  new MutationObserver((changes) => {
    for (const change of changes) {
      const target = change.target as Element;
      if (change.type === "attributes" && target.matches?.(TOOL_FRAME)) read(target);
      if (change.type === "childList") change.addedNodes.forEach((node) => {
        if (node instanceof Element) node.querySelectorAll?.(TOOL_FRAME).forEach((frame) => { if (!states.has(frame)) states.set(frame, toolState(frame.getAttribute("data-state"))); });
      });
    }
  }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-state"] });
  document.addEventListener("click", (event) => {
    const target = event.target as Element | null;
    const control = target?.closest?.("[data-shipsite-export], a[download]");
    if (!control) return;
    const format = control.getAttribute("data-shipsite-export") || "";
    trackSeen("export", /^[a-z0-9][a-z0-9_.-]{0,19}$/i.test(format) ? { format } : {});
  }, true);
  try { installShipsiteFunnel((name, props) => track(name, props, { kit: true })); } catch { /* the page keeps working */ }
}

export function SiteEvents() {
  const path = usePathname();
  useEffect(() => { watch(); }, []);
  useEffect(() => { pageView(); }, [path]);
  return null;
}
