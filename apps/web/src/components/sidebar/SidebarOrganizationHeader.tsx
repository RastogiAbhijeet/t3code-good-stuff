import type { OrganizationId } from "@t3tools/contracts";
import { ChevronDownIcon, EyeIcon, PlusIcon, SettingsIcon } from "lucide-react";
import { useGT } from "gt-react";
import { memo } from "react";

import { cn } from "~/lib/utils";
import { textDirection } from "~/textDirection";
import { Button } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

/**
 * An organization in the sidebar, drawn like the Working and Settled shelf headers. The label
 * selects the organization; only the chevron expands or collapses it.
 */
export const SidebarOrganizationHeader = memo(function SidebarOrganizationHeader(props: {
  organizationId: OrganizationId;
  name: string;
  collapsed: boolean;
  selected: boolean;
  onSelect: (id: OrganizationId) => void;
  onToggle: (id: OrganizationId) => void;
  onHide: (id: OrganizationId) => void;
  onNewChat?: ((id: OrganizationId) => void) | undefined;
  onSettings?: ((id: OrganizationId) => void) | undefined;
}) {
  const gt = useGT();
  const { organizationId, name, collapsed, selected } = props;
  return (
    <li
      data-testid="sidebar-organization"
      className="group/organization relative mx-0.5 mt-3 h-8 list-none first:mt-0"
    >
      <button
        type="button"
        aria-pressed={selected}
        onClick={() => props.onSelect(organizationId)}
        className={cn(
          "flex h-8 w-full cursor-pointer items-center gap-2 rounded-md ps-2 pe-7 text-left text-xs font-medium text-sidebar-muted-foreground hover:text-sidebar-foreground/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70 aria-pressed:text-sidebar-foreground",
          "group-hover/organization:pe-24 group-has-[[data-organization-action]:focus]/organization:pe-24 pointer-coarse:pe-24",
        )}
      >
        <span className="min-w-0 truncate" dir={textDirection(name)}>
          {name}
        </span>
        <span
          aria-hidden
          className={cn(
            "h-px min-w-2 flex-1",
            selected ? "bg-sidebar-foreground/25" : "bg-sidebar-border/50",
          )}
        />
      </button>
      <span className="absolute inset-y-0 right-6 flex items-center opacity-0 focus-within:opacity-100 group-hover/organization:opacity-100 pointer-coarse:opacity-100">
        <SharedTooltipTrigger
          render={
            <Button
              data-organization-action
              size="icon-xs"
              variant="ghost-muted"
              aria-label={gt`Hide ${{ name }} from sidebar`}
              onClick={() => props.onHide(organizationId)}
            />
          }
          label={gt`Hide ${{ name }} from sidebar`}
        >
          <EyeIcon aria-hidden />
        </SharedTooltipTrigger>
        {props.onNewChat ? (
          <SharedTooltipTrigger
            render={
              <Button
                data-organization-action
                size="icon-xs"
                variant="ghost-muted"
                aria-label={gt`New chat in ${{ name }}`}
                onClick={() => props.onNewChat?.(organizationId)}
              />
            }
            label={gt`New chat in ${{ name }}`}
          >
            <PlusIcon aria-hidden />
          </SharedTooltipTrigger>
        ) : null}
        {props.onSettings ? (
          <SharedTooltipTrigger
            render={
              <Button
                data-organization-action
                size="icon-xs"
                variant="ghost-muted"
                aria-label={gt`Settings for ${{ name }}`}
                onClick={() => props.onSettings?.(organizationId)}
              />
            }
            label={gt`Settings for ${{ name }}`}
          >
            <SettingsIcon aria-hidden />
          </SharedTooltipTrigger>
        ) : null}
      </span>
      <Button
        size="icon-xs"
        variant="ghost-muted"
        className="absolute inset-y-0 right-0 my-auto"
        aria-expanded={!collapsed}
        aria-label={collapsed ? gt`Expand ${{ name }}` : gt`Collapse ${{ name }}`}
        onClick={() => props.onToggle(organizationId)}
      >
        <ChevronDownIcon
          aria-hidden
          className={cn("size-3 transition-transform", collapsed && "-rotate-90")}
        />
      </Button>
    </li>
  );
});
