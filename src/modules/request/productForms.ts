import type { Capability, Catalogue } from "../catalogue/types";
import type { PortalRequest } from "./types";

export const PRODUCT_CATALOGUE = "app_engg_catalogue";
export const PRODUCT_TEAM = "app_engg";

export interface ProductField {
  key: string;
  label: string;
  multiline?: boolean;
  placeholder?: string;
  choices?: string[];
  /** Pick one or more repositories from the server's list. The value is their names, comma separated. */
  repositories?: boolean;
  /** The text to show when there is nothing to choose from. */
  empty?: string;
  /** What the value must look like, and what to say when it does not. */
  pattern?: RegExp;
  problem?: string;
}

const ENVIRONMENTS = ["Development", "Test", "Production"];

/**
 * The mandatory details each Product card asks for. Keep the keys in step with productDetails in
 * request-service, which rejects a request with missing or unknown details.
 */
export function productFieldsFor(capability: string, option: string): ProductField[] {
  switch (capability) {
    case "Grant repository access":
      return [{ key: "repository", label: "Which repositories do you want access to?", repositories: true }];
    case "Run GitHub workflow":
      return [
        { key: "repository", label: "Which repository is the workflow in?", placeholder: "For example mishcon/product-services" },
        { key: "workflowName", label: "Workflow name", placeholder: "For example build.yml" },
        { key: "branch", label: "Branch or ref", placeholder: "For example main" },
        { key: "environment", label: "Target environment", choices: ENVIRONMENTS },
        ...(option === "Run a release workflow" ? [{ key: "releaseVersion", label: "Release version or tag", placeholder: "For example v2.4.0" }] : []),
      ];
    case "Create a Jira project":
      return [
        { key: "projectName", label: "Project name", placeholder: "For example Client Portal" },
        { key: "projectKey", label: "Project key", placeholder: "2-10 capital letters or digits, for example CLP" },
        { key: "projectDescription", label: "Project description", multiline: true, placeholder: "What will the project track, and for whom?" },
      ];
    case "Request Jira project access":
      return [{ key: "projectName", label: "Which Jira project is this request for?", placeholder: "Project name or key" }];
    case "Create a Confluence space":
      return [
        { key: "spaceName", label: "Space name", placeholder: "For example Product Handbook" },
        { key: "spaceDescription", label: "Space description", multiline: true, placeholder: "What will the space hold, and who is it for?" },
      ];
    case "Request Confluence space access":
      return [{ key: "spaceName", label: "Which Confluence space is this request for?", placeholder: "Space name" }];
    case "Request an API key":
      return [
        { key: "apiName", label: "API or application name" },
        { key: "environment", label: "Environment", choices: ENVIRONMENTS },
        { key: "scope", label: "Required scope and purpose", multiline: true },
        ...(option === "Create a key" ? [] : [{ key: "keyReference", label: "Existing key identifier (never the key itself)" }]),
      ];
    default:
      // Cards a catalogue owner adds later.
      return [
        { key: "resourceName", label: "Name of what you need" },
        { key: "resourceDescription", label: "Description", multiline: true },
      ];
  }
}

/** The group whose admin approves this access, or null when it goes through L1 and L2. */
export function roleGroupFor(capability: string, option: string): string | null {
  const system = { "Grant repository access": "Repository", "Request Confluence space access": "Confluence", "Request Jira project access": "Jira" }[capability];
  const role = { "Read access": "Readers", "Write access": "Writers", "Admin access": "Admins", "Reviewer access": "Reviewers" }[option];
  return system && role ? `Product-${system}-${role}` : null;
}

/** What people in a team usually need next, on top of the read access they get when they join. */
const TEAM_RECOMMENDATIONS: Record<string, { capability: string; option: string; why: string }[]> = {
  [PRODUCT_TEAM]: [
    { capability: "Grant repository access", option: "Write access", why: "Push code to a repository" },
    { capability: "Request Confluence space access", option: "Write access", why: "Edit your team's pages" },
    { capability: "Request Jira project access", option: "Write access", why: "Create and update issues" },
    { capability: "Grant repository access", option: "Reviewer access", why: "Review pull requests" },
    { capability: "Run GitHub workflow", option: "Run a build workflow", why: "Build and test a branch" },
    { capability: "Request an API key", option: "Create a key", why: "Call an internal API" },
  ],
};

export interface Recommendation {
  catalogue: Catalogue;
  capability: Capability;
  optionIndex: number;
  why: string;
}

/** Requests to suggest to someone in these teams, without the ones they already hold or have open. */
export function recommendationsFor(teamIds: string[], catalogues: Catalogue[], requests: PortalRequest[], person: string): Recommendation[] {
  const catalogue = catalogues.find((c) => c.id === PRODUCT_CATALOGUE);
  if (!catalogue) return [];
  const covered = (capability: string, option: string) => requests.some((r) =>
    (r.targetUser ?? r.requester) === person && r.catalogueId === catalogue.id && r.capability === capability && r.option === option
    && (["PENDING_APPROVAL", "PROVISIONING"].includes(r.status)
      || (r.status === "ACTIVE" && (!r.expiresAt || Date.parse(r.expiresAt) > Date.now()))));
  return teamIds.flatMap((id) => TEAM_RECOMMENDATIONS[id] ?? []).flatMap(({ capability: name, option, why }) => {
    const capability = catalogue.capabilities.find((c) => c.name === name);
    const optionIndex = capability?.options.indexOf(option) ?? -1;
    return capability && optionIndex >= 0 && !covered(name, option) ? [{ catalogue, capability, optionIndex, why }] : [];
  });
}
