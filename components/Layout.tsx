// The page's layout kit (platform-owned: the builder rewrites this file and app/frame.css from the template on every
// build, so an edit here never ships). Owner, 2026-12-10: "把UI和排版做的归整一点…设计可以看看开源方案是怎么做的，既不要模板感，
// 又不要乱排版…把基建打好。尤其是pc端". The geometry is the platform's: widths, the page's lines, the spacing and type scale,
// breakpoints and control sizes live in app/frame.css, and these components render its classes and nothing else. The
// look is the site's: colour, fonts, radius, imagery, motion and every page's composition (which sections, in what
// order, which get a band, Sidebar or Switcher or Grid) come from its own stylesheet and markup.
//
//   - HeroTool: the home's and a tool page's first screen and the first block under the header, in this order: the H1
//     (two lines at most), one sentence (880px at most), then the tool on the feature line, large and centred, its top
//     within about 260px of a 1440x900 screen. Owner, 2026-12-10: 「工具要简单、大方、专注、聚焦」 (Pomofocus ~8M visits,
//     the plainest first screen of three timers, against 1M and 300k). Nothing competes above the tool: no marketing
//     hero, feature list, pricing, picture, video or aside; explanation, FAQ and SEO copy are Sections below it.
//   - ToolFrame: the tool, one bounded frame; given `input` and `result`, they sit side by side or stacked by the
//     frame's own width, the result in place. `options`: the settings most visitors leave alone, folded in one closed
//     fold after the tool's content, labelled by `optionsLabel` in the page's language (required; no default). Fields / Field: label | control | value rows on one grid, so slider tracks line up.
//     Dropzone and PrimaryAction: the upload area and the one filled primary button (not ready: same colour, faded,
//     with a hint).
//   - Section: one section on the page's lines, its heading on top, its parts below; prose reads at 80ch (36em in
//     CJK) on the content line, Points, Cards, tables and anything wide take the feature line; `aside` shares the row,
//     `band` paints the section's ground full-bleed; on a long read the page's "On this page" index sits beside it.
//   - Points and Cards: two or three columns by their own width; one card is a full row and no count leaves one card
//     alone in a row of three; their rows line up across columns.
//   - Closing: the page's one closing section, one line and one action. Header: the brand, at most four links and one
//     second-level menu, the account at the right of the same row, one drawer when the header is narrow; a link that
//     repeats the brand or points home is dropped (the brand is the way home). Footer: every inner page, in columns.
//   - Container: the feature width, centred, for anything outside the kit's blocks.
//   - Measurement (components/SiteEvents.tsx, mounted by Header, Footer and ToolFrame): page_view on every page, the
//     tool's steps from ToolFrame's `state`, export on a download press, the paywall's and the buy button's marks. The
//     site passes the tool's state and calls track() (lib/shipsite-events.ts) only for the plan's own events.

import "../app/frame.css";
import { Children, isValidElement } from "react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { PageIndex } from "./PageIndex";
import { SiteEvents } from "./SiteEvents";

/**
 * A page that reads long: three or more titled reading sections side by side in one parent, no aside and no tool.
 * Its sections keep the feature line's left at desktop width and PageIndex sits beside them; the same test in
 * app/frame.css and in PageIndex, so the rail is reserved before any script runs.
 */
export const INDEXED_PAGE = ":has(> .ss-section[data-reading][aria-labelledby] ~ .ss-section[data-reading][aria-labelledby] ~ .ss-section[data-reading][aria-labelledby]):not(:has(.ss-body[data-aside], [data-operation], .ss-tool))";

const join = (...names: Array<string | false | null | undefined>) => names.filter(Boolean).join(" ");

