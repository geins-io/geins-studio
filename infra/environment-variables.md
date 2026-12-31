# Environment Variables Reference

This document is the **single source of truth** for all environment variables and secrets used in the Geins Studio application.

## Quick Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        WHERE TO SET VARIABLES                               │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│   LOCAL DEVELOPMENT        → .env file (copy from .env.example)             │
│                                                                             │
│   GITHUB SECRETS           → Repository Settings → Secrets → Actions       │
│   (sensitive values)         Used during CI/CD, passed to Bicep             │
│                                                                             │
│   GITHUB VARIABLES         → Repository Settings → Variables → Actions     │
│   (non-sensitive config)     Used during CI/CD, passed to Bicep             │
│                                                                             │
│   AZURE APP SERVICE        → DO NOT SET MANUALLY!                           │
│                              Bicep templates set these automatically        │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## GitHub Secrets (Required)

> **Location:** Repository → Settings → Secrets and variables → Actions → Secrets

These are **sensitive values** that must be kept secret. They are encrypted by GitHub.

| Secret                  | Required | Description                           | How to Get             |
| ----------------------- | :------: | ------------------------------------- | ---------------------- |
| `AZURE_CLIENT_ID`       |    ✅    | Service Principal App (Client) ID     | Run `pnpm infra:setup` |
| `AZURE_TENANT_ID`       |    ✅    | Azure AD Tenant ID                    | Run `pnpm infra:setup` |
| `AZURE_SUBSCRIPTION_ID` |    ✅    | Target Azure Subscription ID          | Run `pnpm infra:setup` |
| `NUXT_APP_SECRET`       |    ✅    | Seals the session cookie (≥ 32 chars) | Generate with openssl  |
| `GEINS_API_URL`         |    ✅    | Geins Management API URL              | Geins admin portal     |

### Notes on Secrets

- **AZURE\_\*** secrets are created by running `pnpm infra:setup` - the script outputs the values
- **NUXT_APP_SECRET** can be generated with `openssl rand -base64 32`. The session cookie is sealed with a key derived from it (`deriveSecret`), so changing it signs everyone out. Builds don't generate one, and the Bicep deployment refuses a value under 32 characters.
- **Vercel** (prod, flight, QA and Preview, in every Vercel project) needs `NUXT_APP_SECRET` too, set before this ships: without it every session read answers `500`, so nobody can sign in.

---

## GitHub Variables (Optional)

> **Location:** Repository → Settings → Secrets and variables → Actions → Variables

These are **non-sensitive configuration values** visible in the repository settings.

| Variable      | Default   | Description          | Options                                    |
| ------------- | --------- | -------------------- | ------------------------------------------ |
| `BASE_URL`    | _(empty)_ | Application base URL | Any valid URL                              |
| `GEINS_DEBUG` | `false`   | Enable debug mode    | `true`, `false`                            |
| `LOG_LEVEL`   | `info`    | Server log verbosity | `debug`, `info`, `warn`, `error`, `silent` |

### Notes on Variables

- All variables have sensible defaults - only set if you need to override
- The deploy workflow passes these to Bicep, which sets them in Azure

---

## Azure App Service Settings

> ⚠️ **DO NOT SET THESE MANUALLY** - They are configured automatically by the Bicep deployment.

The `deploy.yml` workflow passes GitHub variables to Bicep, which sets these in Azure App Service:

| Azure App Setting             | Source                       | Maps to nuxt.config.ts              |
| ----------------------------- | ---------------------------- | ----------------------------------- |
| `NODE_ENV`                    | Set by Bicep per environment | `process.env.NODE_ENV`              |
| `GEINS_API_URL`               | `secrets.GEINS_API_URL`      | `runtimeConfig.public.apiUrl`       |
| `NUXT_APP_SECRET`             | `secrets.NUXT_APP_SECRET`    | `runtimeConfig.appSecret`           |
| `BASE_URL`                    | `vars.BASE_URL`              | `runtimeConfig.public.baseUrl`      |
| `GEINS_DEBUG`                 | `vars.GEINS_DEBUG`           | `runtimeConfig.public.debug`        |
| `SALES_PORTAL_WEBHOOK_SECRET` | `secrets.*`                  | `runtimeConfig.private.*` (STU-216) |
| `NITRO_HOST`                  | Hardcoded `0.0.0.0`          | Required for Azure containers       |
| `NITRO_PORT`                  | Hardcoded `3000`             | Container port                      |
| `WEBSITES_PORT`               | Hardcoded `3000`             | Azure port mapping                  |

---

## Build-Time vs Runtime Variables

| Variable          | Build-Time | Runtime | Where to Set             |
| ----------------- | :--------: | :-----: | ------------------------ |
| `GEINS_API_URL`   |     ❌     |   ✅    | GitHub Secrets → Azure   |
| `NUXT_APP_SECRET` |     ❌     |   ✅    | GitHub Secrets → Azure   |
| `BASE_URL`        |     ❌     |   ✅    | GitHub Variables → Azure |
| `GEINS_DEBUG`     |     ❌     |   ✅    | GitHub Variables → Azure |

**Build-time** = Used during `docker build` in GitHub Actions
**Runtime** = Used when the app runs in Azure

---

## Litium Cloud

Studio also runs as a `nuxtjs-web` app in Litium Cloud, next to the Azure and Vercel deploys. Litium Cloud builds the uploaded source itself (`build` script, Node version from `engines`, pnpm from `packageManager`), so nothing is set at build time: every value comes from the app configuration at runtime, under the name Nuxt reads to override `runtimeConfig`.

