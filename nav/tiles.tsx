// Tern-style navigation: Search, More and New thread as three large icon tiles
// in one row at the top of the sidebar, above the thread list, the way browser
// sidebars show their top destinations. More holds every other destination.
import { useState } from "react";
import {
  experimental_SidebarNavigationIcon as SidebarNavigationIcon,
  experimental_useSidebarNavigation as useSidebarNavigation,
  experimental_useSidebarNavigationSplit as useSidebarNavigationSplit,
  type ExperimentalSidebarNavigationItem,
} from "@get-bb/plugin-sdk/app";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/icon";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Glyph } from "../blocks/glyphs";

const NEW_THREAD = "__bb__/new-thread";
const SEARCH = "__bb__/search-threads";

function accessibleName(item: ExperimentalSidebarNavigationItem): string {
  const base = item.shortcut ? `${item.label} (${item.shortcut.label})` : item.label;
  return item.badge ? `${base}, ${item.badge.label}` : base;
}

function Tile({ item }: { item: ExperimentalSidebarNavigationItem }) {
  const { activeItemId, actions } = useSidebarNavigation();
  const split = useSidebarNavigationSplit(item.id);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className="tern-nav-tile"
          aria-label={accessibleName(item)}
          aria-current={item.id === activeItemId ? "page" : undefined}
          aria-keyshortcuts={item.shortcut?.ariaKeyShortcuts}
          disabled={item.isDisabled || item.isLoading}
          {...split.splitProps}
          onClick={(event) => actions.activate(item.id, { target: event.metaKey || event.ctrlKey ? "split" : "current" })}
        >
          <SidebarNavigationIcon icon={item.icon} />
          {item.badge ? <span className="tern-nav-badge" aria-hidden /> : null}
        </button>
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

export function NavTiles() {
  const { items, actions } = useSidebarNavigation();
  const [menuOpen, setMenuOpen] = useState(false);
  const search = items.find((item) => item.id === SEARCH);
  const newThread = items.find((item) => item.id === NEW_THREAD);
  const overflow = items.filter((item) => item !== search && item !== newThread);
  return (
    <div className="tern-nav-tiles" role="toolbar" aria-label="Navigation">
      {search ? <Tile item={search} /> : null}
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <button type="button" className="tern-nav-tile" aria-label="More destinations">
                <Glyph name="grid" />
              </button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent side="bottom">More</TooltipContent>
        </Tooltip>
        <DropdownMenuContent align="center" className="min-w-52">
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
      {newThread ? <Tile item={newThread} /> : null}
    </div>
  );
}
