---
topic: automation
last_verified: 2026-12-06
sources:
  - convex/lib/signature.ts
  - convex/lib/automation.ts
  - convex/automation.ts
  - convex/http.ts
  - convex/schema.ts
  - convex/loans.ts
  - convex/tools.ts
  - features/lending/automation.ts
  - features/lending/components/AutomationNote.tsx
  - features/lending/components/MyRequests.tsx
  - features/lending/components/IncomingRequests.tsx
  - n8n/workflows/loan-event-notifications.json
  - n8n/workflows/overdue-reminders.json
  - n8n/workflows/automation-errors.json
  - convex/automation.test.ts
  - convex/http.test.ts
  - convex/lib/signature.test.ts
---

# Automation (n8n)

LendLoop emails people through n8n, self-hosted on Railway ([ADR 0012](adr/0012-n8n-on-railway.md), [ADR 0015](adr/0015-signed-n8n-integration.md)). Convex never sends email itself, and n8n never holds a Convex deploy or admin key. The two talk over signed HTTP in both directions.

## Overview

**Convex → n8n: loan events.** A loan mutation (`loans.request` / `approve` / `decline` / `markReturned`, and `tools.remove` for each pending request it declines) snapshots a `LoanEvent` and schedules `automation.deliverLoanEvent` right after it commits. That action POSTs the event, signed with `N8N_WEBHOOK_SECRET`, to `N8N_LOAN_EVENTS_URL` (the n8n webhook). The *Loan event notifications* workflow checks the signature, answers `202`, drops duplicates by `eventId`, emails the recipient, then writes the outcome back to Convex.

**n8n → Convex: reminders and write-backs.** The *Overdue reminders* workflow runs daily, calls `GET /automation/overdue-loans` on the Convex site URL, emails each borrower, and writes each outcome back with `POST /automation/activity`. Both routes require a signature made with `N8N_API_SECRET`.

**Write-backs → UI.** Write-backs become `automationActivity` rows. `loans.myRequests` and `loans.incoming` return each loan's newest row as `lastAutomation`, and the request lists show it as a line under the request (`AutomationNote`).

**Failures → alerts.** Both workflows name *Automation errors* as their error workflow, which emails `alertEmail` when an execution fails. Rejected (unsigned or mis-signed) loan events don't fail the execution, so they raise no alert.

## Signing (`convex/lib/signature.ts`)

Both directions use the same scheme, with different secrets:

| Header | Value |
|---|---|
| `x-lendloop-timestamp` (`TIMESTAMP_HEADER`) | Unix time in seconds |
| `x-lendloop-signature` (`SIGNATURE_HEADER`) | Lowercase hex HMAC-SHA256 of `<timestamp>.<body>` (the raw body; empty for `GET`, so `"<timestamp>."`) |

- `signPayload(secret, timestamp, body)` → hex string. Web Crypto only (runs in Convex and in tests).
- `verifySignature(secret, { timestamp, signature, body }, nowMs)` → `false` for an empty secret, a missing or non-digit timestamp, a timestamp more than `SIGNATURE_TOLERANCE_SECONDS` (300) from `nowMs` in either direction, a signature that isn't 64 hex chars (upper case accepted), or a wrong MAC. The MAC check is `crypto.subtle.verify` (constant time), never a string comparison.

In n8n, a **Crypto** node (action `hmac`, `SHA256`, encoding `hex`) computes the HMAC from an n8n Crypto credential. On the receiving side (*Loan event notifications*) it signs `{{ headers['x-lendloop-timestamp'] }}.{{ JSON.stringify(body) }}`, and the *Check signature* Code node compares it with the header in constant time (XOR loop over 64 chars) and applies the same 300 s window. This relies on `JSON.stringify` of n8n's parsed body reproducing Convex's `JSON.stringify(event)` byte for byte, which holds for the event's flat string/null fields. Adding numbers with fractions, or non-ASCII escaping differences, to `LoanEvent` would need checking against this.

