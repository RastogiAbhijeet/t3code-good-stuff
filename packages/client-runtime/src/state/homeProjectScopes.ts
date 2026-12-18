import { DEFAULT_ORGANIZATION_ID } from "@t3tools/contracts";
import type {
  OrganizationId,
  ServerConfig,
  EnvironmentId,
  ProjectId,
  ScopedProjectRef,
  SidebarProjectGroupingMode,
  SidebarProjectSortOrder,
} from "@t3tools/contracts";
import * as Arr from "effect/Array";
import * as Order from "effect/Order";
import { mFallback, msg, type M } from "gt-i18n";

import type { EnvironmentProject, EnvironmentThreadShell } from "./models.ts";
import {
  buildProjectGroups,
  memberIconFallbacks,
  pickableProjectGroups,
  resolveScratchProjectScopeKey,
} from "./projectGrouping.ts";
import { getThreadSortTimestamp, toSortableTimestamp } from "./threadSort.ts";

/** The project choices of a mobile thread list's filter: one per project group. */
export type HomeProjectSortOrder = Exclude<SidebarProjectSortOrder, "manual">;

export interface HomeProjectScope {
  readonly key: string;
  readonly title: string;
  readonly representative: EnvironmentProject;
  readonly projects: ReadonlyArray<EnvironmentProject>;
  readonly projectRefs: ReadonlyArray<ScopedProjectRef>;
  readonly pinned: boolean;
  readonly archived: boolean;
}

export function buildOrganizationThreadScopes(
  projects: ReadonlyArray<EnvironmentProject>,
  configs: Iterable<readonly [EnvironmentId, Pick<ServerConfig, "settings"> | null]>,
  environmentId: EnvironmentId | null,
  resolve: M = mFallback,
) {
  const names = new Map<OrganizationId, string>([
    [DEFAULT_ORGANIZATION_ID, resolve(msg("Default organization"))],
  ]);
  for (const [id, config] of configs) {
    if (environmentId !== null && id !== environmentId) continue;
    for (const [id, organization] of Object.entries(config?.settings.projectOrganizations ?? {})) {
      if (id !== DEFAULT_ORGANIZATION_ID) names.set(id, organization.name);
    }
  }
  const refsByOrganization = new Map<OrganizationId, ScopedProjectRef[]>();
  for (const project of projects) {
    if (environmentId !== null && project.environmentId !== environmentId) continue;
    const organizationId = project.organizationId ?? DEFAULT_ORGANIZATION_ID;
    const ref = { environmentId: project.environmentId, projectId: project.id };
    const refs = refsByOrganization.get(organizationId);
    if (refs) refs.push(ref);
    else refsByOrganization.set(organizationId, [ref]);
  }
  return Array.from(names, ([id, label]) => ({
    id,
    key: `organization-scope:${id}`,
    label,
    projectRefs: refsByOrganization.get(id) ?? [],
  }));
}

export interface OrganizationFolderListItem {
  readonly type: "organization-folder";
  readonly id: OrganizationId;
  readonly key: string;
  readonly label: string;
  readonly collapsed: boolean;
}

export function groupOrganizationFolderRows<
  Row extends {
    readonly type: string;
    readonly folderKey?: string;
    readonly item?: { readonly variant: string };
  },
>(
  rows: ReadonlyArray<Row>,
  projectScopes: ReadonlyMap<string, HomeProjectScope>,
  organizations: ReturnType<typeof buildOrganizationThreadScopes>,
  collapsed: ReadonlySet<OrganizationId>,
): ReadonlyArray<Row | OrganizationFolderListItem> {
  const before: Row[] = [];
  const after: Row[] = [];
  const branches = new Map<OrganizationId, Row[]>();
  let branch: Row[] | undefined;
  let reachedBranches = false;
  for (const row of rows) {
    if (row.type === "v2-project-folder" && row.folderKey !== undefined) {
      const project = projectScopes.get(row.folderKey)?.representative;
      const id = project?.organizationId ?? DEFAULT_ORGANIZATION_ID;
      branch = branches.get(id);
      if (!branch) {
        branch = [];
        branches.set(id, branch);
      }
      reachedBranches = true;
      branch.push(row);
      continue;
    }
    if (branch && (row.type === "v2-project-folder-more" || row.item?.variant === "folder")) {
      branch.push(row);
      continue;
    }
    branch = undefined;
    if (
      row.type === "v2-working-shelf" ||
      row.type === "v2-snoozed-shelf" ||
      row.type === "v2-settled-shelf"
    )
      reachedBranches = true;
    if (reachedBranches) after.push(row);
    else before.push(row);
  }
  const out: Array<Row | OrganizationFolderListItem> = before;
  for (const { id, key, label } of organizations) {
    const closed = collapsed.has(id);
    out.push({ type: "organization-folder", id, key, label, collapsed: closed });
    if (!closed) out.push(...(branches.get(id) ?? []));
    branches.delete(id);
  }
  for (const remaining of branches.values()) out.push(...remaining);
  return [...out, ...after];
}

