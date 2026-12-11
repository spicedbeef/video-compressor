// The site's measurement (platform-owned, the measurement kit: the builder rewrites this file, lib/shipsite-steps.ts,
// lib/shipsite-funnel.js and components/SiteEvents.tsx on every build, so an edit here never ships). Owner 2026-12-10:
// 「所有的数据上报有效性和准确性，看看是否需要优化成机制」: every site re-wrote this helper from prose, and each drifted (a
// wrong body, no page_view, task_start on load, aliases, double fires, no paywall event). The kit reports what the
// platform can see itself, so a site cannot forget it:
//   - page_view on every page (entrance, referrer host and utm_source on a visit's first page);
//   - task_start / task_complete / task_error from the tool's state (ToolFrame's `state`, data-state);
//   - export on a press of a download link (a[download]) or anything marked data-shipsite-export;
//   - paywall_shown and cta_click from the selling funnel's marks (lib/shipsite-funnel.js).
// The site calls track(name, props) only for the plan's own events. A site whose own helper already reported the
// same step at the same moment keeps its report; the kit's is dropped, so nothing counts twice. The kit sees that
// report wherever it went: window.__shipsiteEvents, or a fetch / sendBeacon to /api/_site/events (an older site's
// helper posts there itself). In "aggregate" mode a browser sending Do Not Track or Global Privacy Control is not
// counted, as the site's privacy page says. An automated browser's events are marked probe: 1 (automated()).
import measurementMode from "./shipsite-measure-mode";

type Props = Record<string, string | number | boolean>;
type Recorded = { name: string; path: string; at: string; props?: Props; kit?: boolean };

const NAME = /^[a-z][a-z0-9_]{1,39}$/;
const ROUTE = "/api/_site/events";
/** The same step of the same attempt on the same page within this long is one step. */
const REPEAT_MS = 1_000;
/** How long the kit waits for the site's own helper to report a step it saw, before it reports it itself. */
const OWN_HELPER_MS = 1_200;
const SID_KEY = "shipsite_sid";
const IDLE_MS = 30 * 60_000;

const win = (): any => (typeof window === "undefined" ? null : window);
const hex = (bytes: number) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, "0")).join("");

/** This page load's attempt id: in memory only, never kept in the browser. */
let attempt = "";
export function attemptId(): string {
  attempt ||= hex(8);
  return attempt;
}

/** The site's consent control calls this once the visitor agrees (measurement mode "session"). */
export function allowMeasurement(): void {
  const w = win();
  if (w) w.__shipsiteConsent = true;
}

/** Do Not Track or Global Privacy Control: the aggregate mode's privacy page promises these browsers are not counted. */
export function privacySignal(nav: any = win()?.navigator): boolean {
  try {
    return nav?.doNotTrack === "1" || nav?.doNotTrack === "yes" || nav?.msDoNotTrack === "1" || win()?.doNotTrack === "1" || nav?.globalPrivacyControl === true;
  } catch {
    return false;
  }
}

/**
 * A page run by automation (navigator.webdriver: every browser Shipsite drives, its QA, live and outcome checks and its
 * agents' browser, and any bot that runs the page) is nobody's visit: its events carry probe: 1, which Shipsite's copy
 * of the record never counts (app/lib/site-event-sync.ts). Its in-page record and preview rows stay for QA to read.
 */
export function automated(nav: any = win()?.navigator): boolean {
  try {
    return nav?.webdriver === true;
  } catch {
    return false;
  }
}

/** Whether events may leave the page: never in "none", only after consent in "session", never with a privacy signal in "aggregate". */
function mayReport(): boolean {
  if (measurementMode === "none") return false;
  if (measurementMode === "session") return win()?.__shipsiteConsent === true;
  return !privacySignal();
}

/** The visit's id, only in "session" after consent: 16 hex in sessionStorage, renewed after 30 idle minutes. */
function visitId(): string {
  if (measurementMode !== "session" || win()?.__shipsiteConsent !== true) return "";
  try {
    const kept = JSON.parse(sessionStorage.getItem(SID_KEY) || "null") as { id?: string; at?: number } | null;
    const id = kept?.id && /^[0-9a-f]{16}$/.test(kept.id) && Date.now() - Number(kept.at) < IDLE_MS ? kept.id : hex(8);
    sessionStorage.setItem(SID_KEY, JSON.stringify({ id, at: Date.now() }));
    return id;
  } catch {
    return "";
  }
}

const last = new Map<string, number>();

/** Reports the site's own helper sent to the events route itself (name, when), for trackSeen; the kit's own sends excluded. */
const ownReports: Array<{ name: string; at: number }> = [];
let kitSending = false;