A Crypto credential with an empty *Hmac Secret* makes the Crypto node throw ("No HMAC secret set in credentials"), so a blank credential fails closed: on the loan-event side n8n never answers `202`, and Convex retries, then records a failed notification.

### Secrets

| Secret | Convex env var | n8n credential (type **Crypto**, field *Hmac Secret*) | Signs |
|---|---|---|---|
| Webhook secret | `N8N_WEBHOOK_SECRET` | `LendLoop webhook secret` (id `lendloopWebhkKey`) | Loan events, Convex → n8n |
| API secret | `N8N_API_SECRET` | `LendLoop API secret` (id `lendloopApiKey01`) | `/automation/*` requests, n8n → Convex |

The same value goes in the Convex env var and the matching n8n credential. Secrets are n8n credentials, not `$env`: n8n 3.4.4 denies `$env` access in nodes by default ("access to env vars denied"), and that default is kept. Email goes through an **SMTP** credential, `LendLoop SMTP` (id `lendloopSmtp0001`).

### Convex env vars

| Variable | Used by | When unset |
|---|---|---|
| `N8N_LOAN_EVENTS_URL` | `deliverLoanEvent` | Nothing is sent. Delivery logs `console.error('loan event <eventId> not sent: set N8N_LOAN_EVENTS_URL and N8N_WEBHOOK_SECRET')` and records a `failed` `request_notification` at once (detail `n8n is not configured (N8N_LOAN_EVENTS_URL, N8N_WEBHOOK_SECRET)`), with no retries. On a dev or preview deployment without n8n, every status change therefore shows "Couldn't notify …" in the request lists; that is expected |
| `N8N_WEBHOOK_SECRET` | `deliverLoanEvent` | Same as above |
| `N8N_API_SECRET` | `convex/http.ts` | Every `/automation/*` request gets `500 { error: 'automation is not configured' }` and a `console.error` (fail closed) |

