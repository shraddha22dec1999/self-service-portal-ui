# Mishcon Self-Service Portal UI

Standalone React + TypeScript frontend for the self service portal. It talks only to the BFF
(`../self-service-portal`); the BFF routes each call to the right microservice.

## Structure

The look follows the approved HTML design (`src/App.css`). The code is split into one module per
backend microservice, plus a shell and shared core:

```
src/
  App.tsx                 shell: sign-in, sidebar (menus from OPA), routing, toasts
  shell/                  pages owned by the shell: Login, Profile, OPA configuration
  core/                   shared: BFF HTTP client, people and display names, formatting,
                          UI primitives, portal context (who is signed in, navigation)
  bff/                    endpoints the BFF serves itself: /me (OPA profile) and the screen
                          aggregates under /api/v1/bff
  modules/
    home/                 role-aware workspace dashboard: approvals, requests, access expiry
    knowledge/            searchable service resources, Academy and knowledge-base links
    catalogue/            catalog-service       catalogue and card pages, Service details
                                                (team, billing, integration mappings), Catalogue creation
    request/              request-service       request form (incl. OPA changes), My requests,
                                                Approvals, Delegating approver, Analytics
    provisioning/         provisioning-service  api and types (job retry)
    directory/            provisioning-service  super-admin directory inventory, lookups and KT records
    notification/         notification-service  Notifications page
    audit/                audit-service         Audit trail page (filter, CSV, verify chain)
```

Modules do not import each other's components, with one exception: the catalogue page opens the
request module's `RequestModal`. Types may be shared across modules.

The backend keeps ids (`shraddha`, `app_engg_catalogue`); the UI shows names from
`core/identity.ts` and catalogue names from the backend.

OPA controls management menus, catalogue visibility, and billing access. Home and Knowledge &
learning are universal portal pages; service resources shown there are still limited to catalogues
the current user can view.

The Home dashboard surfaces the signed-in user's approvals, request states, notifications, and
provisioning-reported expiry dates. Knowledge & learning searches visible service resources and
owner-maintained Academy/knowledge links. Integration mappings are link-outs and correlation
references only; Freshservice ticket creation/status sync, CMDB synchronization, and Academy
completion checks require the organization's endpoints and credentials and are not enabled here.

Directory group lookup and manual KT-completion records are super-admin-only and operate on the
local simulator. Group changes raised through the Identity & Access catalogue retain the normal
approval workflow.

## Run locally

For the full step-by-step (backend and UI together), see "Run the whole application" in
`../self-service-portal/README.md`.

Start the backend first (the BFF and all microservices, from their sibling repositories):

```sh
cd ../self-service-portal
docker compose up --build -d
```

Then start this UI:

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Open http://127.0.0.1:5174. Vite proxies `/api` requests to the BFF on
http://127.0.0.1:8090. Override `VITE_GATEWAY_URL` in `.env.local` if the BFF uses another
host or port.

## Local identity mode

The sign-in screen offers the sample identities from the backend's OPA policy data. The selected
ID is sent as `X-User` to the BFF. This is a local development identity picker, not
authentication; the backend must be configured for OIDC before this UI is exposed to other users.

Requests, approval decisions, provisioning jobs, notifications and audit entries come from the
backend APIs and are stored in PostgreSQL. The sample provisioning connector records a result but
does not change access in external systems.

The optional Render free demo adds HTTP Basic protection around the UI and APIs, but still uses
this sample identity picker. It is not SSO. Kafka-driven audit, notification and provisioning
workflows are disabled in that deployment.

## Build

```sh
npm run build
```