/** Notes a fetch / sendBeacon to /api/_site/events the kit did not make: the site's own helper reported that event. */
export function noteOwnReport(url: unknown, body: unknown): void {
  const w = win();
  if (!w || kitSending) return;
  try {
    const href = typeof url === "string" || url instanceof URL ? String(url) : (url as { url?: string } | null)?.url;
    if (!href || new URL(href, w.location.href).pathname !== ROUTE) return;
  } catch {
    return;
  }
  const at = Date.now();
  const note = (text: string) => {
    try {
      const sent = JSON.parse(text) as Record<string, unknown>;
      const name = [sent?.name, sent?.eventName, sent?.event].find((value) => typeof value === "string" && NAME.test(value)) as string | undefined;
      if (!name) return;
      ownReports.push({ name, at });
      if (ownReports.length > 100) ownReports.shift();
    } catch { /* not an event body */ }
  };
  if (typeof body === "string") note(body);
  else if (typeof Blob !== "undefined" && body instanceof Blob) body.text().then(note, () => undefined);
}

/** Once per page: see the site's own fetch / sendBeacon reports, so a step its helper already sent is not sent again. */
function watchOwnReports(): void {
  const w = win();
  if (!w || w.__shipsiteOwnReports) return;
  w.__shipsiteOwnReports = true;
  try {
    const send = w.fetch;
    if (typeof send === "function") w.fetch = (...args: any[]) => { noteOwnReport(args[0], args[1]?.body); return send.apply(w, args); };
    const nav = w.navigator;
    const beacon = nav?.sendBeacon;
    if (typeof beacon === "function") nav.sendBeacon = (...args: any[]) => { noteOwnReport(args[0], args[1]); return beacon.apply(nav, args); };
  } catch { /* the page keeps its own fetch */ }
}
watchOwnReports();

/** Report one event: the in-page record, every analytics platform the page loads (production), and the site's own record. */
export function track(name: string, props: Props = {}, options: { kit?: boolean } = {}): void {
  const w = win();
  if (!w || !NAME.test(name)) return;
  const path = w.location.pathname || "/";
  const body: Props = { ...props };
  if (/^task_/.test(name) && !body.attempt_id) body.attempt_id = attemptId();
  if (automated()) body.probe = 1;
  const key = `${name}|${path}|${String(body.attempt_id ?? "")}`;
  const now = Date.now();
  if (now - (last.get(key) ?? 0) < REPEAT_MS) return;
  last.set(key, now);
  (w.__shipsiteEvents ||= []).push({ name, path, at: new Date(now).toISOString(), props: body, ...(options.kit ? { kit: true } : {}) } satisfies Recorded);
  if (!mayReport()) return;
  if (process.env.NEXT_PUBLIC_BUILD_ENV === "production") {
    try { w.gtag?.("event", name, body); } catch { /* a vendor's failure is never the page's */ }
    try { w.plausible?.(name, { props: body }); } catch { /* idem */ }
    try { w.clarity?.("event", name); w.clarity?.("set", "funnel_step", name); } catch { /* idem */ }
  }
  const payload = JSON.stringify({ name, path, props: body, sid: visitId() });
  kitSending = true;
  try {
    try {
      if (w.navigator?.sendBeacon?.(ROUTE, new Blob([payload], { type: "application/json" }))) return;
    } catch { /* falls through to fetch */ }
    // A keepalive fetch whose answer is never read stays open, and the page never goes idle: its body is cancelled.
    w.fetch(ROUTE, { method: "POST", body: payload, keepalive: true, headers: { "content-type": "application/json" } })
      .then((response: Response) => response.body?.cancel()).catch(() => undefined);
  } finally {
    kitSending = false;
  }
}

/**
 * A step the kit saw (a page view, the tool's state, a download): reported unless the site's own helper reported the
 * same name at the same moment (its window.__shipsiteEvents entry, or its own post to the events route), so a site
 * with its own helper counts once.
 */
export function trackSeen(name: string, props: Props = {}): void {
  const w = win();
  if (!w) return;
  const seenAt = Date.now();
  w.setTimeout(() => {
    const near = (at: number) => Math.abs(at - seenAt) <= OWN_HELPER_MS;
    const own = ((w.__shipsiteEvents ?? []) as Recorded[]).some((event) => event.name === name && !event.kit && near(Date.parse(event.at)))
      || ownReports.some((report) => report.name === name && near(report.at));
    if (!own) track(name, props, { kit: true });
  }, OWN_HELPER_MS);
}

/** page_view for the page now shown; the visit's first page says where it came from (a host and utm_source, never a URL). */
export function pageView(): void {
  const w = win();
  if (!w) return;
  const props: Props = {};
  let host = "";
  try { host = w.document.referrer ? new URL(w.document.referrer).hostname : ""; } catch { host = ""; }
  const navigation = w.performance?.getEntriesByType?.("navigation")?.[0] as { type?: string } | undefined;
  const first = !(w.__shipsitePageViews > 0);
  w.__shipsitePageViews = (w.__shipsitePageViews || 0) + 1;
  if (first && host !== w.location.hostname && navigation?.type !== "reload") {
    props.entrance = true;
    if (host) props.referrer = host;
    const utm = new URLSearchParams(w.location.search).get("utm_source");
    if (utm && /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(utm)) props.utm_source = utm.toLowerCase();
  }
  trackSeen("page_view", props);
}
