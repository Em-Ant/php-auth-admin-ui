import { DEFAULT_PAGE_SIZE } from "@/entities/realms";
import type { RoleType } from "@/entities/roles";

export interface RolesListPageParams {
  client_id?: string;
  role_type?: RoleType;
  limit: number;
  offset: number;
}

const readBoundedInt = (
  value: string | null,
  fallback: number,
  min: number,
  max?: number,
) => {
  const parsed = Number(value);
  if (
    !Number.isInteger(parsed) ||
    parsed < min ||
    (max !== undefined && parsed > max)
  ) {
    return fallback;
  }
  return parsed;
};

const readRoleType = (value: string | null): RoleType | undefined =>
  value === "realm" || value === "client" ? value : undefined;

/** Filter intent lives in the URL (ADR-0002); the realm comes from the path. */
export const readRolesListParams = (
  searchParams: URLSearchParams,
): RolesListPageParams => {
  const client_id = searchParams.get("client_id") ?? undefined;
  const role_type = readRoleType(searchParams.get("role_type"));
  return {
    ...(client_id ? { client_id } : {}),
    ...(role_type ? { role_type } : {}),
    limit: readBoundedInt(searchParams.get("limit"), DEFAULT_PAGE_SIZE, 1, 200),
    offset: readBoundedInt(searchParams.get("offset"), 0, 0),
  };
};
