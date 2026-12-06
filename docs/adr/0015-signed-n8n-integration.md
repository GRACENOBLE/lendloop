# ADR 0015 — Signed HTTP between Convex and n8n, with an outbox and idempotent write-backs

**Status:** Accepted  
**Date:** 2026-12-06  
**Builds on:** [0009](0009-convex-backend.md), [0012](0012-n8n-on-railway.md)

## Context

LendLoop emails neighbors when a loan changes status and reminds borrowers of overdue loans. ADR 0012 put this kind of automation in a self-hosted n8n and said n8n reaches the app only through narrow entry points that check a shared secret. This feature is the first to use them, so it fixes how the two sides authenticate each other, how events survive either side being down, and how n8n reports back without creating duplicates.

Constraints:
- Convex queries and mutations can't call third-party APIs; only actions can.
- n8n 3.4.4 denies `$env` access in nodes by default.
- Both sides retry (Convex on delivery, n8n on its HTTP nodes), so every request can arrive more than once.

## Decision

**Sign every request, in both directions, with separate secrets.** Headers `x-lendloop-timestamp` (Unix seconds) and `x-lendloop-signature` (hex HMAC-SHA256 of `<timestamp>.<body>`); the receiver checks the MAC in constant time and rejects timestamps more than 300 s away (`convex/lib/signature.ts`).
- Convex → n8n (loan events) uses `N8N_WEBHOOK_SECRET`.
- n8n → Convex (`GET /automation/overdue-loans`, `POST /automation/activity` in `convex/http.ts`) uses `N8N_API_SECRET`.
- Separate secrets mean a leak of one lets an attacker either send events or call the API, not both, and each can be rotated alone. Both sides fail closed: with no `N8N_API_SECRET` the routes answer `500`; with no webhook URL or secret, Convex sends nothing and records each event as a failed notification at once; a blank n8n Crypto credential makes its node throw. A request with a bad signature gets only a `401`, without failing the n8n execution, so strangers hitting the public webhook can't flood the alert inbox.

**Keep the secrets in n8n credentials, not `$env`.** Each secret is an n8n **Crypto** credential (used by Crypto nodes to compute the HMAC) and a Convex environment variable. n8n's `$env` block stays on, so a workflow editor can't read arbitrary process environment (which includes `N8N_ENCRYPTION_KEY` and database credentials). Non-secret settings (Convex site URL, app URL, sender, alert address) live in a **Config** Set node in each workflow.

**Snapshot events at mutation time and deliver them through the scheduler (an outbox).** The loan mutation builds the event (recipient, names, tool, dates) and schedules `automation.deliverLoanEvent` in the same transaction. Nothing is sent if the mutation fails, and the event still names a tool that `tools.remove` deletes in the same mutation. The action retries 5 times with backoff (30 s, 2 min, 8 min, 32 min), then records a `failed` notification and logs an error. The event carries `eventId = <loanId>:<status>` and n8n drops repeats across executions.

**Make write-backs idempotent, keyed by `<kind>:<loanId>:<ref>`.** `ref` is the loan status a notification announced, or the UTC date of a reminder. One `automationActivity` row per key; a repeat is a no-op, `failed` may become `sent`, `sent` is final. The overdue query leaves out loans with a `sent` reminder for today, so the daily workflow is safe to re-run.

### Alternatives considered

- **One shared secret for both directions.** Simpler to set up, but a leak compromises both directions and rotation has to change everything at once.
- **Secrets in n8n `$env`.** Requires turning off n8n's env-access block for every workflow and every editor.
- **The client calling an action after the mutation**, or n8n polling for changed loans. The first loses the event if the tab closes or the action fails, and can't be tied to the mutation's commit; the second needs a "changed since" query and delays every notification to the poll interval.
- **Convex sending email itself** (an email API from an action). Works, but goes against ADR 0012's goal of changing automations without a deploy.

## Consequences

**Easier**
- A compromised or misconfigured n8n can't read or change app data beyond the two routes, and those only list overdue loans and write activity rows.
- Short outages on either side lose nothing: Convex retries events for about 42 minutes, n8n retries its calls, and reminders are retried by the next run.
- Both sides can see failures: `failed` activity shows in the app, n8n's error workflow emails an alert, and Convex logs undeliverable events.

**Harder**
- Each secret lives in two places that must match; rotation causes a short window of rejected requests (see RUNBOOK).
- n8n verifies the event signature over `JSON.stringify` of its parsed body, which only matches Convex's bytes while the event has simple string/null fields. Changing the event's shape needs re-checking this.
- A notification that fails at SMTP is recorded as `failed` and not resent.
- Delivery is at-least-once and unordered: a loan's events retry independently (so they can arrive out of order after an outage), and a reminder can go out twice the same day if runs overlap or every write-back of a run fails. Known limitations are listed in `docs/automation.md`.
- Workflow logic lives in n8n; the exports in `n8n/workflows/` must be kept in sync by hand.