const projectKey = (environmentId: EnvironmentId, projectId: ProjectId) =>
  `${environmentId}:${projectId}`;

function getProjectSortTimestamp(
  project: EnvironmentProject,
  sortOrder: HomeProjectSortOrder,
): number {
  return sortOrder === "created_at"
    ? (toSortableTimestamp(project.createdAt) ?? Number.NEGATIVE_INFINITY)
    : (toSortableTimestamp(project.updatedAt) ??
        toSortableTimestamp(project.createdAt) ??
        Number.NEGATIVE_INFINITY);
}

export function buildHomeProjectScopes(
  input: {
    readonly projects: ReadonlyArray<EnvironmentProject>;
    readonly environmentId: EnvironmentId | null;
    readonly projectGroupingMode: SidebarProjectGroupingMode;
  },
  resolve: M = mFallback,
): ReadonlyArray<HomeProjectScope> {
  const projects = input.projects.filter(
    (project) => input.environmentId === null || project.environmentId === input.environmentId,
  );
  return buildProjectGroups(
    {
      projects,
      groupScratchProjects: true,
      settings: {
        sidebarProjectGroupingMode: input.projectGroupingMode,
        sidebarProjectGroupingOverrides: {},
      },
    },
    resolve,
  ).map((group) => {
    return {
      key: group.key,
      title: group.label,
      representative: group.representative,
      projects: group.members.map((member) => member.project),
      projectRefs: group.memberProjectRefs,
      pinned: group.pinned,
      archived: group.archived,
    };
  });
}

/** For each checkout, the projects in its group whose icons its rows try when it has none. */
export function homeProjectIconFallbacksByKey(scopes: ReadonlyArray<HomeProjectScope>) {
  return new Map(
    scopes.flatMap((scope) =>
      scope.projects.flatMap((project) => {
        const fallbacks = memberIconFallbacks(scope.projects, scope.representative, project);
        return fallbacks.length > 0
          ? [[projectKey(project.environmentId, project.id), fallbacks] as const]
          : [];
      }),
    ),
  );
}

/** The scope the thread list's project filter shows; an archived or unknown key shows all projects. */
export function resolveHomeProjectFilterScope(
  scopes: ReadonlyArray<HomeProjectScope>,
  projects: ReadonlyArray<EnvironmentProject>,
  options: {
    readonly selectedProjectKey: string | null;
    readonly projectGroupingMode: SidebarProjectGroupingMode;
  },
): HomeProjectScope | null {
  // A legacy per-environment scratch key resolves here; the stored value is only
  // rewritten when the user picks a filter.
  const key = resolveScratchProjectScopeKey(options.selectedProjectKey, projects, {
    sidebarProjectGroupingMode: options.projectGroupingMode,
    sidebarProjectGroupingOverrides: {},
  });
  return pickableProjectGroups(scopes).find((scope) => scope.key === key) ?? null;
}

export function findHomeProjectScope(
  scopes: ReadonlyArray<HomeProjectScope>,
  key: string | null,
): HomeProjectScope | null {
  if (key === null) {
    return null;
  }
  return (
    scopes.find((scope) => scope.key === key) ??
    scopes.find((scope) =>
      scope.projectRefs.some(
        (projectRef) => projectKey(projectRef.environmentId, projectRef.projectId) === key,
      ),
    ) ??
    null
  );
}

