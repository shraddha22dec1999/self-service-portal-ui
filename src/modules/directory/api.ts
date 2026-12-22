import { request } from "../../core/http";

export interface DirectoryGroup {
  name: string;
  description: string;
  owner: string | null;
  requiredKts: string[];
  memberCount: number;
}

export interface DirectoryMember {
  username: string;
  addedAt: string;
  expiresAt: string | null;
}

export interface KnowledgeTransfer {
  name: string;
  completed: boolean;
  evidence: string | null;
  updatedBy: string | null;
  updatedAt: string | null;
}

const base = "/api/v1/provisioning/directory";

export const directoryApi = {
  groups: (user: string, query = "") =>
    request<DirectoryGroup[]>(user, `${base}/groups${query ? `?${new URLSearchParams({ q: query })}` : ""}`),
  registerExisting: (user: string, input: {
    name: string;
    description: string;
    requiredKts: string[];
    members: string[];
  }) => request<DirectoryGroup>(user, `${base}/groups/register`, { method: "POST", body: input }),
  members: (user: string, group: string) =>
    request<DirectoryMember[]>(user, `${base}/groups/${encodeURIComponent(group)}/members`),
  groupsForUser: (user: string, username: string) =>
    request<DirectoryGroup[]>(user, `${base}/users/${encodeURIComponent(username)}/groups`),
  knowledgeTransfers: (user: string, group: string, username: string) =>
    request<KnowledgeTransfer[]>(user, `${base}/groups/${encodeURIComponent(group)}/users/${encodeURIComponent(username)}/knowledge-transfers`),
  updateKnowledgeTransfer: (user: string, username: string, ktName: string, completed: boolean, evidence: string) =>
    request<KnowledgeTransfer>(
      user,
      `${base}/users/${encodeURIComponent(username)}/knowledge-transfers/${encodeURIComponent(ktName)}`,
      { method: "PUT", body: { completed, evidence } },
    ),
};
