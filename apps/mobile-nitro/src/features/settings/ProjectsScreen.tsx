import { DEFAULT_ORGANIZATION_ID, type EnvironmentId } from "@t3tools/contracts";
import { randomUUID } from "../../platform/native.ts";
import { serverEnvironment } from "../../state/server.ts";
import { useAtomValue } from "@effect/atom-react";
import { errorDisplayMessage } from "@t3tools/client-runtime/errors";
import {
  deriveProjectGroupLabel,
  pickableProjectGroups,
  type ProjectGroup,
} from "@t3tools/client-runtime/state/project-grouping";
import { planProjectRemoval } from "@t3tools/client-runtime/state/projects";
import {
  runAtomCommand,
  squashAtomCommandFailure,
  type AtomCommandResult,
} from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import { msg, plural, part } from "gt-i18n";
import { useState } from "react";
import { useNavigation, useRoute } from "nitro-ui-navigation";
import type { StackNavigationProp } from "nitro-ui-navigation";

import { m as mNow, type MessageResolver, useMessages } from "../../i18n/messages.ts";
import type { AddProjectRoutes, SettingsRoutes } from "../../routes.ts";
import { environmentPresentations } from "../../state/environments.ts";
import { projectEnvironment, projectGroupsAtom } from "../../state/projects.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import { environmentThreadShells } from "../../state/threads.ts";
import { GroupedRow, GroupedSection } from "../../ui/Grouped.tsx";
import {
  ActionRow,
  ConfirmRow,
  FieldRow,
  Note,
  SettingsPage,
  TextBlock,
  ToggleRow,
} from "./controls.tsx";
import { ProjectRepositoriesSection } from "./ProjectRepositoriesSection.tsx";

type Navigation = StackNavigationProp<SettingsRoutes & AddProjectRoutes>;

const checkoutCount = (count: number, m: MessageResolver) =>
  m(
    msg`${plural({ count }, { one: part`${{ count }} checkout`, other: part`${{ count }} checkouts` })}`,
  );

export function ProjectsScreen() {
  const navigation = useNavigation<Navigation>();
  const m = useMessages();
  const groups = useAtomValue(projectGroupsAtom);
  const presentations = useAtomValue(environmentPresentations.presentationsAtom);
  const open = pickableProjectGroups(groups);
  const archived = groups.filter((group) => group.archived);
  const row = (group: ProjectGroup<EnvironmentProject>) => (
    <GroupedRow
      key={group.key}
      icon={group.pinned ? "pin" : "folder"}
      title={group.label}
      subtitle={checkoutCount(group.members.length, m)}
      chevron
      onPress={() => navigation.push("Project", { groupKey: group.key })}
    />
  );
  return (
    <SettingsPage>
      <GroupedSection key="add">
        <GroupedRow
          icon="plus"
          title={m(msg("Add project"))}
          subtitle={m(msg("Clone a repository, open a folder, or start a new one"))}
          chevron
          onPress={() => navigation.push("AddProject", undefined)}
        />
      </GroupedSection>
      {groups.length === 0 ? (
        <Note>{m(msg("Connect an environment with projects to manage them."))}</Note>
      ) : null}
      {open.length > 0 ? (
        <GroupedSection footer={m(msg("Grouped as Settings → General says."))}>
          {open.map(row)}
        </GroupedSection>
      ) : null}
      {archived.length > 0 ? (
        <GroupedSection
          title={m(msg({ context: "section heading for archived projects" })`Archived`)}
        >
          {archived.map(row)}
        </GroupedSection>
      ) : null}
      {Array.from(presentations, ([environmentId, presentation]) =>
        presentation.connection.phase !== "connected" ? null : (
          <OrganizationSettings
            key={environmentId}
            environmentId={environmentId}
            label={presentation.entry.target.label}
          />
        ),
      )}
    </SettingsPage>
  );
}

function OrganizationSettings(props: { environmentId: EnvironmentId; label: string }) {
  const m = useMessages();
  const config = useAtomValue(serverEnvironment.configValueAtom(props.environmentId));
  const organizations = config?.settings.projectOrganizations ?? {};
  const [selected, setSelected] = useState<string | null>(null);
  const defaultName = m(msg("Default organization"));
  return (
    <GroupedSection title={m(msg`Organizations on ${{ environment: props.label }}`)}>
      <GroupedRow
        icon="plus"
        title={m(msg("Add organization"))}
        onPress={() => setSelected(null)}
      />
      <GroupedRow
        icon="folder"
        title={defaultName}
        onPress={() => setSelected(DEFAULT_ORGANIZATION_ID)}
      />
      {Object.entries(organizations)
        .filter(([id]) => id !== DEFAULT_ORGANIZATION_ID)
        .map(([id, organization]) => (
          <GroupedRow
            key={id}
            icon="folder"
            title={organization.name}
            onPress={() => setSelected(id)}
          />
        ))}
      <OrganizationForm
        key={selected ?? ""}
        environmentId={props.environmentId}
        id={selected}
        name={
          selected === DEFAULT_ORGANIZATION_ID
            ? defaultName
            : (organizations[selected ?? ""]?.name ?? "")
        }
        folder={organizations[selected ?? ""]?.projectsFolder ?? ""}
        onSave={setSelected}
      />
    </GroupedSection>
  );
}

