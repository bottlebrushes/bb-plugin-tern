// Tern-style navigation: New thread, Search and the other destinations live as
// icons in the window title bar, right of bb's sidebar toggle, instead of rows
// above the thread list. Whatever doesn't fit goes in an overflow menu.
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

interface TitleBarAnchor {
  left: number;
  top: number;
  size: number;
  width: number;
}

const GAP = 4;
/** Title-bar buttons match bb's own chrome controls there (back, forward, sidebar toggle). */
const TITLE_BAR_BUTTON = 26;

/**
 * In bb's framed desktop layout the sidebar toggle sits in the window title bar
 * and the navigation header row is a separate row inside the sidebar. Track the
 * room between the toggle and the sidebar's right edge so the toolbar can sit in
 * the title bar instead. Null in unframed layouts (web, compact), where the
 * header row already starts beside the toggle.
 */
function useTitleBarAnchor(): TitleBarAnchor | null {
  const [anchor, setAnchor] = useState<TitleBarAnchor | null>(null);
  useLayoutEffect(() => {
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const shell = document.querySelector<HTMLElement>("[data-app-shell]");
        const sidebar = document.querySelector<HTMLElement>('[data-sidebar="sidebar"]');
        const collapsed = document.querySelector('[data-collapsible][data-state][data-side="left"]')?.getAttribute("data-state") === "collapsed";
        // The sidebar toggle when shown; Go forward when it is hidden (the Sidebar Drag plugin hides it).
        const toggle = document.querySelector<HTMLElement>('[data-sidebar="trigger"]');
        const after = toggle && toggle.offsetParent !== null ? toggle : document.querySelector<HTMLElement>('button[aria-label="Go forward"]');
        if (shell === null || !shell.hasAttribute("data-framed") || after === null || sidebar === null || collapsed) {
          setAnchor(null);
          return;
        }
        const t = after.getBoundingClientRect();
        const s = sidebar.getBoundingClientRect();
        const next = { left: t.right + GAP, top: t.top, size: t.height, width: Math.max(0, s.right - t.right - GAP * 2) };
        setAnchor((prev) =>
          prev && prev.left === next.left && prev.top === next.top && prev.size === next.size && prev.width === next.width ? prev : next,
        );
      });
    };
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(document.documentElement);
    const sidebar = document.querySelector('[data-sidebar="sidebar"]');
    if (sidebar) resize.observe(sidebar);
    // Fullscreen, sidebar collapse and frame changes move the toggle without resizing the page.
    const mutations = new MutationObserver(measure);
    mutations.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["data-framed", "data-state", "data-collapsible"] });
    window.addEventListener("resize", measure);
    document.addEventListener("transitionend", measure);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      mutations.disconnect();
      window.removeEventListener("resize", measure);
      document.removeEventListener("transitionend", measure);
    };
  }, []);
  // While the toolbar lives in the title bar, styles.css hides the empty sidebar header row.
  useLayoutEffect(() => {
    if (anchor === null) return;
    document.documentElement.dataset.ternTitlebar = "1";
    return () => {
      delete document.documentElement.dataset.ternTitlebar;
    };
  }, [anchor === null]);
  return anchor;
}

export function TopBar({ width, controlSize }: ExperimentalSidebarHeaderProps) {
  const { items, actions } = useSidebarNavigation();
  const [menuOpen, setMenuOpen] = useState(false);
  const anchor = useTitleBarAnchor();
  const room = anchor ? anchor.width : width;
  const buttonSize = anchor ? Math.min(anchor.size, TITLE_BAR_BUTTON) : controlSize;
  // New thread, Search and More always show; the user's other visible destinations join while they fit.
  const fixed = [NEW_THREAD, SEARCH].map((id) => items.find((item) => item.id === id)).filter((item) => item !== undefined);
  const extra = Math.max(0, Math.floor(room / buttonSize) - fixed.length - 1);
  const shown = [...fixed, ...items.filter((item) => !fixed.includes(item) && item.isVisible).slice(0, extra)];
  const overflow = items.filter((item) => !shown.includes(item));
  const floating: CSSProperties | undefined = anchor
    ? {
        left: anchor.left,
        top: anchor.top + (anchor.size - buttonSize) / 2,
        height: buttonSize,
        ["--tern-btn" as string]: `${buttonSize}px`,
      }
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
                <Icon name="MoreHorizontal" aria-hidden />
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

/** The list area above the thread list stays empty: everything lives in the title bar. */
export function EmptyNavigation() {
  return null;
}