/** The feature width, centred: for anything a page places outside the kit's blocks. */
export function Container({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={join("ss-container", className)}>{children}</div>;
}

export type HeroToolProps = {
  /** The page's H1: at most two lines on a desktop. */
  title: ReactNode;
  /** One sentence under it. */
  lead?: ReactNode;
  /** The tool (a ToolFrame), placed on the feature line right under the sentence. */
  children: ReactNode;
  id?: string;
  className?: string;
};

/** The first screen, first under the header: the headline, one sentence, then the tool. Nothing else sits above it. */
export function HeroTool({ title, lead, children, id, className }: HeroToolProps) {
  const titleId = id ? `${id}-title` : undefined;
  return (
    <section id={id} aria-labelledby={titleId} className={join("ss-hero ss-lines", className)}>
      <div className="ss-hero-head">
        <h1 id={titleId}>{title}</h1>
        {lead ? <p className="ss-hero-lead">{lead}</p> : null}
      </div>
      <div className="ss-hero-tool">{children}</div>
    </section>
  );
}

export type ToolFrameProps = ToolFrameBase & (
  | { options?: undefined; optionsLabel?: undefined }
  | {
      /** The settings most visitors leave alone: folded in one closed <details> after the tool's content. */
      options: ReactNode;
      /** The fold's label in the page's language ("More options", "Plus d'options", "更多选项"): required, the kit has no default. */
      optionsLabel: string;
    }
);

type ToolFrameBase = {
  /** The section's anchor: the Closing's action links back to it (`#<id>`). */
  id?: string;
  /** An accessible name for the tool region, in the page's language. */
  label?: string;
  /** What the visitor gives the tool (a Dropzone, Fields, a text box). With `result`, the two share the frame. */
  input?: ReactNode;
  /** What the tool gives back (its working state on the visitor's input, the result, the download). */
  result?: ReactNode;
  /** Anything else the tool shows, below input and result (or the whole tool when it has no such split). */
  children?: ReactNode;
  /**
   * The tool's state, as the site holds it: idle, working (it runs on the visitor's input), success (its result is
   * there; "result" too) or error. The kit reports task_start when it turns working, task_complete or task_error when
   * that run ends: the site never sends them itself, and nothing fires on page load.
   */
  state?: "idle" | "working" | "success" | "result" | "error";
  /** With state error: a short code of the site's own (too_large, unsupported_format, timeout, provider_error), never the error's text. */
  error?: string;
  className?: string;
};

/** The tool: one bounded frame; input and result side by side or stacked by the frame's own width, options folded. */
export function ToolFrame({ id, label, input, result, options, optionsLabel, children, state, error, className }: ToolFrameProps) {
  const split = Boolean(input && result);
  return (
    <section id={id} aria-label={label} className={join("ss-tool", className)} data-operation="" data-state={state} data-error={state === "error" ? error : undefined}>
      <SiteEvents />
      {input || result ? (
        <div className="ss-tool-body" data-split={split ? "" : undefined}>
          {input ? <div className="ss-tool-part">{input}</div> : null}
          {result ? <div className="ss-tool-part">{result}</div> : null}
        </div>
      ) : null}
      {children}
      {options ? (
        <details className="ss-tool-more">
          <summary>{optionsLabel}</summary>
          <div className="ss-tool-part">{options}</div>
        </details>
      ) : null}
    </section>
  );
}

/** Rows of fields on one grid: every label, control and value lines up with the rows above and below. */
export function Fields({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={join("ss-fields", className)}>{children}</div>;
}

/** One label | control | value row of Fields (a slider and its reading, a select, an input). */
export function Field({ label, htmlFor, value, children, className }: { label: ReactNode; htmlFor?: string; value?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={join("ss-field", className)}>
      <label className="ss-field-label" htmlFor={htmlFor}>{label}</label>
      <div className="ss-field-control">{children}</div>
      {value !== undefined && value !== null ? <output className="ss-field-value" htmlFor={htmlFor}>{value}</output> : null}
    </div>
  );
}

/** The upload area: at least 12rem tall, a visible edge, its own Choose file control inside (the site's input). */
export function Dropzone({ children, className, over }: { children: ReactNode; className?: string; over?: boolean }) {
  return <div className={join("ss-drop", className)} data-over={over ? "" : undefined}>{children}</div>;
}

/** The tool's one filled primary button. Not ready: the same colour, faded, with the hint saying what it waits for. */
export function PrimaryAction({ hint, className, children, type = "button", ...button }: ButtonHTMLAttributes<HTMLButtonElement> & { hint?: ReactNode }) {
  const notReady = Boolean(button.disabled || button["aria-disabled"] === true || button["aria-disabled"] === "true");
  return (
    <div className="ss-action">
      <button type={type} {...button} className={join("ss-primary", className)}>{children}</button>
      {notReady && hint ? <p className="ss-hint">{hint}</p> : null}
    </div>
  );
}

export type SectionProps = {
  /** The section's anchor; its heading gets `${id}-title` (and, on a long read, its line in the page's index). */
  id?: string;
  title?: ReactNode;
  /** One or two sentences under the heading. */
  lead?: ReactNode;
  /** What the section already has that belongs beside its prose: a figure, a table, key numbers, a worked example. */
  aside?: ReactNode;
  /** Paint the section's own ground, full-bleed (the site's --surface-alt). */
  band?: boolean;
  /** 2 by default; 1 only for a page whose h1 is the section's heading. */
  level?: 1 | 2 | 3;
  className?: string;
  children?: ReactNode;
};

const READING_TAGS = new Set(["p", "ul", "ol", "dl", "h3", "h4", "blockquote", "details"]);

/** A part that reads in an 80ch column: prose, a list, a question. Points, Cards, tables and anything else are wide. */
function readsInColumn(child: ReactNode): boolean {
  if (typeof child === "string" || typeof child === "number") return true;
  return isValidElement(child) && typeof child.type === "string" && READING_TAGS.has(child.type);
}

/** A table scrolls inside its own frame on a phone instead of widening the page. */
function framed(child: ReactNode): ReactNode {
  return isValidElement(child) && child.type === "table" ? <div key={child.key ?? undefined} className="ss-scroll">{child}</div> : child;
}

/** One section of the page: the heading on top, the parts below it, the system's spacing between and around them. */
export function Section({ id, title, lead, aside, band, level = 2, className, children }: SectionProps) {
  const Heading = `h${level}` as "h1" | "h2" | "h3";
  const titleId = id && title ? `${id}-title` : undefined;
  const body = Children.toArray(children);
  const reading = !aside && body.length > 0 && body.every(readsInColumn);
  return (
    <section id={id} aria-labelledby={titleId} className={join("ss-section ss-lines", band && "ss-band", className)} data-reading={reading ? "" : undefined}>
      <div className="ss-container">
        {title || lead ? (
          <div className="ss-head">
            {title ? <Heading id={titleId}>{title}</Heading> : null}
            {lead ? <p className="ss-lead lead">{lead}</p> : null}
          </div>
        ) : null}
        {body.length || aside ? (
          <div className="ss-body" data-aside={aside ? "" : undefined}>
            <div className="ss-flow">{body.map(framed)}</div>
            {aside ? <aside className="ss-flow">{aside}</aside> : null}
          </div>
        ) : null}
      </div>
      {reading && titleId ? <PageIndex indexedPage={INDEXED_PAGE} /> : null}
    </section>
  );
}

export type Point = { title?: ReactNode; text?: ReactNode; key?: string };

/** Columns `count` points take at full width: two or four in two, three or more in three. */
export function pointColumns(count: number): number {
  if (count <= 1) return 1;
  return count === 2 || count === 4 ? 2 : 3;
}

/** A list whose markers sit on their item's first line, in two or three columns by its own width. */
export function Points({ items, ordered, className }: { items: readonly Point[]; ordered?: boolean; className?: string }) {
  if (!items.length) return null;
  const List = ordered ? "ol" : "ul";
  return (
    <div className="ss-set">
      <List className={join("ss-points", className)} data-columns={String(pointColumns(items.length))}>
        {items.map((item, index) => (
          <li key={item.key ?? index}>
            <div className="ss-point">
              {item.title ? <strong className="ss-point-title">{item.title}</strong> : null}
              {item.text ? <span>{item.text}</span> : null}
            </div>
          </li>
        ))}
      </List>
    </div>
  );
}

/** How many columns `count` cards take at full width so a row seldom holds one card alone (see Cards). */
export function cardColumns(count: number): number {
  if (count <= 3) return Math.max(1, count);
  if (count === 4) return 2;
  for (const columns of [3, 4]) if (count % columns !== 1) return columns;
  return 3;
}

/** A set of cards that fills its rows (one per child; the cards' own look is the site's). */
export function Cards({ children, className }: { children: ReactNode; className?: string }) {
  const cards = Children.toArray(children);
  if (!cards.length) return null;
  const columns = cardColumns(cards.length);
  // A count no column count divides well (13, 25) gives its last card the whole row; so does an odd count in two.
  const lone = cards.length > 1 && cards.length % columns === 1;
  return (
    <div className="ss-set">
      <div className={join("ss-cards", className)} data-columns={String(columns)} data-lone={lone ? "" : undefined} data-odd={cards.length % 2 === 1 ? "" : undefined}>{cards}</div>
    </div>
  );
}

/** The page's one closing section: its heading, one line, one action (the site's own button, back to the tool). */
export function Closing({ id, title, line, action, className }: { id?: string; title: ReactNode; line?: ReactNode; action: ReactNode; className?: string }) {
  return (
    <Section id={id} title={title} lead={line} band className={join("ss-closing", className)}>
      <div className="ss-closing-action">{action}</div>
    </Section>
  );
}

export type HeaderGroup = { label: ReactNode; links: ReactNode };

/** Links the header row shows; the rest go into its one second-level menu, and every page is in the footer. */
export const HEADER_LINKS_MAX = 4;

/** The plain text of a node, to compare a link's words with the brand's. */
function textOf(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement(node)) return textOf((node.props as { children?: ReactNode }).children);
  return "";
}

const words = (text: string) => text.replace(/\s+/g, " ").trim().toLowerCase();

/** A header link that repeats the brand or points home: the brand already is the way home (pitch-changer.app, 2026-12-10). */
function repeatsBrand(link: ReactNode, brandText: string): boolean {
  if (!isValidElement(link)) return false;
  const href = (link.props as { href?: unknown }).href;
  if (typeof href === "string" && /^(?:\.?\/)?(?:index\.html)?$/.test(href.trim())) return true;
  const said = words(textOf(link));
  return Boolean(said) && said === brandText;
}

/**
 * The site's header row: the brand, at most four links and one second-level menu (Guides) grouped together, and the
 * account and any plan badge at the right end of the same row. When the header is narrow the links and the menu fold
 * into one drawer and the actions stay on the row. Each link is the site's own <a> (with its aria-current); every
 * inner page is listed in the Footer, so a link left out of the row is still one click away.
 */
export function Header({ brand, links, group, actions, menuLabel = "Menu", className }: {
  brand: ReactNode;
  links?: ReactNode;
  group?: HeaderGroup;
  actions?: ReactNode;
  /** The drawer button's accessible name, in the page's language. */
  menuLabel?: string;
  className?: string;
}) {
  const brandText = words(textOf(brand));
  const all = Children.toArray(links).filter((link) => !repeatsBrand(link, brandText));
  const row = all.slice(0, HEADER_LINKS_MAX);
  const more = [...all.slice(HEADER_LINKS_MAX), ...Children.toArray(group?.links)];
  return (
    <header className={join("ss-header ss-lines", className)} data-chrome="site">
      <SiteEvents />
      <div className="ss-header-row">
        {brand}
        {row.length || (group && more.length) ? (
          <nav className="ss-header-nav">
            {row}
            {group && more.length ? (
              <details className="ss-header-group">
                <summary>{group.label}</summary>
                <div className="ss-header-drop">{more}</div>
              </details>
            ) : null}
          </nav>
        ) : null}
        <div className="ss-header-actions">
          {actions}
          {all.length || more.length ? (
            <details className="ss-header-menu">
              <summary aria-label={menuLabel}>
                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 6h14M3 10h14M3 14h14" /></svg>
              </summary>
              <nav className="ss-header-drawer" aria-label={menuLabel}>{all}{Children.toArray(group?.links)}</nav>
            </details>
          ) : null}
        </div>
      </div>
    </header>
  );
}

/** The site's footer: one column per group of links (every inner page is in one), then the small print. */
export function Footer({ children, smallprint, className }: { children: ReactNode; smallprint?: ReactNode; className?: string }) {
  return (
    <footer className={join("ss-footer ss-lines", className)} data-chrome="site">
      <SiteEvents />
      <div className="ss-container">
        <div className="ss-footer-columns">{children}</div>
        {smallprint ? <div className="ss-footer-small">{smallprint}</div> : null}
      </div>
    </footer>
  );
}

