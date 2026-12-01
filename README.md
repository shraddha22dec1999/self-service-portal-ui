# Mishcon Self-Service Portal UI

Standalone React + TypeScript frontend for the backend in `../self-service-portal`.
It is a separate sibling project; the backend repository's `frontend/` directory is not used.

## Run locally

Start the backend services first:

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

Open http://127.0.0.1:5174. Vite proxies `/api` requests to the gateway on
http://127.0.0.1:8090. Override `VITE_GATEWAY_URL` in `.env.local` if the gateway uses another
host or port.

## Local identity mode

The sign-in screen offers the sample identities from the backend's OPA policy data. The selected
ID is sent as `X-User` to the gateway. This is a local development identity picker, not
authentication; the backend must be configured for OIDC before this UI is exposed to other users.

Requests, approval decisions, provisioning jobs, notifications and audit entries come from the
backend APIs. Their storage is H2 in memory, so service restarts clear that service's data. The
sample provisioning connector records a result but does not change access in external systems.

## Build

```sh
npm run build
```
