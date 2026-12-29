import { useState } from "react";
import { bffApi } from "../../bff/api";
import { usePortal } from "../../core/portal";
import { Empty, ErrorNote, Icon, Loading, useLoad } from "../../core/ui";
import { PortalKtCard } from "./PortalKt";

type ResourceKind = "Learning Academy" | "Knowledge base" | "Service resource";
interface Resource {
  id: string;
  catalogueId: string;
  title: string;
  service: string;
  department: string;
  category: string;
  description: string;
  url: string;
  kind: ResourceKind;
}

/** Searchable links collected from the services visible to the signed-in user. */
export function KnowledgePage() {
  const { user, data, go } = usePortal();
  const [query, setQuery] = useState("");
  const resources = useLoad(async () => {
    const groups = await Promise.all(data.catalogues.map(async (catalogue) => {
      const details = await bffApi.serviceDetails(user, catalogue.id);
      const links: Resource[] = [];
      const add = (title: string, url: string | null, kind: ResourceKind, category: string, description = "") => {
        if (url && !isDemoUrl(url)) links.push({
          id: `${catalogue.id}:${kind}:${title}`,
          catalogueId: catalogue.id,
          title,
          service: catalogue.name,
          department: catalogue.department,
          category,
          description,
          url,
          kind,
        });
      };
      add("Mishcon Learning Academy", details.integrationLinks.academyUrl, "Learning Academy", "Learning",
        details.integrationLinks.academyCourseId ? `Course ${details.integrationLinks.academyCourseId}` : "Service-linked learning");
      add("Knowledge base", details.integrationLinks.knowledgeBaseUrl, "Knowledge base", "Knowledge");
      details.toolsAndResources.forEach((entry) => add(entry.name, entry.url, "Service resource", entry.category, entry.description));
      return links;
    }));
    return groups.flat();
  }, [user, data.catalogues]);

  const term = query.trim().toLowerCase();
  const filtered = (resources.data ?? []).filter((resource) =>
    `${resource.title} ${resource.service} ${resource.department} ${resource.category} ${resource.description} ${resource.kind}`
      .toLowerCase().includes(term));

  return (
    <>
      <div className="ph">
        <div><h1>Knowledge & learning</h1><p className="lead">Find service documentation, knowledge articles, and linked Mishcon Learning Academy courses.</p></div>
      </div>
      <PortalKtCard />
      <p className="hint" style={{ margin: "-4px 0 16px" }}>
        These are curated links. Academy completion is not synchronized to the portal; where access requires a completed KT, the existing approval workflow remains fail-closed.
      </p>
      <div className="search" style={{ maxWidth: 760, margin: "0 0 20px" }}>
        <Icon name="search" size={18} />
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
          placeholder="Search resources, services, or topics" aria-label="Search knowledge and learning resources" />
      </div>
      {resources.error ? <ErrorNote message={resources.error} onRetry={resources.reload} />
        : !resources.data ? <Loading message="Loading knowledge resources…" />
        : filtered.length ? (
          <div className="grid">
            {filtered.map((resource) => (
              <article className="card" key={resource.id}>
                <div className="r1"><span className="badge gray">{resource.kind}</span><span className="dept">{resource.department}</span></div>
                <h3>{resource.title}</h3>
                <div className="sub">{resource.service} · {resource.category}</div>
                {resource.description && <p style={{ color: "var(--ink2)" }}>{resource.description}</p>}
                <div className="cf">
                  <button className="lnk" onClick={() => go({ page: "details", catalogueId: resource.catalogueId })}>Service details</button>
                  <a className="lnk" href={resource.url} target="_blank" rel="noopener noreferrer">Open resource &nearr;</a>
                </div>
              </article>
            ))}
          </div>
        ) : <Empty title={term ? "No matching resources" : "No learning links configured"}>
          {term ? "Try another search term or ask the catalogue owner to add a resource." : "Service owners can add Knowledge Base and Learning Academy links from Service details → Integrations."}
        </Empty>}
    </>
  );
}

function isDemoUrl(value: string) {
  try {
    const url = new URL(value);
    return !["http:", "https:"].includes(url.protocol) || url.hostname.endsWith(".example.com");
  } catch {
    return true;
  }
}