| App configuration key                      | Maps to                                                               | Required |
| ------------------------------------------ | --------------------------------------------------------------------- | :------: |
| `NUXT_PUBLIC_API_URL`                      | `runtimeConfig.public.apiUrl`                                         |    ✅    |
| `NUXT_APP_SECRET`                          | `runtimeConfig.appSecret` (≥ 32 chars)                                |    ✅    |
| `NUXT_PRIVATE_SALES_PORTAL_WEBHOOK_SECRET` | `runtimeConfig.private.*` (skips the sales-portal refresh when unset) |          |
| `NUXT_PUBLIC_APP_ID`                       | `runtimeConfig.public.appId`                                          |          |
| `NUXT_PUBLIC_DEBUG`                        | `runtimeConfig.public.debug` (client logs)                            |          |
| `GEINS_DEBUG`                              | Server debug logs (`shared/utils/log.ts`)                             |          |

- `GIT_SHA` is build-time only and isn't set there, so the `app-version` meta tag ends in `+dev`.
- The health probes call `api/health` (`"litium-cloud"` in `package.json`).
- Telemetry: the platform sets `OTEL_EXPORTER_OTLP_ENDPOINT` (and `OTEL_RESOURCE_ATTRIBUTES`), and `server/plugins/00.otel.ts` then loads the SDK (`server/otel/`) and exports over OTLP to Litium Insights:
  - traces: a span per server request, with the outgoing `fetch` calls (the Geins API) as child spans. Static files (`/_nuxt/`, `/_blockly/`) and `/api/health` get none. A proxied call is named by its path with ids as `{id}` (`GET /api/wholesale/sales-reps/{id}/accounts`);
  - metrics: `http.server.request.duration`, `http.client.request.duration` and the Node runtime metrics (event loop, heap, GC);
  - logs: every server `console.*` call, carrying the trace id of the request it was logged in. Warnings and errors are also printed, so they reach the console when the collector is down.

  Query values in URLs are masked (`search=***`) in spans and logs, except for keys Studio sends that hold no personal data (`fields`, `language`, `from`, `to`, …; `server/utils/telemetry-url.ts`). A failed Geins API call is logged with the problem's `type`, `title`, `status` and `traceId`, not its `detail`.

  Only OTLP over HTTP/protobuf (the Litium Cloud default) is built in. These variables apply: `OTEL_SERVICE_NAME` and `OTEL_RESOURCE_ATTRIBUTES` (`service.name` names the service), `OTEL_{LOGS,TRACES,METRICS}_EXPORTER=none` to turn a signal off (`none` for logs keeps the console), `OTEL_TRACES_SAMPLER` and `OTEL_TRACES_SAMPLER_ARG`, `OTEL_METRIC_EXPORT_INTERVAL` and `OTEL_METRIC_EXPORT_TIMEOUT`, `OTEL_LOG_LEVEL`, and the exporters' `OTEL_EXPORTER_OTLP_*` (endpoint, headers, timeout, compression). Without an endpoint (Azure, Vercel, local) the SDK is never loaded.

Deploy (Litium Cloud CLI, from the repo root):

```bash
litium-cloud artifact create --artifact-type nuxtjs --file-path . --subscription <subscription-id>
litium-cloud app deploy --app <app-id> --artifact <artifact-id>
```

---

## Environment-Specific Configuration

You can set different values per GitHub Environment (dev, staging, prod):

> **Location:** Repository → Settings → Environments → [environment name] → Environment secrets/variables

### Required Production Secrets

| Environment | `NUXT_APP_SECRET` | `GEINS_API_URL` | Notes          |
| ----------- | :---------------: | :-------------: | -------------- |
| prod        |        ✅         |       ✅        | Production API |

---

## Complete Setup Checklist

### 1. Azure Setup (One-time)

```bash
# Creates resource groups, service principal, and federated credentials
pnpm infra:setup
```

Copy the output values for the next step.

### 2. GitHub Secrets (Required)

- [ ] `AZURE_CLIENT_ID` - From setup script output
- [ ] `AZURE_TENANT_ID` - From setup script output
- [ ] `AZURE_SUBSCRIPTION_ID` - From setup script output
- [ ] `NUXT_APP_SECRET` - `openssl rand -base64 32`; seals the session cookie
- [ ] `GEINS_API_URL` - Geins Management API URL

### 3. GitHub Variables (Optional)

- [ ] `BASE_URL` - If different from Azure default hostname
- [ ] `GEINS_DEBUG` - Set to `true` for debugging
- [ ] `LOG_LEVEL` - Adjust as needed

### 4. GitHub Environments

- [ ] Create `prod` environment (with required reviewers)
- [ ] Create `prod-swap` environment (with required reviewers)

---

## Verification

After deploying, verify your configuration is correct:

```bash
# Check Azure app settings
az webapp config appsettings list \
  --resource-group rg-studio-prod \
  --name studio-prod-app \
  --output table
```

---

## Troubleshooting

### Variables not working in Azure?

1. **Restart the app** - Azure may cache old environment values
2. **Check the Bicep output** - Ensure deploy workflow completed successfully
3. **View app settings** - Use `az webapp config appsettings list` to see actual values

### Values showing defaults instead of Azure values?

1. Check GitHub Variables/Secrets are set correctly
2. Re-run the deploy workflow
3. Verify the Bicep deployment succeeded
