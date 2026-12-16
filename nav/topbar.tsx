// Tern-style navigation: New thread, Search and the other destinations live as
// icons in the title bar (the sidebar header row) instead of rows above the
// thread list. Whatever doesn't fit goes in an overflow menu.
import { useState } from "react";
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

export function TopBar({ width, controlSize }: ExperimentalSidebarHeaderProps) {
  const { items, actions } = useSidebarNavigation();
  const [menuOpen, setMenuOpen] = useState(false);
  // New thread and Search first, then the user's other visible destinations in their saved order.
  const ordered = [
    ...[NEW_THREAD, SEARCH].map((id) => items.find((item) => item.id === id)).filter((item) => item !== undefined),
    ...items.filter((item) => item.id !== NEW_THREAD && item.id !== SEARCH && item.isVisible),
  ];
  const slots = Math.max(1, Math.floor(width / controlSize) - 1); // keep one slot for the overflow button
  const shown = ordered.slice(0, slots);
  const overflow = items.filter((item) => !shown.includes(item));
  return (
    <div className="tern-topbar" role="toolbar" aria-label="Navigation">
      {shown.map((item) => (
        <TopBarButton key={item.id} item={item} />
      ))}
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" size="icon" className="tern-topbar-btn" aria-label="More destinations">
                <Icon name="Ellipsis" aria-hidden />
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
}

/** The list area above the thread list stays empty: everything lives in the title bar. */
export function EmptyNavigation() {
  return null;
}
