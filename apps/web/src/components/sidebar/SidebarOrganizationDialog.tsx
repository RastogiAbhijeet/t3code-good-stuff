import {
  DEFAULT_ORGANIZATION_ID,
  type EnvironmentId,
  type OrganizationId,
} from "@t3tools/contracts";
import { useGT } from "gt-react";
import { useId, useState } from "react";

import { randomUUID } from "~/lib/utils";
import { useNewProject } from "~/hooks/useNewProject";
import type { NewThreadHandler } from "~/hooks/useHandleNewThread";
import { projectEnvironment } from "~/state/projects";
import { serverEnvironment } from "~/state/server";
import { useAtomCommand } from "~/state/use-atom-command";
import { Button } from "../ui/button";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { useEnvironmentScope } from "~/state/session";
import { AuthSettingsWriteScope, AuthOrchestrationOperateScope } from "@t3tools/contracts";
import {
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { Label } from "../ui/label";

export type OrganizationDialogTarget = {
  readonly mode: "organization" | "project";
  readonly environmentId: EnvironmentId;
  readonly organizationId?: OrganizationId;
  readonly name: string;
  readonly projectsFolder: string | null;
};

export function SidebarOrganizationDialog({
  target,
  machines,
  onClose,
  onSelect,
  startThread,
  hasProjects,
}: {
  target: OrganizationDialogTarget;
  machines: ReadonlyArray<{
    environmentId: EnvironmentId;
    label: string;
    projectsFolder: string | null;
  }>;
  onClose: () => void;
  onSelect: (id: OrganizationId) => void;
  startThread: NewThreadHandler;
  hasProjects: (environmentId: EnvironmentId) => boolean;
}) {
  const gt = useGT();
  const id = useId();
  const saveSettings = useAtomCommand(serverEnvironment.updateSettings);
  const deleteOrganization = useAtomCommand(projectEnvironment.deleteOrganization);
  const createProject = useNewProject();
  const [name, setName] = useState(target.mode === "project" ? gt`Untitled project` : target.name);
  const [folder, setFolder] = useState(
    target.mode === "project" ? "" : (target.projectsFolder ?? ""),
  );
  const [saving, setSaving] = useState(false);
  const [environmentId, setEnvironmentId] = useState(target.environmentId);
  const machine = machines.find((entry) => entry.environmentId === environmentId);
  const canSubmit = useEnvironmentScope(
    environmentId,
    target.mode === "project" ? AuthOrchestrationOperateScope : AuthSettingsWriteScope,
  );
  const canRename =
    target.organizationId !== DEFAULT_ORGANIZATION_ID && target.mode === "organization";
  const deletableId = canRename ? target.organizationId : undefined;
  const occupied = deletableId !== undefined && hasProjects(environmentId);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose();
      }}
    >
      <DialogPopup className="sm:max-w-md">
        <form
          className="flex min-h-0 flex-col"
          onSubmit={async (event) => {
            event.preventDefault();
            if (saving || !canSubmit || !name.trim()) return;
            setSaving(true);
            const projectsFolder = folder.trim();
            if (target.mode === "project") {
              const completed = await createProject(
                {
                  environmentId,
                  name: name.trim(),
                  publishTo: null,
                  ...(target.organizationId === undefined
                    ? {}
                    : { organizationId: target.organizationId }),
                  ...(projectsFolder ? { projectsFolder } : {}),
                },
                async (project) => {
                  await startThread(project);
                },
              );
              setSaving(false);
              if (completed) onClose();
              return;
            }
            const organizationId = target.organizationId ?? randomUUID();
            const result = await saveSettings({
              environmentId,
              input: {
                patch: {
                  projectOrganizations: {
                    [organizationId]: { name: name.trim(), projectsFolder: projectsFolder || null },
                  },
                },
              },
            });
            setSaving(false);
            if (result._tag === "Success") {
              onSelect(organizationId);
              onClose();
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {target.mode === "project"
                ? gt`New project`
                : target.organizationId === undefined
                  ? gt`Add organization`
                  : gt`Organization settings`}
            </DialogTitle>
          </DialogHeader>
          <DialogPanel>
            {machines.length > 1 ? (
              <div className="flex flex-col gap-1.5">
                <Label id={`${id}-machine`}>{gt`Machine`}</Label>
                <Select
                  value={environmentId}
                  onValueChange={(value) => {
                    const choice = machines.find((entry) => entry.environmentId === value);
                    if (!choice) return;
                    setEnvironmentId(choice.environmentId);
                    setFolder(target.mode === "project" ? "" : (choice.projectsFolder ?? ""));
                  }}
                >
                  <SelectTrigger aria-labelledby={`${id}-machine`}>
                    <SelectValue>{machine?.label}</SelectValue>
                  </SelectTrigger>
                  <SelectPopup>
                    {machines.map((entry) => (
                      <SelectItem key={entry.environmentId} value={entry.environmentId}>
                        {entry.label}
                      </SelectItem>
                    ))}
                  </SelectPopup>
                </Select>
              </div>
            ) : null}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-name`}>{gt`Name`}</Label>
              <Input
                id={`${id}-name`}
                autoFocus
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                disabled={target.mode === "organization" && !canRename}
                maxLength={target.mode === "project" ? 200 : 100}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-folder`}>
                {target.mode === "project"
                  ? gt`Project location (optional)`
                  : gt`Default projects folder on this machine (optional)`}
              </Label>
              <Input
                id={`${id}-folder`}
                spellCheck={false}
                autoComplete="off"
                value={folder}
                onChange={(event) => setFolder(event.target.value)}
                placeholder={
                  target.mode === "project"
                    ? ((machine ? machine.projectsFolder : target.projectsFolder) ?? undefined)
                    : undefined
                }
              />
            </div>
            {occupied ? (
              <p className="text-sm text-muted-foreground">
                {gt`To delete this organization, move its projects to another organization first.`}
              </p>
            ) : null}
          </DialogPanel>
          <DialogFooter>
            {deletableId !== undefined ? (
              <Button
                type="button"
                variant="destructive-outline"
                className="sm:mr-auto"
                disabled={saving || !canSubmit || occupied}
                onClick={async () => {
                  setSaving(true);
                  const result = await deleteOrganization({
                    environmentId,
                    input: { organizationId: deletableId },
                  });
                  setSaving(false);
                  if (result._tag === "Success") onClose();
                }}
              >{gt`Delete organization`}</Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={saving}
            >{gt`Cancel`}</Button>
            <Button type="submit" disabled={saving || !canSubmit || !name.trim()}>
              {target.mode === "project" ? gt`Create project` : gt`Save`}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
