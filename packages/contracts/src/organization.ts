import * as Schema from "effect/Schema";
import { TrimmedNonEmptyString } from "./baseSchemas.ts";

export const DEFAULT_ORGANIZATION_ID = "default";
const isUuid = Schema.is(Schema.String.check(Schema.isUUID(4)));
export const OrganizationId = Schema.String.check(
  Schema.makeFilter((value) => value === DEFAULT_ORGANIZATION_ID || isUuid(value)),
);
export type OrganizationId = typeof OrganizationId.Type;

export const ProjectOrganization = Schema.Struct({
  name: TrimmedNonEmptyString.check(Schema.isMaxLength(100)),
  projectsFolder: Schema.NullOr(TrimmedNonEmptyString),
});
export type ProjectOrganization = typeof ProjectOrganization.Type;
