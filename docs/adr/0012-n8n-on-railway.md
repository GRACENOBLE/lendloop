# ADR 0012 — Self-hosted n8n on Railway for workflow automation

**Status:** Accepted  
**Date:** 2026-12-05

## Context

LendLoop needs workflow automation (scheduled jobs, notifications, glue between third-party services) that non-engineers can change without a deploy. Writing each automation as a Convex action or cron is possible but makes every change a code change.

## Decision

Use n8n, self-hosted as the official Docker image (`n8nio/n8n`, pinned version) on Railway, in its own Railway project `lendloop-n8n`:

- A Railway Postgres service is n8n's database, reached over Railway's private network.
- A volume at `/home/node/.n8n` keeps n8n's local files across deploys.
- A fixed `N8N_ENCRYPTION_KEY` is set as a service variable. A copy must also be kept outside Railway, in a password manager. Until that copy exists, losing the Railway variable loses every stored credential.
- A Railway domain serves the editor and webhooks, with `N8N_PROXY_HOPS=1` behind Railway's proxy.

n8n reaches the app only through narrow entry points built for it: Convex HTTP actions that check a shared secret, and webhooks. The secret is stored as an n8n credential and as a Convex environment variable. n8n never holds a Convex deploy key or admin key, because those can push backend code or bypass function auth, and anyone who can edit workflows can use any credential the workflows use.

## Consequences

**Easier**
- Automations are built and changed in n8n's editor, with hundreds of ready-made integrations.
- Self-hosting keeps workflow data and credentials in our own Postgres. The community edition has no per-execution fees.

**Harder**
- Another service to run: upgrades, backups and monitoring of n8n and its Postgres are ours (see RUNBOOK).
- Losing `N8N_ENCRYPTION_KEY` loses every stored credential.
- Automation logic lives outside the repo. Export important workflows to version them.
- Python Code nodes and queue mode need extra services (an external task runner, Redis and workers) if we ever need them.
