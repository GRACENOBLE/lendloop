# LendLoop

**Borrow what you need. Lend what you don't.**

LendLoop is a neighborhood tool-lending board. Neighbors list the tools they own, others ask to borrow them for a date range, owners approve or decline, and the loan is marked returned when the tool comes back. Email notifications and overdue reminders run as n8n workflows outside the app.

It's a Next.js 16 web app with a [Convex](https://convex.dev) backend, TypeScript end to end. Sign-in uses [Clerk](https://clerk.com).

## Contents

- [Architecture](#architecture)
- [Run it locally](#run-it-locally)
  - [Option A: everything in Docker](#option-a-everything-in-docker)
  - [Option B: Convex in the cloud, Next.js on your machine](#option-b-convex-in-the-cloud-nextjs-on-your-machine)
  - [Clerk setup (both options)](#clerk-setup-both-options)
- [Environment variables](#environment-variables)
- [Security and data minimization](#security-and-data-minimization)
- [Development commands](#development-commands)
- [Testing](#testing)
- [Project structure](#project-structure)
- [Working with AI agents](#working-with-ai-agents)
- [Contributing](#contributing) · [License](#license)

## Architecture

```mermaid
flowchart LR
  browser["Browser<br/>Next.js app"]
  clerk["Clerk<br/>accounts, sessions"]
  subgraph convex["Convex"]
    fns["Queries and mutations<br/>(auth checked in each)"]
    db[("Database<br/>file storage")]
    sched["Scheduler<br/>(loan-event outbox)"]
    http["HTTP actions<br/>/automation/*"]
  end
  subgraph n8n["n8n"]
    events["Loan event<br/>notifications"]
    reminders["Overdue reminders<br/>daily 09:00 UTC"]
    errors["Automation errors"]
  end
  smtp["SMTP<br/>(Gmail; Mailpit locally)"]

  browser -- "sign in" --> clerk
  browser -- "Clerk token (aud: convex)<br/>reactive queries, mutations" --> fns
  fns --> db
  fns -- "same transaction" --> sched
  sched -- "signed POST<br/>N8N_WEBHOOK_SECRET" --> events
  reminders -- "signed GET overdue loans<br/>N8N_API_SECRET" --> http
  events -- "signed write-back" --> http
  reminders -- "signed write-back" --> http
  http --> db
  events --> smtp
  reminders --> smtp
  errors --> smtp
```

### What runs where

| Part | Production | Local, Docker ([option A](#option-a-everything-in-docker)) |
|---|---|---|
| Web app | Vercel, deploys from the `production` branch | `web` container, `next dev`, http://localhost:3000 |
| Backend: database, functions, file storage, scheduler | Convex cloud | `convex` container (self-hosted Convex), http://127.0.0.1:3210 |
| Sign-in | Clerk production instance | Your Clerk development instance (Clerk has no local version) |
| Automation | n8n 3.4.4 on Railway, with Postgres | `n8n` container, n8n 3.4.4 with SQLite, http://localhost:5678 |
| Email | Gmail over SMTP | `mailpit` container catches everything, http://localhost:8025 |
| Error reports, product analytics | Sentry, PostHog | Off unless you add their keys |
| Domain, network security, visit counts | Cloudflare (cookieless Web Analytics) | n/a |

### How the parts talk

- **Reading and writing data.** The browser holds a Clerk session. `ConvexProviderWithClerk` passes Clerk's token to Convex, which verifies it against `CLERK_JWT_ISSUER_DOMAIN` with audience `convex` ([`convex/auth.config.ts`](convex/auth.config.ts)). Pages read with reactive `useQuery` and write with `useMutation`, and every Convex function decides for itself what the caller may do. The Next.js server never queries Convex. A small tRPC layer ([`server/`](server/)) exists for server-only work.
- **Loan emails (an outbox).** A loan mutation (request, approve, decline, mark returned) builds the email's data and schedules `automation.deliverLoanEvent` *in the same transaction*. If the mutation fails, nothing is sent. The action POSTs the event to n8n, signed with HMAC-SHA256. It retries 5 times over about 42 minutes, then records a failed notification that both people see in the app. n8n answers `202`, drops duplicate events, emails the recipient, and writes the result back to Convex.
- **Overdue reminders.** Every day at 09:00 UTC, n8n fetches overdue loans from a signed Convex HTTP route, emails each borrower, and writes back each result. Write-backs are idempotent, keyed by loan and day, and a re-run skips loans already reminded that day. Delivery is at least once: if an email goes out but its write-back fails, a re-run can send it again.
- **Photos.** The browser uploads straight to Convex storage with a one-time upload URL. A cron job deletes uploads no listing uses after 24 hours.
- **Failures.** Failed emails show in the request lists ("Couldn't notify the owner …"). A failed n8n execution emails an alert, and Sentry receives app errors.

Details: [`docs/automation.md`](docs/automation.md) (the n8n contract), [`docs/convex.md`](docs/convex.md) (backend), [`docs/data-fetching.md`](docs/data-fetching.md), [`docs/auth.md`](docs/auth.md), [`docs/storage.md`](docs/storage.md), [`docs/observability.md`](docs/observability.md). The decisions behind them are in [`docs/adr/`](docs/adr/), notably [0009 Convex](docs/adr/0009-convex-backend.md), [0011 Clerk](docs/adr/0011-clerk-auth.md), [0012 n8n on Railway](docs/adr/0012-n8n-on-railway.md), [0013 roles in Convex](docs/adr/0013-roles-in-convex.md) and [0015 signed n8n integration](docs/adr/0015-signed-n8n-integration.md).

## Run it locally

Both options need **Node.js 22+**, **pnpm** (`npm i -g pnpm`) and a **Clerk development instance** (free; see [Clerk setup](#clerk-setup-both-options)).

| | Option A: Docker | Option B: cloud Convex |
|---|---|---|
| Also needs | Docker with Compose | A Convex account (or its anonymous local mode) |
| Runs locally | Everything except Clerk | Next.js only |
| Loan emails and reminders | Yes, caught by Mailpit | No: requests show "Couldn't notify …", by design |
| Best for | Trying the whole product, reviewing, working on automation | Day-to-day work on the app |

### Option A: everything in Docker

```bash
git clone https://github.com/GRACENOBLE/lendloop.git
cd lendloop
pnpm bootstrap:docker
```

The script asks for your Clerk development keys, unless `.env.docker` or `.env.local` already has them. Then it:

1. Installs dependencies on your machine, which the Convex CLI needs.
2. Starts [`docker-compose.yml`](docker-compose.yml): self-hosted Convex and its dashboard, n8n and Mailpit.
3. Writes `.env.docker` (the web container's settings) and `docker/secrets/convex-admin.env` (a Convex admin key for the CLI). Both are gitignored and readable only by your user.
4. Sets the Convex environment variables, deploys the functions, and adds sample data: three neighbors, twelve tools with photos, and two loans.
5. Generates the two HMAC secrets, sets them in Convex, imports them as n8n credentials with an SMTP credential for Mailpit, imports the three workflows with local URLs filled in, and publishes them.
6. Starts the web app and waits for it.

The first run takes a few minutes, mostly installing dependencies inside the web container. If a port the stack needs is taken (most often 3000 by a `pnpm dev` server), the script stops before changing anything and names the port. You can run the script again at any time. Each run redeploys the functions, rotates the n8n secrets on both sides, and re-imports the workflows.

| Open | For |
|---|---|
| http://localhost:3000 | LendLoop |
| http://localhost:8025 | Mailpit: every email n8n sends lands here; nothing leaves your machine |
| http://localhost:5678 | n8n: create the owner account on your first visit, then watch Executions |
| http://localhost:6791 | Convex dashboard: data, functions, logs. Log in with `CONVEX_SELF_HOSTED_ADMIN_KEY` from `docker/secrets/convex-admin.env` |

**Try the email flow.** Sign up twice with different email addresses, for example in a private window. List a tool from one account and request it from the other. The owner's email appears in Mailpit within seconds. The request card then shows "Owner notified …", and approving or returning the loan emails the borrower.

**Everyday commands**

```bash
docker compose up -d                    # start again after a reboot or `stop`
docker compose stop                     # stop, keeping all data
docker compose logs -f web              # or convex, n8n, mailpit
docker compose down --volumes           # delete everything, data included; then bootstrap again

# The Convex CLI against the local backend: always pass the admin env file
pnpm exec convex deploy --env-file docker/secrets/convex-admin.env --codegen disable --typecheck disable --yes   # after changing convex/
pnpm exec convex run admin:setRole '{"clerkUserId":"user_…","role":"admin"}' --env-file docker/secrets/convex-admin.env
pnpm exec convex logs --env-file docker/secrets/convex-admin.env
```

Changes under `app/`, `components/`, `features/` and `lib/` reload in the browser as usual. Changes to `convex/` need the `deploy` command above. Don't use `convex dev` against this stack: it rewrites `.env.local` to point at the local backend, which breaks option B's setup.

Differences from production: n8n uses SQLite, not Postgres; email goes to Mailpit, not Gmail; nothing reports to Sentry or PostHog.

### Option B: Convex in the cloud, Next.js on your machine

```bash
git clone https://github.com/GRACENOBLE/lendloop.git
cd lendloop
pnpm bootstrap                       # checks Node, installs dependencies, copies .env.example → .env.local

# Clerk keys → .env.local
pnpm dlx clerk@latest auth login
pnpm dlx clerk@latest link
pnpm dlx clerk@latest env pull

# First Convex run: log in and pick or create a project. Writes CONVEX_DEPLOYMENT and
# NEXT_PUBLIC_CONVEX_URL to .env.local. The push fails until the next command is done.
npx convex dev --once
npx convex env set CLERK_JWT_ISSUER_DOMAIN https://<your-app>.clerk.accounts.dev

pnpm dev:all                         # Convex + Next.js → http://localhost:3000
npx convex run seed:seed             # optional sample data
```

To try Convex without an account, run `CONVEX_AGENT_MODE=anonymous pnpm dev:convex`, which starts a local deployment.

A cloud dev deployment can't reach an n8n on your machine. So its `N8N_*` variables stay unset, and every request shows "Couldn't notify …". That's expected; use option A to work on automation.

### Clerk setup (both options)

In the [Clerk dashboard](https://dashboard.clerk.com), on your **development** instance:

1. **Configure → Integrations → Convex**: activate it. Clerk then issues session tokens with `aud: convex`, which Convex accepts.
2. **Configure → Sessions → Customize session token**: keep the managed `aud` claim and add the claims Convex reads the user from:
   ```json
   {
     "aud": "convex",
     "name": "{{user.full_name}}",
     "email": "{{user.primary_email_address}}",
     "picture": "{{user.image_url}}"
   }
   ```
   Clerk's default session token has no name or email. Without these claims, every member is stored as "User" with no email, and no loan email can be sent.

**Make yourself an admin.** Admins see all loans, can remove any listing and can mark Trusted lenders. Sign in once, then copy your Clerk user id (`user_…`) from Clerk → Users:

```bash
npx convex run admin:setRole '{"clerkUserId":"user_…","role":"admin"}'      # option B
# option A: add --env-file docker/secrets/convex-admin.env (see above)
```

Roles live in Convex, not in Clerk, and only the CLI or dashboard can set them ([ADR 0013](docs/adr/0013-roles-in-convex.md)).

## Environment variables

Never commit a real value. `.gitignore` excludes every `.env*` file except `.env.example`.

### Next.js app (`.env.local`, or `.env.docker` for option A)

| Variable | Required | Description |
|---|---|---|
| `NEXT_PUBLIC_CONVEX_URL` | Yes | Convex client URL. Written by `pnpm dev:convex`; `http://127.0.0.1:3210` in Docker. |
| `CONVEX_DEPLOYMENT` | Option B | Which cloud deployment the Convex CLI targets. Written by `pnpm dev:convex`. |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Yes | Clerk publishable key (`pk_test_…` locally). Written by `clerk env pull`. |
| `CLERK_SECRET_KEY` | Yes | Clerk secret key, server only. Written by `clerk env pull`. |
| `NEXT_PUBLIC_SENTRY_DSN` | No | Sentry error reporting. Unset: Sentry sends nothing. |
| `SENTRY_AUTH_TOKEN` | No | Uploads source maps to Sentry during production builds. Set in Vercel only, as a secret. |
| `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN` | No | PostHog product analytics and server logs. Unset: PostHog sends nothing. |
| `NEXT_PUBLIC_POSTHOG_HOST` | With the token | PostHog ingestion host, e.g. `https://us.i.posthog.com` |
| `NEXT_PUBLIC_FIREBASE_*`, `NEXT_PUBLIC_FIREBASE_VAPID_KEY` | No | Web push (FCM). The `useFCM` hook exists but no screen uses it yet, so push is effectively off. |

[`.env.example`](.env.example) lists them all with comments.

### Docker files written by `pnpm bootstrap:docker`

| File | Holds | Read by |
|---|---|---|
| `.env.docker` | `NEXT_PUBLIC_CONVEX_URL`, the Clerk keys | The `web` container only |
| `docker/secrets/convex-admin.env` | `CONVEX_SELF_HOSTED_URL`, `CONVEX_SELF_HOSTED_ADMIN_KEY` | The Convex CLI on your machine (`--env-file`) |

The web container never sees the admin key or the n8n secrets: `docker/secrets/` appears empty inside it. It does mount the whole repo, so it can read your `.env.local`, which Next.js loads as well. The compose file blanks the Sentry and PostHog variables, so local Docker traffic never reaches those services whatever `.env.local` holds.

### Convex deployment (`npx convex env set`, per deployment)

| Variable | Required | Description |
|---|---|---|
| `CLERK_JWT_ISSUER_DOMAIN` | Yes | Clerk Frontend API URL. Convex accepts tokens from this issuer only, and pushing fails until it's set. |
| `N8N_LOAN_EVENTS_URL` | For email | n8n webhook for loan events: `https://<n8n>/webhook/lendloop/loan-events`, or `http://n8n:5678/…` in Docker. Unset: no event is sent, and each one is recorded as a failed notification at once. |
| `N8N_WEBHOOK_SECRET` | For email | HMAC secret Convex signs loan events with. Must equal n8n's *LendLoop webhook secret* credential. |
| `N8N_API_SECRET` | For reminders | HMAC secret n8n signs `/automation/*` requests with. Must equal n8n's *LendLoop API secret* credential. Unset: those routes answer `500`. |

### n8n

The secrets are n8n **credentials**, not environment variables: n8n's `$env` access in workflows stays blocked. Option A creates all three for you.

| Credential | Type | Value |
|---|---|---|
| `LendLoop webhook secret` | Crypto (*Hmac Secret*) | Same as Convex `N8N_WEBHOOK_SECRET` |
| `LendLoop API secret` | Crypto (*Hmac Secret*) | Same as Convex `N8N_API_SECRET` |
| `LendLoop SMTP` | SMTP | The mail server; `mailpit:1025` without TLS in Docker |

Each workflow also has a **Config** node with non-secret settings:

| Field | Docker | Production |
|---|---|---|
| `convexSiteUrl` | `http://convex:3211` | `https://<deployment>.convex.site` |
| `appUrl` | `http://localhost:3000` | The app's public URL, for links in emails |
| `fromEmail` | `LendLoop <lendloop@localhost>` | The sender address |
| `alertEmail` (error workflow) | `alerts@localhost` | Who gets failure alerts |

Production setup, rotation and operations: [RUNBOOK.md](RUNBOOK.md).

## Security and data minimization

The rule throughout: each service gets only what it needs to do its job, and everything that crosses a trust boundary is authenticated.

### Identity and access

- **Convex checks every call.** Every public function validates its arguments with `convex/values` and derives the caller from the verified Clerk token (`ctx.auth`), never from an argument ([`convex/lib/auth.ts`](convex/lib/auth.ts)). Owner-only actions compare the caller's row with the record's owner.
- **Roles live in Convex, not Clerk** ([ADR 0013](docs/adr/0013-roles-in-convex.md)). A sign-in refreshes the user's name, email and photo from the token but never writes `role` or `trustedLender`. Token claims can't make anyone an admin, and only the CLI or dashboard can (`admin:setRole` is an internal mutation).
- **Signed-out visitors see the least.** The landing page's queries return only the name, category and photo of available tools: no owner, no description, no loans ([`convex/tools.ts`](convex/tools.ts), `publicTool`). Signed-in pages are behind Clerk's middleware ([`proxy.ts`](proxy.ts)), and their queries return nothing without a token.
- **Seed and demo accounts can't sign in.** Their ids (`seed_…`, `demo_…`) don't exist in Clerk.

### Convex ↔ n8n ([ADR 0015](docs/adr/0015-signed-n8n-integration.md))

- **Every request is signed, in both directions, with a separate secret for each.** HMAC-SHA256 over `<timestamp>.<body>`, checked in constant time, with a 300-second window. A leaked secret compromises one direction only, and each rotates on its own.
- **Both sides fail closed.** A missing secret or URL means nothing is sent or accepted: the Convex routes answer `500`, and an empty n8n credential makes its node throw.
- **n8n holds no Convex deploy or admin key.** It can call exactly two routes: list overdue loans, and record an email's outcome.
- **Strangers can't flood the alert inbox.** A bad signature gets a `401` without failing the n8n execution, so it raises no alert.
- **Duplicates and retries are harmless.** Events carry an `eventId`, and write-backs are idempotent per notification and per reminder day.

### What each service receives

| Service | Receives | Doesn't receive |
|---|---|---|
| Clerk | Name, email, password or Google sign-in, profile photo | Listings, loans |
| Convex | Accounts (name, email, photo URL from the token), listings, photos, loans, saved tools, email outcomes | Passwords, payment details, location |
| n8n and the SMTP provider | Per email: recipient name and email, the other person's name, tool name, dates, loan id | Any other id, anything about other users |
| Sentry | Error, stack trace, page or request, browser and OS | User, cookies, request bodies, IP-bearing headers and query parameters (`dataCollection` in [`lib/sentry.ts`](lib/sentry.ts)) |
| PostHog | Page views, clicks, the 7 product events, linked to the Clerk id, name and email | Errors (Sentry only), location (GeoIP off on every event), search text in event properties (only its length) |
| PostHog server logs | tRPC method and status code | Request content, users |
| Cloudflare Web Analytics | Visit counts | Cookies, cross-site tracking |

The [privacy policy](app/privacy/page.tsx) lists these providers and what each gets. The rule in the code is to change the policy in the same change that widens what a service receives.

Other deliberate omissions:
- **Payments, location and contacts** are never collected.
- **The loan event** carries only what the email needs ([`convex/automation.ts`](convex/automation.ts), `loanEvent`).
- **Server logs sent to PostHog** record what happened (tRPC method and status), never who did it.
- **The Sentry SDK** runs with error monitoring only: no tracing, Session Replay or logs. Source maps are deleted after upload, so they're never served publicly.

### Secrets and configuration

- **No secret is committed.** `.env*` files are gitignored, and a Claude Code hook blocks shell commands that overwrite `.env` files. Only `NEXT_PUBLIC_*` values reach the browser, and those are public by design: the Clerk publishable key, the Convex URL, the Sentry DSN and the PostHog project token.
- **Production secrets** live in Vercel (as secret-type variables), in Convex deployment variables, and in n8n's encrypted credential store. The runbook requires a copy of `N8N_ENCRYPTION_KEY` outside Railway, since losing it loses every n8n credential.
- **The Docker setup** generates its secrets fresh on every run and passes them to the Convex CLI on stdin, never as arguments. It writes its env files with owner-only permissions.

### Uploads

- **Upload URLs need a signed-in user.** Only a signed-in user can get one (`files.generateUploadUrl`). The form accepts only `image/*` files up to 5 MB, and seed downloads are checked for an `image/*` content type.
- **The image optimizer never fetches user files.** Photos render `unoptimized`, so the browser loads them from Convex storage directly and the Next.js server never fetches a user-supplied URL.
- **Abandoned uploads are deleted** after 24 to 30 hours.

### Supply chain

- **pnpm holds back new releases.** Its default `minimumReleaseAge` policy refuses packages published too recently, and the lockfile is checked against it.
- **Dependency install scripts don't run** unless allowed. [`pnpm-workspace.yaml`](pnpm-workspace.yaml)'s `allowBuilds` records the packages that ask, all left off.
- **CI installs with `--frozen-lockfile --ignore-scripts`.**
- **Renovate and Dependabot track updates.** Security overrides in `pnpm-workspace.yaml` each carry a comment saying when to drop them.

### The local Docker stack

- **Nothing listens beyond your machine.** Every port binds to `127.0.0.1`.
- **No email leaves your machine.** Mailpit catches all mail.
- **Telemetry is off.** That covers n8n diagnostics, the Convex usage beacon, Next.js telemetry and the Clerk SDK's.
- **Images are pinned** by version and digest, including the web image's Node base.
- **The web container gets only what the browser needs:** the Clerk keys and the Convex URL. The admin key's folder is masked inside it, and Sentry and PostHog are blanked even if `.env.local` sets them.

### Retention and deletion

- **Data is kept while the account is open.** There's no self-serve deletion: requests go to the contact address, and the runbook's [Deleting an account](RUNBOOK.md#deleting-an-account) covers Clerk, Convex and PostHog. Sentry holds nothing personal to delete.
- **A deleted user's loans stay as history.** The other person sees them as "Former neighbor".

### Known limitations

- **The signature covers timestamp and body, not method and path** ([details](docs/automation.md#known-limitations)). This is harmless with today's two routes, but a future route with an empty body should sign the method and path too.
- **PostHog sees full page URLs**, so a board search in `?q=` reaches it that way. The privacy policy doesn't claim otherwise.
- **Photo URLs are public.** Convex storage serves them from long, unguessable URLs without auth. That's acceptable for tool photos, but wrong for anything private.
- **n8n on Railway runs as root in its container**, because Railway mounts volumes owned by root ([RUNBOOK](RUNBOOK.md#service-variables-n8n)).
- **A failed notification isn't resent.** Failed reminders are retried by the next daily run.

## Development commands

All commands are pnpm scripts, the same ones CI runs, on macOS, Linux and Windows.

```bash
pnpm bootstrap         # first-run setup for option B
pnpm bootstrap:docker  # first-run setup for option A (safe to re-run)
pnpm dev:all           # Convex + Next.js together (option B)
pnpm dev:convex        # Convex dev deployment: pushes convex/ on save, regenerates types
pnpm dev               # Next.js dev server → :3000
pnpm build             # production build + TypeScript check
pnpm lint              # ESLint
pnpm test              # Vitest: web, Convex function and script tests
pnpm test:watch        # watch mode, for TDD
pnpm test:e2e          # Playwright
pnpm deploy:prod       # advance `production` to `main`, which deploys (see RUNBOOK.md)
```

Every pull request gets a Vercel preview with its own Convex preview deployment. Production deploys only when `production` is advanced ([RUNBOOK.md](RUNBOOK.md#triggering-a-deploy)).

## Testing

Tests come first in this repo (TDD), and all run with Vitest:

- **Convex functions** (`convex/*.test.ts`) run against an in-memory Convex backend with [`convex-test`](https://docs.convex.dev/testing/convex-test), with no database mocks. HTTP routes are tested with signed requests through `t.fetch`.
- **Components, hooks and utilities** use Testing Library in jsdom, with `convex/react` mocked at the boundary.
- **The setup script's helpers** live in `scripts/__tests__/`.
- **End-to-end** tests use Playwright (`pnpm test:e2e`).

The n8n workflows have no automated tests. They're checked end to end against the Docker stack. See [`docs/testing.md`](docs/testing.md).

## Project structure

```
lendloop/
├── app/                      # Next.js App Router: (auth)/, (dashboard)/, privacy, terms, API routes
├── components/               # Shared UI: layout, legal pages, shadcn/ui
├── features/                 # Feature folders: auth, lending, …
├── lib/                      # Utilities, hooks, Convex and tRPC clients, Sentry and PostHog setup
├── server/                   # tRPC routers for server-only work
├── convex/                   # Backend: schema, functions, HTTP routes, crons, tests
│   └── _generated/           # Generated by the Convex CLI (committed, never edited)
├── n8n/workflows/            # n8n workflow exports: loan emails, reminders, error alerts
├── docker-compose.yml        # Local stack: Convex, Convex dashboard, n8n, Mailpit, web
├── docker/web.Dockerfile     # Dev image for the web container
├── scripts/                  # bootstrap.mjs (both setups), deploy-prod.mjs, helpers and tests
├── e2e/                      # Playwright tests
├── docs/                     # Topic docs (_index.md lists them) and adr/
├── instrumentation*.ts, sentry.*.config.ts   # Sentry and PostHog start-up
├── proxy.ts                  # Clerk middleware: protected routes
├── RUNBOOK.md                # Deploying and operating production
├── AGENTS.md, CLAUDE.md      # Instructions for AI coding agents
└── .env.example
```

## Working with AI agents

[`AGENTS.md`](AGENTS.md) follows the [AGENTS.md standard](https://agents.md): setup, commands, conventions, testing, security and PR rules, with links to the topic docs. [`CLAUDE.md`](CLAUDE.md) adds Claude Code's feature workflow, and `.claude/` holds its subagents (`web`, `reviewer`, `docs`), slash commands and hooks: TypeScript is auto-formatted on save, and dangerous commands are blocked. Each topic doc in `docs/` lists its source files and a `last_verified` date, so it's clear when a doc may be stale.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. Deployment and operations are in [RUNBOOK.md](RUNBOOK.md).

## License

MIT. See [LICENSE](LICENSE).
