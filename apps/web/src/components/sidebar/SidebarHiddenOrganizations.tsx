import type { OrganizationId } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { EyeIcon, EyeOffIcon } from "lucide-react";
import { memo } from "react";

import { Button } from "../ui/button";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "../ui/menu";

export const SidebarHiddenOrganizations = memo(function SidebarHiddenOrganizations({
  organizations,
  hiddenIds,
  onShow,
}: {
  organizations: ReadonlyMap<OrganizationId, string>;
  hiddenIds: readonly string[];
  onShow: (id: OrganizationId) => void;
}) {
  const gt = useGT();
  const hidden = [...organizations].filter(([id]) => hiddenIds.includes(id));
  if (hidden.length === 0) return null;
  return (
    <li className="mx-0.5 list-none">
      <Menu>
        <MenuTrigger render={<Button variant="ghost-muted" size="sm" />}>
          <EyeOffIcon aria-hidden />
          {gt`Hidden organizations`}
        </MenuTrigger>
        <MenuPopup align="start">
          {hidden.map(([id, name]) => (
            <MenuItem key={id} onClick={() => onShow(id)}>
              <EyeIcon aria-hidden />
              {gt`Show ${{ name }} in sidebar`}
            </MenuItem>
          ))}
        </MenuPopup>
      </Menu>
    </li>
  );
});
