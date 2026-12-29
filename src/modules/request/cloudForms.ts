import type { CloudInventory } from "../provisioning/types";
import type { ProductField } from "./productForms";

export const CLOUD_CATALOGUE = "cloud_catalogue";

const ACCOUNTS = ["Development", "Test", "Production"];
const REGIONS = ["UK South", "UK West"];
const SIZES = ["Small", "Medium", "Large"];
const NAME = { pattern: /^[a-z][a-z0-9-]{1,38}[a-z0-9]$/, problem: "Use 3-40 small letters, digits or dashes, starting with a letter." };
const TAGS: ProductField[] = [
  { key: "application", label: "Application or service", placeholder: "For example Client Portal" },
  { key: "costCentre", label: "Cost centre", placeholder: "For example CC-5120", pattern: /^CC-[0-9]{4}$/, problem: "A cost centre looks like CC-5120." },
  { key: "monthlyBudget", label: "Monthly budget in euros", placeholder: "For example 500", pattern: /^[1-9][0-9]{0,6}$/, problem: "Enter a whole number of euros, at least 1." },
];
const ACCOUNT: ProductField = { key: "account", label: "Which cloud account?", choices: ACCOUNTS };

export type CloudTiming = "none" | "optional" | "required";

/** Cards that change one person's access, so they can be raised for someone else. */
export const isCloudAccess = (capability: string) => capability === "Manage cloud access" || capability === "Request a cloud role";

/**
 * The mandatory details each Cloud card asks for and how long it lasts. Keep it in step with
 * CloudCatalogue in portal-common, which the server checks requests against.
 */
export function cloudCard(capability: string, option: string, inventory: CloudInventory | null | undefined): { fields: ProductField[]; timing: CloudTiming } {
  const environment: ProductField = { key: "environmentName", label: "Which environment?",
    choices: inventory?.environments.map((e) => e.name) ?? [], empty: "There are no environments yet. Create one first." };
  const group: ProductField = { key: "resourceGroupName", label: "Which resource group?",
    choices: inventory?.resourceGroups.map((g) => g.name) ?? [], empty: "There are no resource groups yet. Create one first." };
  switch (capability) {
    case "Provision an environment":
      if (option === "Decommission an environment") return { fields: [environment], timing: "none" };
      if (option === "Resize or extend an environment") return { fields: [
        environment,
        { key: "size", label: "Size", choices: ["Keep the current size", ...SIZES] },
        { key: "extendBy", label: "Extend by", choices: ["Keep the current end date", "30 days", "90 days"] },
      ], timing: "none" };
      return { fields: [
        { key: "environmentName", label: "Environment name", placeholder: "For example client-portal-dev", ...NAME },
        TAGS[0],
        { key: "region", label: "Region", choices: REGIONS },
        { key: "size", label: "Size", choices: SIZES },
      ], timing: option === "Create a prod environment" ? "none" : "optional" };
    case "Create a resource group":
      if (option === "Delete a resource group") return { fields: [group], timing: "none" };
      if (option === "Set tags and budget") return { fields: [group, ...TAGS], timing: "none" };
      return { fields: [
        { key: "resourceGroupName", label: "Resource group name", placeholder: "For example client-portal-rg", ...NAME },
        ACCOUNT,
        { key: "region", label: "Region", choices: REGIONS },
        ...TAGS,
      ], timing: "none" };
    case "Manage cloud access":
      if (option === "Revoke access") return { fields: [ACCOUNT], timing: "none" };
      return { fields: [ACCOUNT, { key: "role", label: option === "Change a role" ? "New role" : "Role", choices: ["Reader", "Contributor"] }], timing: "optional" };
    case "Request a cloud role":
      return { fields: [ACCOUNT], timing: "required" };
    default:
      // Cards a catalogue owner adds later.
      return { fields: [
        { key: "resourceName", label: "Name of what you need" },
        { key: "resourceDescription", label: "Description", multiline: true },
      ], timing: "optional" };
  }
}

/** What happens once the request is approved, in one sentence. */
export function cloudHint(capability: string, option: string): string | null {
  switch (option) {
    case "Create a dev environment":
    case "Create a test environment": return "At the end of the period the environment is decommissioned automatically. You can ask to extend it before then.";
    case "Create a prod environment": return "A prod environment stays until someone asks to decommission it.";
    case "Decommission an environment": return "The environment is removed as soon as both approvals are in. This cannot be undone.";
    case "Delete a resource group": return "The resource group is deleted as soon as both approvals are in. This cannot be undone.";
    case "Revoke access": return "This removes every role the person has in the account.";
    case "Change a role": return "The new role replaces every role the person has in the account.";
    default: return capability === "Request a cloud role" ? "Cloud roles are always for a limited time and are removed automatically." : null;
  }
}