export function sortHomeProjectScopes(input: {
  readonly scopes: ReadonlyArray<HomeProjectScope>;
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
  readonly pendingTasks: ReadonlyArray<{
    readonly environmentId: EnvironmentId;
    readonly projectId: ProjectId;
    readonly createdAt: string;
  }>;
  readonly projectSortOrder: HomeProjectSortOrder;
}): ReadonlyArray<HomeProjectScope> {
  const scopeKeyByProjectRef = new Map(
    input.scopes.flatMap((scope) =>
      scope.projectRefs.map(
        (projectRef) =>
          [projectKey(projectRef.environmentId, projectRef.projectId), scope.key] as const,
      ),
    ),
  );
  const latestActivityByScope = new Map<string, number>();
  const recordActivity = (scopeKey: string | undefined, timestamp: number) => {
    if (!scopeKey || !Number.isFinite(timestamp)) return;
    latestActivityByScope.set(
      scopeKey,
      Math.max(latestActivityByScope.get(scopeKey) ?? Number.NEGATIVE_INFINITY, timestamp),
    );
  };

  for (const thread of input.threads) {
    if (thread.archivedAt !== null) continue;
    recordActivity(
      scopeKeyByProjectRef.get(projectKey(thread.environmentId, thread.projectId)),
      getThreadSortTimestamp(thread, input.projectSortOrder),
    );
  }
  for (const pendingTask of input.pendingTasks) {
    recordActivity(
      scopeKeyByProjectRef.get(projectKey(pendingTask.environmentId, pendingTask.projectId)),
      Date.parse(pendingTask.createdAt),
    );
  }

  return Arr.sort(
    input.scopes,
    Order.mapInput(
      Order.Struct({
        timestamp: Order.flip(Order.Number),
        title: Order.String,
        key: Order.String,
      }),
      (scope: HomeProjectScope) => ({
        timestamp:
          latestActivityByScope.get(scope.key) ??
          Math.max(
            ...scope.projects.map((project) =>
              getProjectSortTimestamp(project, input.projectSortOrder),
            ),
          ),
        title: scope.title,
        key: scope.key,
      }),
    ),
  );
}

/** Boring-mode folder scopes in activity order with archived projects last. */
export function buildBoringProjectFolderScopes(input: {
  readonly projectScopes: ReadonlyArray<HomeProjectScope>;
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
  readonly filterScope: HomeProjectScope | null;
}): ReadonlyArray<HomeProjectScope> {
  if (input.filterScope !== null) return [input.filterScope];
  const sorted = sortHomeProjectScopes({
    scopes: input.projectScopes,
    threads: input.threads,
    pendingTasks: [],
    projectSortOrder: "updated_at",
  });
  return [...pickableProjectGroups(sorted), ...sorted.filter((scope) => scope.archived)];
}

/** Convert boring-mode folder scopes into `buildThreadListV2Items` folder groups. */
export function toProjectFolderGroups(
  scopes: ReadonlyArray<HomeProjectScope>,
  filterActive: boolean,
) {
  return scopes.map((scope) => ({
    key: scope.key,
    memberProjectRefs: scope.projectRefs,
    keepEmpty: filterActive || (scope.pinned && !scope.archived),
  }));
}

/** Target project for a folder's `+` button, preferring the open thread's checkout when eligible. */
export function resolveProjectFolderNewThreadProject(input: {
  readonly scope: HomeProjectScope;
  readonly preferredProjectRef?: ScopedProjectRef | null | undefined;
  readonly canOperate: (environmentId: EnvironmentId) => boolean;
}): EnvironmentProject | undefined {
  if (input.scope.archived) return undefined;
  const eligible = (project: EnvironmentProject) =>
    !project.isScratch && project.archivedAt == null && input.canOperate(project.environmentId);
  const preferred = input.preferredProjectRef;
  return (
    (preferred
      ? input.scope.projects.find(
          (project) =>
            project.environmentId === preferred.environmentId &&
            project.id === preferred.projectId &&
            eligible(project),
        )
      : undefined) ?? [input.scope.representative, ...input.scope.projects].find(eligible)
  );
}
