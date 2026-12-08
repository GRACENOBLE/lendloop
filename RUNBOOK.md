# Deployment Runbook

Operational guide for deploying and maintaining LendLoop in production, with a preview environment for every pull request. LendLoop is one Next.js app (hosted on Vercel) plus a Convex backend; both ship from the same commit.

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
- **Convex**: one project, `lendloop`, holding your dev deployment, per-PR preview deployments and production (see [Environments](#environments))
- **Clerk**: one application, with a development instance and a production instance
- **Firebase**: a project for push notifications (FCM) only, optional
- **Vercel**: hosting for the web app
- **Sentry**: error tracking (optional)

---

## Environments

| Environment | Web | Convex | Clerk |
|---|---|---|---|
| Local | `pnpm dev` | your personal cloud dev deployment (`pnpm dev:convex`) | development instance |
| Preview (PRs) | Vercel preview, one per PR branch | a preview deployment per branch in the `lendloop` project, from a preview deploy key | development instance |
| Production | Vercel, `production` branch | the production deployment of the `lendloop` project | production instance |

There is no separate staging environment: PR previews are where changes are tried before production. Each Convex deployment has its own data, functions and environment variables, so a preview never touches production data. Preview deployments start empty and are short-lived; Convex cleans them up automatically.

---

## Environment variables

### Web (Vercel → Settings → Environment Variables)

| Variable | Required | Description |
|---|---|---|
| `CONVEX_DEPLOY_KEY` | Yes | Convex deploy key for the target deployment (Convex dashboard → Project settings). Use the production key for Production and the preview key for Preview. |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Yes | Clerk publishable key: `pk_live_…` in Production, `pk_test_…` elsewhere |
| `CLERK_SECRET_KEY` | Yes | Clerk secret key: `sk_live_…` in Production, `sk_test_…` elsewhere. Server only. |
| `NEXT_PUBLIC_FIREBASE_*` | No | Firebase web app config, for push notifications only |
| `NEXT_PUBLIC_FIREBASE_VAPID_KEY` | No | Web push. Omit to disable. |
| `NEXT_PUBLIC_SENTRY_DSN` | No | Error tracking: the DSN of the `lendloop` Sentry project. Omit to disable. |
| `SENTRY_AUTH_TOKEN` | No | Uploads source maps at build time, for readable stack traces. Production only; a secret. |
| `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN` | No | PostHog product analytics and server logs: the project's public token (`phc_…`). Omit to disable. |
| `NEXT_PUBLIC_POSTHOG_HOST` | With the token | PostHog ingestion host, e.g. `https://us.i.posthog.com` |

`NEXT_PUBLIC_CONVEX_URL` is **not** set in Vercel: `convex deploy --cmd` provides it to the build.

### Convex (`npx convex env set`, or the dashboard → Settings → Environment Variables)

| Variable | Required | Description |
|---|---|---|
| `CLERK_JWT_ISSUER_DOMAIN` | Yes | Clerk Frontend API URL of the matching Clerk instance (`https://<app>.clerk.accounts.dev` for development, `https://clerk.<your-domain>` for production). Convex only accepts tokens from this issuer. |
| `N8N_LOAN_EVENTS_URL` | Production | n8n webhook for loan events: `https://n8n-production-f858a4d0.up.railway.app/webhook/lendloop/loan-events`. Unset: nothing is sent; each event logs an error and is recorded at once as a failed notification. |
| `N8N_WEBHOOK_SECRET` | Production | HMAC secret Convex signs loan events with. Same value as the n8n credential *LendLoop webhook secret*. Unset: same as above. |
| `N8N_API_SECRET` | Production | HMAC secret n8n signs `/automation/*` requests with. Same value as the n8n credential *LendLoop API secret*. Unset: those routes answer `500`. |

Set `CLERK_JWT_ISSUER_DOMAIN` on every deployment, including each preview deployment's defaults (dashboard → Project settings → Environment variables for preview deployments). Set the `N8N_*` variables on production only: there is one n8n instance and it emails real people, so previews and dev deployments leave them unset. There, every loan status change is recorded as a failed notification and the request lists show "Couldn't notify …"; that is expected. On production, the same line after every change means a variable is missing or misspelled. See [n8n](#lendloop-workflows) and [docs/automation.md](docs/automation.md).

---

## First-time production setup

### 1. Set up Clerk production

1. [Clerk Dashboard](https://dashboard.clerk.com) → the LendLoop application → create its **production instance** and add your domain. Add the DNS records Clerk lists and wait for them to verify.
2. **Configure → Integrations → Convex**: activate it for the production instance. Then **Configure → Sessions → Customize session token** → Claims: keep the managed `aud` claim and add the name, email and photo. Clerk's default session token has none of them, and without them every member is stored as "User" with no email, so no loan email can be sent. Check with **Preview user** before saving.

   ```json
   {
     "aud": "convex",
     "name": "{{user.full_name}}",
     "email": "{{user.primary_email_address}}",
     "picture": "{{user.image_url}}"
   }
   ```
3. Copy the production **Frontend API URL** (for `CLERK_JWT_ISSUER_DOMAIN`) and the `pk_live_…` / `sk_live_…` keys. To print them from the CLI: `pnpm dlx clerk@latest env pull --instance prod --print`; never write production keys to `.env.local`.
4. Enable only the sign-in methods you use. Social providers need your own OAuth credentials in production.

### 2. Set up the Convex project

1. In the [Convex dashboard](https://dashboard.convex.dev), open the `lendloop` project (created by your first `pnpm dev:convex`) and generate a **production deploy key** and a **preview deploy key** (Project settings).
2. Set the Clerk issuer on the production deployment, using the Clerk **production** instance:
   ```bash
   CONVEX_DEPLOY_KEY=<production key> npx convex env set CLERK_JWT_ISSUER_DOMAIN https://clerk.<your-domain>
   ```
3. Set `CLERK_JWT_ISSUER_DOMAIN` to the Clerk **development** instance's Frontend API URL in the project's default environment variables for preview deployments (Project settings → Environment variables), so every new preview gets it.

### 3. Create the Vercel project

1. Import the repo (the app is at the repository root).
2. Set **Build Command** to:
   ```bash
   npx convex deploy --cmd 'pnpm build'
   ```
   This builds Next.js with the deployment's URL in `NEXT_PUBLIC_CONVEX_URL`, then pushes Convex functions, indexes and schema. If any step fails, nothing is pushed to Convex.
3. **Settings → Git**: set the Production Branch to `production`.
4. Add the [environment variables](#web-vercel--settings--environment-variables), scoping `CONVEX_DEPLOY_KEY` per environment: Production → production key; Preview → preview key.
5. Add your domain.

### 4. Bootstrap the first admin

Roles live on the Convex `users` row and can only be set from the CLI or dashboard (`admin:setRole` is an internal mutation; see [docs/convex.md](docs/convex.md#bootstrapping-the-first-admin)). After the first production deploy:

1. The person who will be admin signs in to the production site once, so Convex creates their `users` row.
2. Find their Clerk user id (`user_…`): the `clerkUserId` field on their row (Convex dashboard → production → Data → `users`), or Clerk Dashboard → production instance → Users.
3. Grant the role:
   ```bash
   npx convex run --prod admin:setRole '{"clerkUserId":"user_…","role":"admin"}'
   ```
4. They reload the app; the sidebar shows **Admin → All loans** (`/admin/loans`).

An unknown `clerkUserId` throws `not_found`, usually because the person hasn't signed in yet. Demote with `"role":"user"`. Further admins are added the same way; there is no in-app way to grant the role.

---

## Pre-launch checklist

### Configuration
- [ ] Vercel's Production `CONVEX_DEPLOY_KEY` is the production deploy key, and Preview uses the preview key
- [ ] Production Vercel uses the Clerk `pk_live_…` / `sk_live_…` keys, not test keys
- [ ] `CLERK_JWT_ISSUER_DOMAIN` on the production Convex deployment is the Clerk production Frontend API URL
- [ ] `N8N_LOAN_EVENTS_URL`, `N8N_WEBHOOK_SECRET` and `N8N_API_SECRET` are set on the production Convex deployment, and the two secrets match the n8n credentials
- [ ] The three LendLoop workflows are imported, their **Config** nodes point at the production Convex site URL and app URL, and the two triggered workflows are active (see [LendLoop workflows](#lendloop-workflows))

### Data and auth
- [ ] Every query and mutation that reads or writes user data checks the caller (`convex/lib/auth.ts`)
- [ ] `files.getUrl` is acceptable for your files (any holder of a storage id can fetch its URL); add ownership checks otherwise
- [ ] Clerk production allows only the sign-in methods you use, and its domain DNS records are verified
- [ ] You know how to take a backup: `npx convex export --include-file-storage` (see [Common operations](#common-operations))
- [ ] At least one admin exists on the production deployment (see [Bootstrap the first admin](#4-bootstrap-the-first-admin))

### Observability
- [ ] `NEXT_PUBLIC_SENTRY_DSN` and `SENTRY_AUTH_TOKEN` are set in Vercel (Production), so errors are reported from day one with readable stack traces
- [ ] You can see function logs: Convex dashboard → Logs, or `npx convex logs`
- [ ] If PostHog is wanted in production: `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN` and `NEXT_PUBLIC_POSTHOG_HOST` are set in Vercel (Production), and the PostHog project's session replay and surveys are off unless the privacy policy covers them

---

## Triggering a deploy

Production deploys from a `production` branch, kept separate from `main`; every pull request gets a preview:

| Branch | Deploys to | Trigger |
|---|---|---|
| any PR branch | a Vercel preview with its own Convex preview deployment | opening or pushing to the PR |
| `production` | Production | `pnpm deploy:prod`, whenever you choose |

Set Vercel's Production Branch to `production` rather than `main`. That way merges to `main` land safely, each PR can be tried on its preview first, and a production deploy only fires when you explicitly advance `production`.

### Production (manual)

Advance `production` to match `main` with:

```bash
pnpm deploy:prod
```

This runs `scripts/deploy-prod.mjs`, a Node script, so it works the same on macOS, Linux and Windows. The script:

1. Aborts if the working tree is dirty — commit, stash, or discard changes first.
2. Fetches `origin/main` and `origin/production`.
3. Checks out (or creates) a local `production` branch reset to `origin/production`.
4. Rebases it onto `origin/main`.
5. Shows the commits about to ship and prompts `Continue? [y/N]` before pushing.
6. Force-pushes `production` with `--force-with-lease` (never a bare `--force`), so the push fails instead of clobbering someone else's work if `production` moved remotely since the last fetch.

Set `CONFIRM=yes` to skip the interactive prompt (e.g. from CI):

```bash
CONFIRM=yes pnpm deploy:prod
```

If the rebase hits conflicts, the script leaves the branch mid-rebase and prints next steps — resolve the conflicts, then run `git rebase --continue` followed by `git push --force-with-lease origin production`, or `git rebase --abort` to back out. The original branch is restored automatically on both success and abort.

`pnpm deploy:prod` only advances the branch. The hosting platform then builds the web app and deploys Convex functions and schema together; see [Deploying](#deploying).

---

## Deploying

### Web + Convex (Vercel)

A push to `production`, or to a PR branch for a preview, makes Vercel run the build command from [step 3](#3-create-the-vercel-project), which deploys Convex and builds the web app from the same commit. Nothing else is needed.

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

### Production and previews

| Where | Holds |
|---|---|
| Vercel → Environment Variables | Web variables and `CONVEX_DEPLOY_KEY`, per environment |
| Convex dashboard → Environment Variables | Variables read by Convex functions, per deployment |
| n8n → Credentials | The two LendLoop HMAC secrets (mirroring `N8N_WEBHOOK_SECRET` / `N8N_API_SECRET`) and SMTP. Encrypted with `N8N_ENCRYPTION_KEY` |

The n8n shared secrets have their own procedure: [Rotating the shared secrets](#rotating-the-shared-secrets).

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

Or revert the commit on `main` and run `pnpm deploy:prod`, which redeploys both web and Convex. Data written by the bad version stays; fix it with an internal mutation if needed. A rolled-back schema must still match the data, so a deploy that introduced new required fields can't be undone without first relaxing them.

---

## Monitoring

- **Function logs and errors:** Convex dashboard → Logs, or `npx convex logs` (add `--prod` for production)
- **Function health and usage:** Convex dashboard → Health / Usage
- **Web errors:** Sentry, project `lendloop` in the `asiimwe-noble` org, via `NEXT_PUBLIC_SENTRY_DSN` (see [docs/observability.md](docs/observability.md))
- **Web runtime logs:** Vercel → Logs
- **Product analytics and tRPC request logs:** PostHog (see [docs/observability.md](docs/observability.md#posthog))
- **Automation (n8n):** error-workflow alert emails, n8n → Executions, `failed` lines on the request lists; see [Seeing automation failures](#seeing-automation-failures)

---

## Common operations

```bash
npx convex dashboard               # open the dashboard for the current deployment
npx convex logs --prod             # stream production function logs
npx convex run users:me --prod     # call a function (runs with no user identity)
npx convex env list --prod         # list production env vars
npx convex run --prod admin:setRole '{"clerkUserId":"user_…","role":"admin"}'   # make a signed-in user an admin ("user" demotes)
npx convex export --prod --include-file-storage --path backup.zip   # export all data and files
npx convex import --prod --replace-all backup.zip                   # restore, replacing everything
```

Data can also be browsed and edited in the dashboard's **Data** tab. Edit production data there only in an emergency, and record what changed.

### Deleting an account

There is no self-serve deletion: requests come to the contact address in `lib/legal.ts`. The privacy policy promises that the account goes with its listings, saved tools and PostHog usage data. Besides removing the Clerk user and their data in Convex, delete their PostHog person: PostHog → People → find them by email → delete the person and their events. Sentry has nothing to delete: it receives no name, email or IP address.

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

### LendLoop workflows

How the integration works (signing, routes, retries, idempotency): [docs/automation.md](docs/automation.md). The workflows are versioned in `n8n/workflows/`:

| File | Workflow id | Name |
|---|---|---|
| `automation-errors.json` | `LendLoopErrors01` | LendLoop · Automation errors |
| `loan-event-notifications.json` | `LendLoopEvents01` | LendLoop · Loan event notifications |
| `overdue-reminders.json` | `LendLoopOverdue1` | LendLoop · Overdue reminders (daily 09:00 UTC; the workflow's timezone setting, not the instance's) |

The second and third name `LendLoopErrors01` as their error workflow.

#### Credentials

Secrets live in n8n credentials, not in `$env`: n8n 3.4.4 denies `$env` in nodes by default, and that default is kept. Create these in n8n → **Credentials** before importing, with exactly these names (the exports reference them by name and id):

| Name (id in the exports) | Type | Value | Used by |
|---|---|---|---|
| `LendLoop webhook secret` (`lendloopWebhkKey`) | **Crypto**, field *Hmac Secret* | Same value as Convex `N8N_WEBHOOK_SECRET` | *Sign received body* (loan events) |
| `LendLoop API secret` (`lendloopApiKey01`) | **Crypto**, field *Hmac Secret* | Same value as Convex `N8N_API_SECRET` | *Sign request*, *Sign write-back* (both workflows) |
| `LendLoop SMTP` (`lendloopSmtp0001`) | **SMTP** | The mail provider's host, port, user, password | *Send email*, *Send reminder*, *Email the alert* |

A Crypto credential left blank fails closed: its node throws "No HMAC secret set in credentials", so nothing is accepted or sent with an empty key.

Generate each HMAC secret separately, e.g. `openssl rand -hex 32`, and set the same value in Convex:

```bash
npx convex env set --prod N8N_WEBHOOK_SECRET <webhook secret>
npx convex env set --prod N8N_API_SECRET <api secret>
npx convex env set --prod N8N_LOAN_EVENTS_URL https://n8n-production-f858a4d0.up.railway.app/webhook/lendloop/loan-events
```

#### Importing workflows

1. Open a shell in the n8n container (`railway ssh --service n8n`, from the directory linked to `lendloop-n8n`) and put the three files there, e.g. `mkdir -p /home/node/.n8n/import`, then paste each with `cat > /home/node/.n8n/import/<file> <<'EOF' … EOF`.
2. Import the error workflow first (or all three in one go), so `LendLoopErrors01` exists when the others point at it. `import:workflow` keeps the ids in the files:
   ```bash
   n8n import:workflow --input=/home/node/.n8n/import/automation-errors.json
   n8n import:workflow --input=/home/node/.n8n/import/loan-event-notifications.json
   n8n import:workflow --input=/home/node/.n8n/import/overdue-reminders.json
   ```
   Importing through the editor (*Import from File*) into a new workflow gives it a new id; then set each workflow's Settings → **Error workflow** to *LendLoop · Automation errors* by hand.
3. In the editor, open each workflow and edit its **Config** node, which ships with placeholders:
   - `convexSiteUrl`: the production deployment's HTTP Actions URL, `https://<deployment>.convex.site` (not `.convex.cloud`), no trailing slash
   - `appUrl`: the production web app URL, used for links in emails
   - `fromEmail`: the sender, e.g. `LendLoop <lendloop@your-domain>`
   - `alertEmail` (error workflow only): who receives failure alerts

   Check every Crypto and Send Email node shows its credential; select it if not. The two Crypto credentials are easy to swap: only *Sign received body* (loan events) uses **LendLoop webhook secret**; every other Crypto node uses **LendLoop API secret**. With them swapped, every loan event gets `401`. Save.
4. Publish all three workflows, the error workflow first: n8n 3.4.4 refuses to set an unpublished workflow as another's error workflow.
   ```bash
   n8n publish:workflow --id=LendLoopErrors01
   n8n publish:workflow --id=LendLoopEvents01
   n8n publish:workflow --id=LendLoopOverdue1
   ```
   or with the editor's Publish button. The loan-event webhook (`/webhook/lendloop/loan-events`) answers only while its workflow is active; until then Convex's deliveries fail and retry.
5. Check: run *Overdue reminders* by hand (below). A green execution whose *Fetch overdue loans* node got `200` proves `convexSiteUrl` and the API secret.

#### Updating workflows

- Re-importing a file with the same id replaces the workflow, **including its Config node, which goes back to the placeholders**. Re-enter the Config values afterwards and activate it again (the exports are saved inactive).
- After changing a workflow in the editor, export it back to the repo (`n8n export:workflow --id=<id> --output=<file>`), put the Config placeholders back, and commit. Exports carry credential names and ids, never their values.

#### Rotating the shared secrets

`N8N_WEBHOOK_SECRET` and `N8N_API_SECRET` each live in two places, which must match:

1. Generate a new value (`openssl rand -hex 32`).
2. Set it in Convex (`npx convex env set --prod N8N_WEBHOOK_SECRET <new>`, or `N8N_API_SECRET`) and in the matching n8n credential (Credentials → *LendLoop webhook secret* / *LendLoop API secret* → *Hmac Secret*), one right after the other.
3. While the two differ, requests fail with `401`:
   - Webhook secret: n8n rejects loan events with `401` (visible only in n8n → Executions; no alert). Convex retries every event for about 42 minutes (30 s, 2 min, 8 min, 32 min), so events retried after both sides match still go through.
   - API secret: reminder fetches and write-backs fail after n8n's 3 tries, with an alert. Rotate away from 09:00 so the daily run isn't caught in between; a reminder whose run failed goes out on the next run.
4. Check: run *Overdue reminders* by hand (API secret); watch the next loan event's execution succeed (webhook secret).

Leaked secret: rotate it straight away. Anyone holding the API secret can read overdue loans (names, emails) and write activity rows; anyone holding the webhook secret can make n8n send LendLoop emails, with names and tool names of their choosing, to any address.

#### Running reminders by hand

Editor → *LendLoop · Overdue reminders* → **Execute workflow** (runs from the *Run now* trigger). It does what the 09:00 run does. Safe to repeat: Convex leaves out loans already reminded that UTC day, so only new or previously failed reminders are sent.

#### Seeing automation failures

| Where | What |
|---|---|
| Error-workflow email to `alertEmail` | Every failed execution of the two workflows: Convex unreachable or erroring (overdue fetch, write-backs), an empty Crypto credential secret, code errors outside the compose step. Includes the execution URL. Not rejected signatures |
| n8n → **Executions** | Every execution (all are saved), with each node's input and output. Filter by status *Error*. Rejected (`401`) loan events show only here, as successful executions that took the *Reject (401)* branch |
| The app's request lists | A red "Couldn't notify …" / "Reminder couldn't be sent …" line: an email that failed (no email on file, compose or SMTP error), an event Convex couldn't deliver after 5 attempts, or n8n not configured on that deployment |
| `npx convex logs --prod` | `loan event … attempt N failed … retrying`, `loan event … undeliverable`, `loan event … not sent: set N8N_LOAN_EVENTS_URL and N8N_WEBHOOK_SECRET`, `N8N_API_SECRET is not set` |
| `railway logs --service n8n` | `[lendloop-automation] …` lines written by the error workflow |

A user's email failing (compose error, bad address, SMTP down after 3 tries) doesn't fail the execution: it is recorded as `failed` activity and shows in the app, not as an alert. Failed notifications aren't resent; failed reminders are retried by the next run.

### Known limitations

- Code nodes run JavaScript only. The image has no Python, so Python Code nodes fail. Adding them needs an external task-runner service (`N8N_RUNNERS_MODE=external`).
- The task runner runs in internal mode, which n8n has deprecated. Move to an external runner before n8n removes internal mode.
- One main process with no queue mode. That's fine for low volume; scale with Redis and workers if executions back up.
