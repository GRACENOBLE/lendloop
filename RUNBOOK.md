# Deployment Runbook

Operational guide for deploying and maintaining LendLoop in staging and production. LendLoop is one Next.js app (hosted on Vercel) plus a Convex backend; both ship from the same commit.

---

## Table of Contents

- [Prerequisites](#prerequisites)
- [Environments](#environments)
- [Environment variables](#environment-variables)
- [First-time production setup](#first-time-production-setup)
- [Pre-launch checklist](#pre-launch-checklist)
- [Triggering a deploy](#triggering-a-deploy)
- [Deploying](#deploying)
- [Schema changes](#schema-changes)
- [Secrets management](#secrets-management)
- [Rollback procedures](#rollback-procedures)
- [Monitoring](#monitoring)
- [Common operations](#common-operations)
- [n8n (workflow automation)](#n8n-workflow-automation)

---

## Prerequisites

| Tool | Purpose | Min version |
|---|---|---|
| Node.js | Build the web app, run the Convex CLI | 22 |
| pnpm | Package manager | any |
| `gh` CLI | GitHub operations | 2 |
| Vercel CLI (optional) | Manual deploys, env management | any |

Accounts:
- **Convex**: a project per environment you deploy (see [Environments](#environments))
- **Clerk**: one application, with a development instance and a production instance
- **Firebase**: a project for push notifications (FCM) only, optional
- **Vercel**: hosting for the web app
- **Sentry**: error tracking (optional)

---

## Environments

| Environment | Web | Convex | Clerk |
|---|---|---|---|
| Local | `pnpm dev` | your personal dev deployment (`pnpm dev:convex`) | development instance |
| Preview (PRs) | Vercel preview | preview deployment per branch, from a preview deploy key | development instance |
| Staging | Vercel, `staging` branch | the **production** deployment of a separate `lendloop-staging` Convex project | development instance |
| Production | Vercel, `production` branch | the production deployment of the `lendloop` Convex project | production instance |

Each Convex deployment has its own data, functions and environment variables. Keep staging in its own Convex project so production data is never touched by a staging deploy.

---

## Environment variables

### Web (Vercel → Settings → Environment Variables)

| Variable | Required | Description |
|---|---|---|
| `CONVEX_DEPLOY_KEY` | Yes | Convex deploy key for the target deployment (Convex dashboard → Project settings). Use a production key for Production/Staging and a preview key for Preview. |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Yes | Clerk publishable key: `pk_live_…` in Production, `pk_test_…` elsewhere |
| `CLERK_SECRET_KEY` | Yes | Clerk secret key: `sk_live_…` in Production, `sk_test_…` elsewhere. Server only. |
| `NEXT_PUBLIC_FIREBASE_*` | No | Firebase web app config, for push notifications only |
| `NEXT_PUBLIC_FIREBASE_VAPID_KEY` | No | Web push. Omit to disable. |
| `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT` | No | Error tracking and source maps |

`NEXT_PUBLIC_CONVEX_URL` is **not** set in Vercel: `convex deploy --cmd` provides it to the build.

### Convex (`npx convex env set`, or the dashboard → Settings → Environment Variables)

| Variable | Required | Description |
|---|---|---|
| `CLERK_JWT_ISSUER_DOMAIN` | Yes | Clerk Frontend API URL of the matching Clerk instance (`https://<app>.clerk.accounts.dev` for development, `https://clerk.<your-domain>` for production). Convex only accepts tokens from this issuer. |

Set these on every deployment, including each preview deployment's defaults (dashboard → Project settings → Environment variables for preview deployments).

---

## First-time production setup

### 1. Set up Clerk production

1. [Clerk Dashboard](https://dashboard.clerk.com) → the LendLoop application → create its **production instance** and add your domain. Add the DNS records Clerk lists and wait for them to verify.
2. **Configure → Integrations → Convex**: activate it for the production instance (or create a JWT template named `convex`).
3. Copy the production **Frontend API URL** (for `CLERK_JWT_ISSUER_DOMAIN`) and the `pk_live_…` / `sk_live_…` keys. To print them from the CLI: `pnpm dlx clerk@latest env pull --instance prod --print`; never write production keys to `.env.local`.
4. Enable only the sign-in methods you use. Social providers need your own OAuth credentials in production.

### 2. Create the Convex projects

1. In the [Convex dashboard](https://dashboard.convex.dev), create `lendloop` (production) and `lendloop-staging`.
2. For each, set the Clerk issuer on the production deployment. `lendloop` uses the Clerk production instance; `lendloop-staging` uses the development instance:
   ```bash
   CONVEX_DEPLOY_KEY=<key> npx convex env set CLERK_JWT_ISSUER_DOMAIN https://clerk.<your-domain>
   ```
3. Generate a production deploy key for each project, plus a preview deploy key for `lendloop-staging` if you want PR previews.

### 3. Create the Vercel project

1. Import the repo (the app is at the repository root).
2. Set **Build Command** to:
   ```bash
   npx convex deploy --cmd 'pnpm build'
   ```
   This builds Next.js with the deployment's URL in `NEXT_PUBLIC_CONVEX_URL`, then pushes Convex functions, indexes and schema. If any step fails, nothing is pushed to Convex.
3. **Settings → Git**: set the Production Branch to `production`.
4. Add the [environment variables](#web-vercel--settings--environment-variables), scoping `CONVEX_DEPLOY_KEY` per environment: Production → `lendloop` production key; Preview for branch `staging` → `lendloop-staging` production key; other Previews → preview key.
5. Add your domain.

---

## Pre-launch checklist

### Configuration
- [ ] Production `CONVEX_DEPLOY_KEY` belongs to the `lendloop` project, not staging
- [ ] Production Vercel uses the Clerk `pk_live_…` / `sk_live_…` keys, not test keys
- [ ] `CLERK_JWT_ISSUER_DOMAIN` on the production Convex deployment is the Clerk production Frontend API URL

### Data and auth
- [ ] Every query and mutation that reads or writes user data checks the caller (`convex/lib/auth.ts`)
- [ ] `files.getUrl` is acceptable for your files (any holder of a storage id can fetch its URL); add ownership checks otherwise
- [ ] Clerk production allows only the sign-in methods you use, and its domain DNS records are verified
- [ ] You know how to take a backup: `npx convex export --include-file-storage` (see [Common operations](#common-operations))

### Observability
- [ ] `NEXT_PUBLIC_SENTRY_DSN` is set, so errors are reported from day one
- [ ] You can see function logs: Convex dashboard → Logs, or `npx convex logs`

---

## Triggering a deploy

LendLoop uses two branches as deploy triggers, kept separate from `main`:

| Branch | Advances | Trigger |
|---|---|---|
| `staging` | Automatically, on every merge to `main` | GitHub Actions (`.github/workflows/sync-staging.yml`) |
| `production` | Manually, whenever you choose | `make deploy-prod` |

Configure your hosting platforms (Vercel, Railway, Fly.io, etc.) to auto-deploy from these branches — `staging` for the staging environment, `production` for production — rather than from `main`. That way merges to `main` land safely, staging always reflects the latest `main`, and a production deploy only fires when you explicitly advance `production`.

### Staging (automatic)

`.github/workflows/sync-staging.yml` runs on every push to `main` (i.e. every merge) and calls `scripts/sync-staging.sh`, which:

1. Fetches `origin/main` and `origin/staging`.
2. Checks out (or creates) a local `staging` branch reset to `origin/staging`.
3. Rebases it onto `origin/main`.
4. Force-pushes `staging` with `--force-with-lease`.

There is no confirmation prompt — unlike production, staging is meant to always match `main`. If the rebase hits a conflict (only possible if someone committed directly to `staging`), the job aborts the rebase and fails without pushing; fix it manually with the same commands `scripts/sync-staging.sh` prints on failure, or delete stray commits from `staging` so it stops diverging from `main`.

You can also trigger the workflow manually from the **Actions** tab (`workflow_dispatch`), or run `bash scripts/sync-staging.sh` locally.

**The workflow checks out with a personal access token (PAT), not the default `GITHUB_TOKEN`.** This matters because of GitHub's built-in loop-prevention rule: pushes made with the default `GITHUB_TOKEN` do **not** trigger other `on: push` workflows. If your CD workflow deploys on `push: branches: [staging]`, a `GITHUB_TOKEN`-authenticated push here would update the `staging` ref without ever firing that deploy — it would look like the sync succeeded but nothing would actually deploy. A PAT belonging to a real account avoids that.

To set it up:
1. Generate a PAT with push access to this repo — a fine-grained token scoped to this repo with **Contents: Read and write** is enough; a classic token needs the `repo` scope.
2. Add it as a repository secret named `SYNC_STAGING_PAT` (**Settings → Secrets and variables → Actions → New repository secret**).
3. If `staging` is a protected branch, make sure the PAT's account is allowed to bypass (or is exempt from) those protection rules, otherwise the force-push will still be rejected.

The commit identity used for the sync (`git config user.name`/`user.email`) is resolved from `github.actor` — whoever triggered the workflow (typically whoever merged the PR) — not hardcoded, so it works the same in any fork.

### Production (manual)

Advance `production` to match `main` with:

```bash
make deploy-prod
```

This runs `scripts/deploy-prod.sh` (macOS/Linux) or `scripts/deploy-prod.ps1` (Windows) via the `deploy-prod` Makefile target, which handles both platforms automatically. The script:

1. Aborts if the working tree is dirty — commit, stash, or discard changes first.
2. Fetches `origin/main` and `origin/production`.
3. Checks out (or creates) a local `production` branch reset to `origin/production`.
4. Rebases it onto `origin/main`.
5. Shows the commits about to ship and prompts `Continue? [y/N]` before pushing.
6. Force-pushes `production` with `--force-with-lease` (never a bare `--force`), so the push fails instead of clobbering someone else's work if `production` moved remotely since the last fetch.

Set `CONFIRM=yes` to skip the interactive prompt (e.g. from CI):

```bash
CONFIRM=yes make deploy-prod
```

If the rebase hits conflicts, the script leaves the branch mid-rebase and prints next steps — resolve the conflicts, then run `git rebase --continue` followed by `git push --force-with-lease origin production`, or `git rebase --abort` to back out. The original branch is restored automatically on both success and abort.

`make deploy-prod` only advances the branch. The hosting platform then builds the web app and deploys Convex functions and schema together; see [Deploying](#deploying).

---

## Deploying

### Web + Convex (Vercel)

A push to `staging` or `production` makes Vercel run the build command from [step 3](#3-create-the-vercel-project), which deploys Convex and builds the web app from the same commit. Nothing else is needed.

To deploy by hand from your machine:

```bash
CONVEX_DEPLOY_KEY=<key> npx convex deploy --cmd 'pnpm build'   # Convex + a local build
vercel --prod                                                  # or let the Git push do it
```

`npx convex deploy` alone (with `CONVEX_DEPLOY_KEY` set) pushes only the backend, e.g. to fix a function without a web deploy.

### Self-hosted web app

Any Node host works. Run `npx convex deploy --cmd 'pnpm build'` with the deploy key in CI, then `pnpm start`. `NEXT_PUBLIC_CONVEX_URL` must be present at build time, because Next.js inlines it.

---

## Schema changes

There are no migration files. `convex/schema.ts` is the schema, and `convex deploy` applies it.

- **Additive changes** (new tables, new optional fields, new indexes) deploy directly. Large new indexes backfill before the deploy completes.
- **Breaking changes** (making a field required, changing a type, removing a field still in use) are rejected if existing documents don't match. Ship them in steps:
  1. Deploy the schema with the field optional (or both shapes allowed with `v.union`).
  2. Backfill existing documents with an internal mutation, run in batches: `npx convex run migrations:backfillX`.
  3. Deploy the tightened schema.
- Deploy code that tolerates both shapes before the data changes. Convex deploys and Vercel deploys from one build, but old browser tabs keep running the previous client until reload.

---

## Secrets management

### Local development

`.env.local` (copied from `.env.example`) holds Next.js variables. Never commit it. Convex variables for your dev deployment are set with `npx convex env set`.

### Staging / production

| Where | Holds |
|---|---|
| Vercel → Environment Variables | Web variables and `CONVEX_DEPLOY_KEY`, per environment |
| Convex dashboard → Environment Variables | Variables read by Convex functions, per deployment |

**Rotation procedure:**
1. Generate the new value (new deploy key, service account key, etc.).
2. Set it in Vercel or Convex.
3. Redeploy so the new value is used (Convex env changes apply to functions immediately; Vercel needs a redeploy).
4. Revoke the old value.

---

## Rollback procedures

### Web
Vercel → **Deployments** → previous successful deployment → **Promote to Production** (or **Instant Rollback**).

### Convex
Convex keeps no deploy history to switch back to. Roll back by deploying the previous commit's functions:

```bash
git checkout <previous-good-sha> -- convex
CONVEX_DEPLOY_KEY=<prod-key> npx convex deploy
git checkout HEAD -- convex   # restore your working tree
```

Or revert the commit on `main` and run `make deploy-prod`, which redeploys both web and Convex. Data written by the bad version stays; fix it with an internal mutation if needed. A rolled-back schema must still match the data, so a deploy that introduced new required fields can't be undone without first relaxing them.

---

## Monitoring

- **Function logs and errors:** Convex dashboard → Logs, or `npx convex logs` (add `--prod` for production)
- **Function health and usage:** Convex dashboard → Health / Usage
- **Web errors:** Sentry via `NEXT_PUBLIC_SENTRY_DSN` (Next.js Sentry plugin)
- **Web runtime logs:** Vercel → Logs

---

## Common operations

```bash
npx convex dashboard               # open the dashboard for the current deployment
npx convex logs --prod             # stream production function logs
npx convex run users:me --prod     # call a function (runs with no user identity)
npx convex env list --prod         # list production env vars
npx convex export --prod --include-file-storage --path backup.zip   # export all data and files
npx convex import --prod --replace-all backup.zip                   # restore, replacing everything
```

Data can also be browsed and edited in the dashboard's **Data** tab. Edit production data there only in an emergency, and record what changed.

---

## n8n (workflow automation)

n8n runs self-hosted on Railway, separate from the web app and Convex. See [ADR 0012](docs/adr/0012-n8n-on-railway.md).

| | |
|---|---|
| Railway project | `lendloop-n8n` (workspace *Development*) |
| Editor and webhooks | https://n8n-production-f858a4d0.up.railway.app |
| Image | `n8nio/n8n:3.4.4`, pinned |
| Database | Railway Postgres service `Postgres`, private network |
| Volume | `n8n-volume` at `/home/node/.n8n` |
| Health | `/healthz` (process up), `/healthz/readiness` (database connected and migrated) |

### Service variables (`n8n`)

| Variable | Value |
|---|---|
| `DB_TYPE` | `postgresdb` |
| `DB_POSTGRESDB_HOST` / `_PORT` / `_DATABASE` / `_USER` / `_PASSWORD` | References to `${{Postgres.PGHOST}}`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD` |
| `N8N_ENCRYPTION_KEY` | Random 32-byte hex. Encrypts stored credentials. **Never change it** on an existing database, and keep a copy outside Railway (a password manager): without it, every saved credential is lost. |
| `N8N_HOST` | `${{RAILWAY_PUBLIC_DOMAIN}}` |
| `N8N_PROTOCOL` / `N8N_PORT` | `https` / `5678` (the Railway domain routes to 5678) |
| `N8N_WEBHOOK_URL`, `N8N_EDITOR_BASE_URL` | `https://${{RAILWAY_PUBLIC_DOMAIN}}/` |
| `N8N_PROXY_HOPS` | `1` (behind Railway's proxy) |
| `GENERIC_TIMEZONE`, `TZ` | `Africa/Addis_Ababa` |
| `RAILWAY_RUN_UID` | `0`: runs n8n as **root** instead of the image's `node` user, because Railway mounts volumes owned by root and `node` can't write to them. A compromised n8n process therefore has root in its container. |

### Operations

Run these from a directory linked to the project (`railway link --project lendloop-n8n`). Don't link the LendLoop repo itself: a stray `railway up` there would deploy the app into this project.

```bash
railway logs --service n8n                      # runtime logs
railway service redeploy --service n8n --yes    # redeploy the current deployment as-is
railway variable list --service n8n             # inspect configuration
railway connect Postgres                        # psql into n8n's database
```

**Changing configuration:** changes made in the Railway dashboard (image, variables, volumes) are staged, not live. Review the staged changes and click **Deploy** to apply them. `railway variable set` deploys straight away unless you pass `--skip-deploys`. `railway service redeploy` does not apply staged changes.

**Upgrading:** read n8n's release notes and breaking changes for the target version, then back up the database. Change the service image tag (Railway → `n8n` → Settings → Source), then deploy the staged change. Confirm that `railway logs --service n8n` shows `Version: <new version>`. Don't downgrade after an upgrade has run its migrations.

**Backups:** Railway Postgres → Backups (enable scheduled backups), plus a copy of `N8N_ENCRYPTION_KEY`. Workflows can also be exported from the editor or with `n8n export:workflow --all` over `railway ssh`.

### Known limitations

- Code nodes run JavaScript only. The image has no Python, so Python Code nodes fail. Adding them needs an external task-runner service (`N8N_RUNNERS_MODE=external`).
- The task runner runs in internal mode, which n8n has deprecated. Move to an external runner before n8n removes internal mode.
- One main process with no queue mode. That's fine for low volume; scale with Redis and workers if executions back up.
