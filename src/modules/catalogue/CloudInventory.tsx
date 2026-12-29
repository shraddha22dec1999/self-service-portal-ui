import { displayUser } from "../../core/identity";
import { money } from "../../core/format";
import { usePortal } from "../../core/portal";
import { ErrorNote, Loading, useLoad } from "../../core/ui";
import { provisioningApi } from "../provisioning/api";

const day = (value: string) => new Date(value).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

/** The environments and resource groups that approved Cloud requests have created. */
export function CloudInventoryPanel() {
  const { user, data } = usePortal();
  const inventory = useLoad(() => provisioningApi.cloud(user), [user, data]);
  return (
    <section style={{ marginTop: 28 }} aria-labelledby="cloud-inventory-title">
      <h2 id="cloud-inventory-title">What is running now</h2>
      <p className="sub" style={{ marginBottom: 14 }}>Created by approved requests, in the portal's local cloud simulator. No real cloud account is connected.</p>
      {inventory.error ? <ErrorNote message={inventory.error} onRetry={inventory.reload} />
        : !inventory.data ? <Loading message="Loading environments…" /> : (
          <>
            <h3 style={{ margin: "0 0 8px" }}>Environments</h3>
            <div className="tw"><table>
              <thead><tr><th>Name</th><th>Account</th><th>Application</th><th>Region</th><th>Size</th><th>Requested by</th><th>Ends</th></tr></thead>
              <tbody>{inventory.data.environments.length ? inventory.data.environments.map((e) => (
                <tr key={e.name}><td><b>{e.name}</b></td><td>{e.account}</td><td>{e.application}</td><td>{e.region}</td><td>{e.size}</td>
                  <td>{displayUser(e.requestedBy)}</td><td>{e.expiresAt ? day(e.expiresAt) : "No end date"}</td></tr>
              )) : <tr><td colSpan={7} className="mut">No environments yet</td></tr>}</tbody>
            </table></div>
            <h3 style={{ margin: "20px 0 8px" }}>Resource groups</h3>
            <div className="tw"><table>
              <thead><tr><th>Name</th><th>Account</th><th>Application</th><th>Region</th><th>Cost centre</th><th>Monthly budget</th><th>Requested by</th></tr></thead>
              <tbody>{inventory.data.resourceGroups.length ? inventory.data.resourceGroups.map((g) => (
                <tr key={g.name}><td><b>{g.name}</b></td><td>{g.account}</td><td>{g.application}</td><td>{g.region}</td><td>{g.costCentre}</td>
                  <td>{money(g.monthlyBudget)}</td><td>{displayUser(g.requestedBy)}</td></tr>
              )) : <tr><td colSpan={7} className="mut">No resource groups yet</td></tr>}</tbody>
            </table></div>
          </>
        )}
    </section>
  );
}
