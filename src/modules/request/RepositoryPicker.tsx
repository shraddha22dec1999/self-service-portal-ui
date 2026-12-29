import { useState } from "react";
import { usePortal } from "../../core/portal";
import { ErrorNote, Loading, useLoad } from "../../core/ui";
import { requestApi } from "./api";

/** Tick one or more repositories, up to the server's limit. */
export function RepositoryPicker({ labelledBy, value, onChange }: {
  labelledBy: string;
  /** Repository names, comma separated. */
  value: string;
  onChange: (value: string) => void;
}) {
  const { user } = usePortal();
  const options = useLoad(() => requestApi.repositories(user), [user]);
  const [filter, setFilter] = useState("");
  if (options.error) return <ErrorNote message={options.error} onRetry={options.reload} />;
  if (!options.data) return <Loading message="Loading repositories…" />;
  const { repositories, max } = options.data;
  const selected = value.split(",").map((name) => name.trim()).filter(Boolean);
  const full = selected.length >= max;
  const shown = repositories.filter((name) => name.toLowerCase().includes(filter.trim().toLowerCase()));
  const toggle = (name: string) => onChange(repositories
    .filter((item) => (item === name ? !selected.includes(name) : selected.includes(item))).join(", "));

  return (
    <>
      <input className="fld" type="search" aria-label="Filter repositories" placeholder="Filter repositories"
        value={filter} onChange={(e) => setFilter(e.target.value)} />
      <div role="group" aria-labelledby={labelledBy}
        style={{ border: "1px solid var(--line)", borderRadius: 6, marginTop: 8, padding: "4px 12px", maxHeight: 230, overflowY: "auto" }}>
        {shown.map((name) => {
          const checked = selected.includes(name);
          return (
            <label key={name} style={{ display: "flex", gap: 10, alignItems: "center", padding: "6px 0", opacity: full && !checked ? 0.5 : 1 }}>
              <input type="checkbox" checked={checked} disabled={full && !checked} onChange={() => toggle(name)} />
              {name}
            </label>
          );
        })}
        {!shown.length && <p className="hint" style={{ margin: "6px 0" }}>No repository matches.</p>}
      </div>
      <div className="hint" role="status">{selected.length} selected. You can choose up to {max}.</div>
    </>
  );
}