function OrganizationForm(props: {
  environmentId: EnvironmentId;
  id: string | null;
  name: string;
  folder: string;
  onSave: (id: string) => void;
}) {
  const m = useMessages();
  const [name, setName] = useState(props.name);
  const [folder, setFolder] = useState(props.folder);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      {props.id === DEFAULT_ORGANIZATION_ID ? null : (
        <FieldRow
          placeholder={m(msg("Organization name"))}
          defaultValue={props.name}
          onChange={setName}
        />
      )}
      <FieldRow
        placeholder={m(msg("Default projects folder on this machine (optional)"))}
        defaultValue={props.folder}
        onChange={setFolder}
      />
      <ActionRow
        icon="checkmark"
        title={m(msg("Save organization"))}
        busy={saving}
        disabled={!name.trim()}
        onPress={async () => {
          if (saving || !name.trim()) return;
          setSaving(true);
          const id = props.id ?? randomUUID();
          const result = await runAtomCommand(appAtomRegistry, serverEnvironment.updateSettings, {
            environmentId: props.environmentId,
            input: {
              patch: {
                projectOrganizations: {
                  [id]: { name: name.trim(), projectsFolder: folder.trim() || null },
                },
              },
            },
          });
          setSaving(false);
          setError(failureText(result));
          if (result._tag === "Success") props.onSave(id);
        }}
      />
      {error === null ? null : <Note tone="danger">{error}</Note>}
    </>
  );
}

function failureText(result: AtomCommandResult<unknown, unknown>): string | null {
  if (result._tag === "Success") return null;
  const failure = squashAtomCommandFailure(result);
  return failure instanceof Error
    ? (errorDisplayMessage(failure, mNow) ?? failure.message)
    : mNow(msg("An error occurred."));
}

export function ProjectScreen() {
  const { groupKey } = useRoute().params as SettingsRoutes["Project"];
  const m = useMessages();
  const group = useAtomValue(projectGroupsAtom).find((entry) => entry.key === groupKey);
  if (group === undefined) {
    return (
      <SettingsPage>
        <Note>{m(msg("This project is no longer on a connected environment."))}</Note>
      </SettingsPage>
    );
  }
  return <ProjectOverview key={group.key} group={group} />;
}