Production: `N8N_LOAN_EVENTS_URL=https://n8n-production-f858a4d0.up.railway.app/webhook/lendloop/loan-events`. Setup and rotation: [RUNBOOK.md](../RUNBOOK.md#n8n-workflow-automation).

## Loan events

`LoanEvent` (validator `loanEvent` in `convex/automation.ts`, built by `loanEvent()` in `convex/lib/automation.ts`):

```json
{
  "eventId": "<loanId>:<status>",
  "loanId": "<loanId>",
  "status": "pending | approved | declined | returned",
  "recipient": { "role": "owner | borrower", "name": "Alice", "email": "alice@example.com" },
  "counterpartName": "Bob",
  "toolName": "Cordless drill",
  "startDate": "2027-03-11",
  "endDate": "2027-03-13"
}
```

- `pending` (a new request) goes to the owner; `approved`, `declined`, `returned` go to the borrower. `counterpartName` is the other side.
- `recipient.email` is `null` when the user has no email on file. Names come from `userName` (`'Former neighbor'` for a deleted user).
- Only what the email needs; no ids other than the loan's.
- `eventId` is unique per loan and status (the status flow never repeats a status), so n8n can drop a re-delivered event.

| Mutation | Event | `toolName` from |
|---|---|---|
| `loans.request` | `pending` | the tool |
| `loans.approve` / `decline` / `markReturned` | `approved` / `declined` / `returned` | `announce()`: the tool, or `'a tool'` if it is gone |
| `tools.remove` | `declined`, one per pending request | the tool, read before it is deleted in the same mutation |

`scheduleLoanEvent(ctx, loan, status, toolName)` builds the event inside the mutation and calls `ctx.scheduler.runAfter(0, internal.automation.deliverLoanEvent, { event, attempt: 1 })`. A mutation that throws schedules nothing. The snapshot is why `tools.remove` can still name the tool it deletes.

### Delivery and retries (Convex side)

`automation.deliverLoanEvent({ event, attempt })` (`internalAction`):

0. If `N8N_LOAN_EVENTS_URL` or `N8N_WEBHOOK_SECRET` is unset: `console.error`, a `failed` `request_notification` right away, no retries (retrying can't help, and a missing or misspelled variable must not look like "n8n hasn't run yet").
1. POSTs `JSON.stringify(event)` with `content-type: application/json` and the two signature headers; 10 s timeout (`AbortSignal.timeout`).
2. Any 2xx is success. A non-2xx (`HTTP <status>`) or a thrown error (network, timeout) is a failure.
3. On failure with `attempt < MAX_DELIVERY_ATTEMPTS` (5): `console.warn`, then schedules attempt `attempt + 1` after `retryDelayMs(attempt)` = `30_000 * 4 ** (attempt - 1)`: 30 s, 2 min, 8 min, 32 min.
4. After the 5th failed attempt: `console.error('loan event <eventId> undeliverable: …')`, and `recordActivity` writes a `failed` `request_notification` (ref = the event's status, detail `n8n webhook unreachable after 5 attempts: <reason>`).

Both failure records go through `recordFailure`; if the loan was deleted meanwhile (`not_found`), it gives up quietly.

## HTTP routes (`convex/http.ts`)

Served on the deployment's site URL, `https://<deployment>.convex.site`. For n8n only; the app never calls them. Every request is authenticated with `N8N_API_SECRET` before anything else is read.

| Route | Body | 200 response | Backed by |
|---|---|---|---|
| `GET /automation/overdue-loans[?cursor=…]` | none (signed as `""`) | `{ date, loans: OverdueLoan[], nextCursor: string \| null }` | `automation.overdueLoans({ today: date, cursor })`, one page |
| `POST /automation/activity` | `{ loanId, kind, ref, status, detail? }` | `{ outcome: 'created' \| 'updated' \| 'unchanged' }` | `automation.recordActivity` |

`OverdueLoan`: `{ loanId, borrowerName, borrowerEmail (string | null), ownerName, toolName, endDate, daysOverdue }`. `date` is Convex's UTC date (`YYYY-MM-DD`) at the time of the first page's request; n8n uses it as the reminder's `ref`.

Paging: while `nextCursor` isn't null, request it as `?cursor=` for the next page (n8n's HTTP Request pagination does this). The cursor is `<date>.<Convex cursor>`: it carries the first page's date, so a walk that crosses midnight UTC stays on one day. A cursor whose date is neither today nor yesterday (UTC), or that is malformed, gets `400`; start again without one. The query string isn't part of the signature (a GET signs an empty body), but it only picks a page of the data a signed request may read.

| Status | When |
|---|---|
| `200` | Success |
| `400` | Body isn't JSON, isn't an object, or a field is missing or of the wrong kind (`kind` not in `automationKind`, `status` not in `automationStatus`, non-string `detail`); `ref` not a real date (reminder) or not a loan status (notification); `loanId` malformed or an id of another table (`invalid_argument`) |
| `401` | Missing, malformed, wrong or stale (> 300 s) signature. No data in the body |
| `404` | `loanId` is a valid loans id but the loan no longer exists (`not_found`) |
| `500` | `N8N_API_SECRET` not set |

Unknown body fields are ignored (`parseActivity` keeps only the five known ones), so a caller can't set `key` or `at`.

## `automationActivity` and idempotency

| Field | |
|---|---|
| `loanId` | `loans` id |
| `kind` | `automationKind`: `request_notification` \| `overdue_reminder` |
| `ref` | Notification: the loan status it announced. Reminder: its UTC date, `YYYY-MM-DD` |
| `key` | `activityKey(kind, loanId, ref)` = `<kind>:<loanId>:<ref>` |
| `status` | `automationStatus`: `sent` \| `failed` |
| `detail?` | Failure reason, cut to 500 chars |
| `at` | `Date.now()` of the insert or last upgrade |

Indexes: `by_key` (idempotency lookup), `by_loan_and_at` (newest row for a loan).

`automation.recordActivity` (`internalMutation`) takes `loanId` as `v.string()`, not `v.id('loans')`, because the HTTP route passes n8n's value straight through. It checks `ref` (`invalid_argument`), then resolves the id with `ctx.db.normalizeId('loans', loanId)`: `null` (malformed or another table's id) → `invalid_argument`; a valid id whose loan is gone → `not_found`. `http.ts` maps those two codes to `400` and `404` and does not inspect validator error messages.

For a given `key`:

| Existing row | Incoming | Result |
|---|---|---|
| none | `sent` or `failed` | insert → `'created'` |
| `failed` | `sent` | patch `status`, `at`, clear `detail` → `'updated'` |
| `failed` | `failed` | `'unchanged'` (first failure's `detail` and `at` kept) |
| `sent` | anything | `'unchanged'`. `sent` is final |

So retried write-backs are harmless, one row exists per notification and per loan per reminder day, and a failed reminder can later turn into `sent`.

`automation.overdueLoans({ today, cursor, pageSize? })` (`internalQuery`): one page (`OVERDUE_PAGE_SIZE` = 100 loans read) of the approved loans with `endDate < today` via `loans.by_status_and_end_date` (oldest `endDate` first), returned as `{ loans, cursor }` with `cursor` null after the last page. It skips loans whose tool is gone and loans with a `sent` `overdue_reminder` for `today`. A loan whose reminder `failed` today is listed again. Skipped loans still advance the cursor, so a page can be empty while later pages are not. `daysOverdue = (today - endDate)` in days. `today` must be a real date (`invalid_argument`).

## Workflows (`n8n/workflows/`)

Exports of the n8n workflows, with fixed ids. They ship inactive (`"active": false`) with placeholder **Config** values.

| File | Id | Name | Trigger |
|---|---|---|---|
| `loan-event-notifications.json` | `LendLoopEvents01` | LendLoop · Loan event notifications | Webhook `POST /webhook/lendloop/loan-events` (n8n domain) |
| `overdue-reminders.json` | `LendLoopOverdue1` | LendLoop · Overdue reminders | Schedule, daily 09:00, plus manual **Run now** |
| `automation-errors.json` | `LendLoopErrors01` | LendLoop · Automation errors | Error trigger |

The first two set `settings.errorWorkflow: "LendLoopErrors01"`. All three save every execution (`saveDataSuccessExecution` / `saveDataErrorExecution: "all"`).

**Config** (a Set node in each workflow; non-secret settings, edit after import):

| Field | Value |
|---|---|
| `convexSiteUrl` | `https://<deployment>.convex.site` (no trailing slash) |
| `appUrl` | The web app's URL, for links in emails (`/incoming`, `/requests`, `/tools`) |
| `fromEmail` | Sender, e.g. `LendLoop <lendloop@example.com>` |
| `alertEmail` | Error workflow only: who receives failure alerts |

### Loan event notifications

```
Loan event (webhook) → Sign received body (Crypto, webhook secret) → Check signature (Code)
  → Signature valid?
      no  → Reject (401)   (execution ends successfully; no alert)
      yes → Accept (202) → Config → Skip events already handled (Remove Duplicates, eventId, across executions)
            → Recipient has email?
                no  → Mark failed ("recipient has no email address")
                yes → Compose email (Code, error output)
                        error → Mark failed (the error message)
                        ok    → Send email (SMTP, 3 tries, 5 s apart, error output)
                                  ok    → Mark sent
                                  error → Mark failed (the error message)
            → Build write-back → Sign write-back (Crypto, API secret)
            → Record activity in LendLoop (POST /automation/activity, 3 tries, 5 s apart, 10 s timeout)
```

- n8n answers `202` before sending email, so Convex's delivery doesn't wait on SMTP.
- A missing, bad or stale signature gets only the `401` response. The execution is not failed and the error workflow does not fire, so a stranger posting to the webhook can't flood the alert inbox. Rejections show only in n8n → Executions (the *Reject (401)* branch).
- Email subjects per status are in *Compose email*; an unknown status throws, which goes to *Mark failed* and is written back like an SMTP failure.
- A failed email is recorded as `failed` and is not retried later (Convex already got `202`, and the eventId is now seen).
- The write-back's `ref` is the event's `status`.

### Overdue reminders

```
Every day at 09:00 UTC | Run now → Config → Prepare request → Sign request (Crypto, API secret)
  → Fetch overdue loans (GET /automation/overdue-loans, follows nextCursor, up to 100 pages, 3 tries, 15 s timeout) → One item per loan (Split Out)
  → Borrower has email? → Compose reminder (Code, error output) → Send reminder (SMTP, 3 tries, error output)
  → Mark sent | Mark failed (no email, Compose reminder error, or SMTP error)
  → Build write-back → Sign write-back → Record activity in LendLoop
```

- The schedule runs at 09:00 UTC: the workflow's own timezone setting is `UTC`, the same day Convex keys reminders on, whatever the instance timezone (`GENERIC_TIMEZONE`). Misfire policy `coalesce` ("run most recent missed execution"): after downtime, one catch-up run.
- Fetching follows `nextCursor` page by page (one output item per page, all with the same `date`); the signed headers stay valid for every page, as a GET signs only `<timestamp>.`.
- The write-back `ref` is the `date` Convex returned, so the key matches the day Convex filtered on.
- Re-running is safe: Convex leaves out loans already reminded (`sent`) that UTC day. A `failed` reminder is retried by the next run that day, or the next day.
- No email on file → `failed` with `borrower has no email address`.

### Automation errors

Error trigger → Config → *Compose alert* (Code: `console.error('[lendloop-automation] …')`, which lands in Railway's n8n logs, and builds the subject/body with workflow, failing node, execution URL and stack) → *Email the alert* to `alertEmail` (SMTP, 3 tries).

It fires when an execution of either workflow fails: Convex unreachable or answering non-2xx after the HTTP node's retries (the overdue fetch or a write-back), a Crypto node with an empty secret, or a Code node outside the compose step throwing (e.g. *Check signature*, *Build write-back*). It does not fire for a rejected signature (`401` only), nor for a failed compose or *email* to a user (error outputs), which show as `failed` activity in the app instead.

### Importing, configuring, activating

1. Create the credentials first (see the table under [Secrets](#secrets)), with those exact names.
2. Import the error workflow first, or all three together, so `LendLoopErrors01` exists when the others reference it. `n8n import:workflow --input=<file>` keeps the ids in the file. (The editor's *Import from File* into a new workflow assigns a new id; then set each workflow's Settings → Error workflow by hand.)
3. Open each workflow, edit **Config**, and check that every Crypto and Send Email node shows its credential. Only *Sign received body* uses the webhook secret; every other Crypto node uses the API secret.
4. Publish all three, the error workflow first (n8n 3.4.4 won't link an unpublished error workflow): `n8n publish:workflow --id=<id>`, or the editor's Publish button.

Step-by-step commands for production are in [RUNBOOK.md](../RUNBOOK.md#lendloop-workflows).

### Running reminders by hand

Open *LendLoop · Overdue reminders* in the editor and run it from the **Run now** trigger (Execute workflow). It does the same as the scheduled run and is safe to repeat the same day.

## Failure visibility

| Where | Shows |
|---|---|
| Request lists in the app | `failed` activity: "Couldn't notify the borrower 5 minutes ago", "Reminder couldn't be sent …" (red). Causes: no email on file, compose or SMTP error, event undeliverable after 5 attempts, n8n not configured on this deployment |
| Convex logs (`npx convex logs`) | `deliverLoanEvent` retries (`warn`), undeliverable events (`error`), `not sent: set N8N_LOAN_EVENTS_URL and N8N_WEBHOOK_SECRET` (`error`), `N8N_API_SECRET is not set` (`error`) |
| Error workflow email | Failed n8n executions: Convex write-back or fetch failures, empty Crypto secret, code errors outside the compose step |
| n8n → Executions | Every execution, with each node's input and output. The only place rejected (`401`) loan events show |
| Railway logs (`railway logs --service n8n`) | `[lendloop-automation] …` lines from the error workflow |

## Known limitations

- **Events can arrive out of order.** Each loan event retries on its own schedule, so after an n8n outage a loan's `returned` email can go out before its `approved` one.
- **The signature covers timestamp and body, not method or path.** A signed request could be replayed (within 300 s) against another route with the same body. Today the only empty-body route is the `GET`, so this doesn't matter; a future empty-body route should sign `<timestamp>.<METHOD>.<path>.<body>` instead.
- **Reminders are at-least-once.** "Run now" while the scheduled run is in progress, or a re-run after emails went out but every write-back failed, can remind a borrower twice the same day (Convex only filters on recorded `sent` reminders).
- **One run reaches at most 10,000 overdue loans** (100 pages of 100). Beyond that, n8n stops paging and the rest wait for a re-run. Far beyond a neighborhood board's size.

## UI (`features/lending/`)

`loans.myRequests` and `loans.incoming` rows carry `lastAutomation: LoanAutomation | null` (`latestAutomation` in `convex/lib/automation.ts`, newest row by `by_loan_and_at`):

```ts
interface LoanAutomation {
  kind: 'request_notification' | 'overdue_reminder'
  status: 'sent' | 'failed'
  at: number
  recipient: 'owner' | 'borrower' // owner only for request_notification with ref 'pending'
}
```

`MyRequests` renders `<AutomationNote activity={request.lastAutomation} viewer="borrower" />`, `IncomingRequests` the same with `viewer="owner"`, when it isn't `null`.

`describeAutomation(activity, viewer, now)` (`features/lending/automation.ts`):

| `kind` / `status` | Recipient is the viewer | Recipient is the other side |
|---|---|---|
| reminder, `sent` | `Reminder sent <ago>` | same |
| reminder, `failed` | `Reminder couldn't be sent <ago>` | same |
| notification, `sent` | `You were notified <ago>` | `Owner notified <ago>` / `Borrower notified <ago>` |
| notification, `failed` | `Couldn't notify you <ago>` | `Couldn't notify the owner <ago>` / `… the borrower <ago>` |

`timeAgo(at, now)`: `just now` (under a minute, or in the future), then minutes, hours, days (`yesterday` via `Intl.RelativeTimeFormat` `numeric: 'auto'`), months (30 days), years (365 days).

`AutomationNote` (`"use client"`): a `text-xs` line with `Notification03Icon` (muted) or `Alert02Icon` (`text-destructive/80`) when `failed`, and a `<time>` whose `dateTime` is the ISO time and `title` the full date. `now` is read once in `useState`, so the label doesn't tick; the label is keyed by the activity's `at`, so a newer activity remounts it and reads the clock again.

## Testing

- `convex/lib/signature.test.ts`: a known HMAC vector, tolerance edges, malformed headers, empty secret.
- `convex/automation.test.ts`: events scheduled by each mutation (read from `_scheduled_functions`, matched with `getFunctionName(internal.automation.deliverLoanEvent)`), delivery with `fetch` stubbed, retries and `scheduledTime`, the final failed record, `recordActivity` idempotency, `overdueLoans`, `lastAutomation`.
- `convex/http.test.ts`: both routes through `t.fetch`, signed with `signPayload`, every status code.
- `features/lending/automation.test.ts`, `features/lending/components/__tests__/AutomationNote.test.tsx`, `MyRequests.test.tsx`, `IncomingRequests.test.tsx`.

Patterns (env stubs, `fetch` stubs, `t.fetch`, `expect.closeTo` for stored times) are in [testing.md](testing.md#http-actions-env-vars-and-fetch-in-convex-tests). The n8n workflows have no automated tests; they were verified end to end against a local Convex backend and n8n 3.4.4.
