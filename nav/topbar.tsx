// Tern-style navigation: New thread, Search and More live as icons instead of rows
// above the thread list. In the desktop app they sit in the main header, left of
// the thread title; elsewhere in the sidebar's header row.
import { useLayoutEffect, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import {
  experimental_SidebarNavigationIcon as SidebarNavigationIcon,
  experimental_useSidebarNavigation as useSidebarNavigation,
  experimental_useSidebarNavigationSplit as useSidebarNavigationSplit,
  type ExperimentalSidebarHeaderProps,
  type ExperimentalSidebarNavigationItem,
} from "@get-bb/plugin-sdk/app";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/icon";
import { Glyph } from "../blocks/glyphs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

const NEW_THREAD = "__bb__/new-thread";
const SEARCH = "__bb__/search-threads";

function accessibleName(item: ExperimentalSidebarNavigationItem): string {
  const base = item.shortcut ? `${item.label} (${item.shortcut.label})` : item.label;
  return item.badge ? `${base}, ${item.badge.label}` : base;
}

function TopBarButton({ item }: { item: ExperimentalSidebarNavigationItem }) {
  const { activeItemId, actions } = useSidebarNavigation();
  const split = useSidebarNavigationSplit(item.id);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="tern-topbar-btn"
          aria-label={accessibleName(item)}
          aria-current={item.id === activeItemId ? "page" : undefined}
          aria-keyshortcuts={item.shortcut?.ariaKeyShortcuts}
          disabled={item.isDisabled || item.isLoading}
          {...split.splitProps}
          onClick={(event) => actions.activate(item.id, { target: event.metaKey || event.ctrlKey ? "split" : "current" })}
        >
          <SidebarNavigationIcon icon={item.icon} />
          {item.badge ? <span className="tern-topbar-badge" aria-hidden /> : null}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">{accessibleName(item)}</TooltipContent>
    </Tooltip>
  );
}

function OverflowRow({ item, close }: { item: ExperimentalSidebarNavigationItem; close: () => void }) {
  const { actions } = useSidebarNavigation();
  const split = useSidebarNavigationSplit(item.id, { activation: "distance", onDragStart: close });
  return (
    <DropdownMenuItem
      disabled={item.isDisabled || item.isLoading}
      {...split.splitProps}
      onSelect={() => actions.activate(item.id, { target: "current" })}
    >
      <SidebarNavigationIcon icon={item.icon} />
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      {item.badge ? <span className="text-xs text-muted-foreground">{item.badge.label}</span> : null}
    </DropdownMenuItem>
  );
}

interface HeaderAnchor {
  left: number;
  top: number;
}

const HEADER_ROW = '[data-testid="app-page-header-content-row"]';
/** Header buttons match bb's own controls in that row. */
const BUTTON = 28;
const BUTTON_GAP = 2;
/** Space between the toolbar and the title it sits beside. */
const TRAILING_GAP = 8;

/**
 * Desktop app only: the toolbar sits at the start of the leftmost pane's header
 * row, left of the thread title. The row's first child gets a left margin of the
 * toolbar's width (styles.css, keyed on data-tern-nav-host), and the toolbar is
 * drawn into that gap. Elsewhere (web, mobile) this returns null and the toolbar
 * stays in the sidebar's header row.
 */
function useHeaderAnchor(toolbarWidth: number): HeaderAnchor | null {
  const desktop = "bbDesktop" in window;
  const [anchor, setAnchor] = useState<HeaderAnchor | null>(null);
  useLayoutEffect(() => {
    if (!desktop) return;
    const root = document.documentElement;
    root.style.setProperty("--tern-nav-w", `${toolbarWidth}px`);
    root.dataset.ternTitlebar = "1";
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rows = [...document.querySelectorAll<HTMLElement>(HEADER_ROW)].filter((row) => row.offsetParent !== null);
        rows.sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
        const row = rows[0];
        for (const other of document.querySelectorAll<HTMLElement>("[data-tern-nav-host]")) {
          if (other !== row) delete other.dataset.ternNavHost;
        }
        const first = row?.firstElementChild;
        if (row === undefined || !(first instanceof HTMLElement)) {
          setAnchor(null);
          return;
        }
        row.dataset.ternNavHost = "1";
        const r = row.getBoundingClientRect();
        // getBoundingClientRect excludes the margin, so the toolbar ends where the content starts.
        const next = { left: first.getBoundingClientRect().left - toolbarWidth, top: r.top + (r.height - BUTTON) / 2 };
        setAnchor((prev) => (prev && prev.left === next.left && prev.top === next.top ? prev : next));
      });
    };
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(root);
    // Route changes swap header rows; sidebar collapse, splits and fullscreen move them.
    const mutations = new MutationObserver((records) => {
      const relevant = records.some(
        (record) =>
          record.type === "attributes" ||
          [...record.addedNodes, ...record.removedNodes].some(
            (node) => node instanceof Element && (node.matches(HEADER_ROW) || node.querySelector(HEADER_ROW) !== null),
          ),
      );
      if (relevant) measure();
    });
    mutations.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-framed", "data-state", "data-collapsible"],
    });
    window.addEventListener("resize", measure);
    document.addEventListener("transitionend", measure);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      mutations.disconnect();
      window.removeEventListener("resize", measure);
      document.removeEventListener("transitionend", measure);
      for (const host of document.querySelectorAll<HTMLElement>("[data-tern-nav-host]")) delete host.dataset.ternNavHost;
      root.style.removeProperty("--tern-nav-w");
      delete root.dataset.ternTitlebar;
    };
  }, [desktop, toolbarWidth]);
  return desktop ? anchor : null;
}

export function TopBar({ controlSize }: ExperimentalSidebarHeaderProps) {
  const { items, actions } = useSidebarNavigation();
  const [menuOpen, setMenuOpen] = useState(false);
  // New thread and Search, then More with every other destination.
  const shown = [NEW_THREAD, SEARCH].map((id) => items.find((item) => item.id === id)).filter((item) => item !== undefined);
  const overflow = items.filter((item) => !shown.includes(item));
  const anchor = useHeaderAnchor((shown.length + 1) * (BUTTON + BUTTON_GAP) + TRAILING_GAP);
  const buttonSize = anchor ? BUTTON : controlSize;
  const floating: CSSProperties | undefined = anchor
    ? { left: anchor.left, top: anchor.top, height: buttonSize, ["--tern-btn" as string]: `${buttonSize}px` }
    : undefined;
  const toolbar = (
    <div className={anchor ? "tern-topbar tern-titlebar" : "tern-topbar"} style={floating} role="toolbar" aria-label="Navigation">
      {shown.map((item) => (
        <TopBarButton key={item.id} item={item} />
      ))}
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" size="icon" className="tern-topbar-btn" aria-label="More destinations">
                <Glyph name="grid" />
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent side="bottom">More</TooltipContent>
        </Tooltip>
        <DropdownMenuContent align="start" className="min-w-52">
          {overflow.map((item) => (
            <OverflowRow key={item.id} item={item} close={() => setMenuOpen(false)} />
          ))}
          {overflow.length > 0 ? <DropdownMenuSeparator /> : null}
          <DropdownMenuItem onSelect={() => actions.openCustomize()}>
            <Icon name="SlidersHorizontal" aria-hidden />
            Customize navigation
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
  // The portal keeps this component's React context, so the navigation hooks keep working there.
  return anchor ? createPortal(toolbar, document.body) : toolbar;
}

/** The list area above the thread list stays empty: everything lives in the toolbar. */
export function EmptyNavigation() {
  return null;
}