function ProjectOverview(props: { readonly group: ProjectGroup<EnvironmentProject> }) {
  const navigation = useNavigation<Navigation>();
  const m = useMessages();
  const presentations = useAtomValue(environmentPresentations.presentationsAtom);
  const threads = useAtomValue(environmentThreadShells.threadShellsAtom);
  const members = props.group.members.map((member) => member.project);
  const displayName = deriveProjectGroupLabel({
    groupKey: props.group.key,
    representative: members[0]!,
    members,
  });
  const [name, setName] = useState(displayName);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const labelOf = (project: EnvironmentProject) =>
    presentations.get(project.environmentId)?.entry.target.label ?? null;
  const connected = (project: EnvironmentProject) =>
    presentations.get(project.environmentId)?.connection.phase === "connected";
  const canOrganize = members.every(
    (member) =>
      connected(member) &&
      presentations.get(member.environmentId)?.serverConfig?.environment.capabilities
        .projectOrganization === true,
  );

  const runAll = async (
    targets: ReadonlyArray<EnvironmentProject>,
    action: (member: EnvironmentProject) => Promise<AtomCommandResult<unknown, unknown>>,
  ) => {
    if (pending) return false;
    setPending(true);
    setError(null);
    for (const member of targets) {
      const failure = failureText(await action(member));
      if (failure !== null) {
        setPending(false);
        setError(`${member.title}: ${failure}`);
        return false;
      }
    }
    setPending(false);
    return true;
  };
  const update = (input: {
    readonly title?: string;
    readonly pinned?: boolean;
    readonly archived?: boolean;
  }) =>
    runAll(members, (member) =>
      runAtomCommand(appAtomRegistry, projectEnvironment.update, {
        environmentId: member.environmentId,
        input: { projectId: member.id, ...input },
      }),
    );
  const remove = (targets: ReadonlyArray<EnvironmentProject>) =>
    void runAll(targets, (member) =>
      runAtomCommand(appAtomRegistry, projectEnvironment.delete, {
        environmentId: member.environmentId,
        input: { projectId: member.id, force: true },
      }),
    ).then((removed) => {
      if (removed && targets.length === members.length) navigation.goBack();
    });
  const plan = (targets: ReadonlyArray<EnvironmentProject>) =>
    planProjectRemoval(
      {
        members: targets.map((member) => ({ ...member, environmentLabel: labelOf(member) })),
        groupMemberCount: members.length,
        hasOtherMembers: false,
        displayName,
        threads,
      },
      m,
    );
  const trimmed = name.trim();

  return (
    <SettingsPage>
      <GroupedSection title={m(msg("Project"))} footer={checkoutCount(members.length, m)}>
        <FieldRow
          placeholder={m(msg("Project name"))}
          defaultValue={displayName}
          onChange={setName}
        />
        <ActionRow
          icon="checkmark.circle"
          title={m(msg("Save project name"))}
          busy={pending}
          disabled={trimmed === "" || trimmed === displayName || !members.every(connected)}
          onPress={() => void update({ title: trimmed })}
        />
      </GroupedSection>
      <GroupedSection
        title={m(msg("Organize"))}
        {...(canOrganize
          ? {}
          : { footer: m(msg("Connect every machine with this project to change this.")) })}
      >
        <ToggleRow
          title={m(msg({ context: "verb, keep the project at the top" })`Pin`)}
          description={m(msg("Pinned projects come first in project pickers."))}
          value={props.group.pinned}
          disabled={!canOrganize || pending}
          onChange={(pinned) => void update({ pinned })}
        />
        <ToggleRow
          title={m(msg("Archive project"))}
          description={m(msg("Hidden from project pickers. Threads and files are kept."))}
          value={props.group.archived}
          disabled={!canOrganize || pending}
          onChange={(archived) => void update({ archived })}
        />
      </GroupedSection>
      <GroupedSection title={m(msg("Checkouts"))}>
        {members.flatMap((member) => [
          <TextBlock
            key={`${member.environmentId}:${member.id}`}
            title={labelOf(member) ?? m(msg("Environment"))}
            lines={[member.workspaceRoot]}
          />,
          ...Object.entries({
            ...presentations.get(member.environmentId)?.serverConfig?.settings.projectOrganizations,
            [DEFAULT_ORGANIZATION_ID]: { name: m(msg("Default organization")) },
          }).map(([organizationId, organization]) => (
            <GroupedRow
              key={`${member.environmentId}:${member.id}:${organizationId}`}
              title={organization.name}
              subtitle={
                organizationId === (member.organizationId ?? DEFAULT_ORGANIZATION_ID)
                  ? m(msg("Current organization"))
                  : m(msg("Move to organization"))
              }
              icon={
                organizationId === (member.organizationId ?? DEFAULT_ORGANIZATION_ID)
                  ? "checkmark"
                  : "folder"
              }
              onPress={
                pending ||
                !connected(member) ||
                organizationId === (member.organizationId ?? DEFAULT_ORGANIZATION_ID)
                  ? undefined
                  : () =>
                      void runAll([member], (checkout) =>
                        runAtomCommand(appAtomRegistry, projectEnvironment.update, {
                          environmentId: checkout.environmentId,
                          input: { projectId: checkout.id, organizationId },
                        }),
                      ).then((updated) => {
                        if (updated) navigation.goBack();
                      })
              }
            />
          )),
          ...(members.length > 1
            ? [
                <ConfirmRow
                  key={`${member.environmentId}:${member.id}:remove`}
                  icon="minus.circle"
                  title={m(msg("Remove checkout"))}
                  confirmTitle={plan([member]).confirmationMessage}
                  destructive
                  disabled={pending || !connected(member)}
                  onConfirm={() => remove([member])}
                />,
              ]
            : []),
        ])}
      </GroupedSection>
      {members.map((member) => (
        <ProjectRepositoriesSection
          key={`${member.environmentId}:${member.id}`}
          member={member}
          title={
            members.length === 1
              ? m(msg("Repositories"))
              : m(msg`Repositories · ${{ environment: labelOf(member) ?? m(msg("Environment")) }}`)
          }
        />
      ))}
      <GroupedSection>
        <ConfirmRow
          icon="trash"
          title={m(msg("Remove project"))}
          confirmTitle={plan(members).confirmationMessage}
          destructive
          disabled={pending || !members.every(connected)}
          onConfirm={() => remove(members)}
        />
      </GroupedSection>
      {error === null ? null : <Note tone="danger">{error}</Note>}
    </SettingsPage>
  );
}
