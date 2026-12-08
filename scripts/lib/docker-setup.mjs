// Pure helpers for `pnpm bootstrap:docker` (scripts/bootstrap.mjs). No I/O here, so they are
// unit-tested in scripts/__tests__/docker-setup.test.mjs.

/** Workflow exports in n8n/workflows/, error workflow first: the others name it as theirs. */
export const N8N_WORKFLOW_IDS = ['LendLoopErrors01', 'LendLoopEvents01', 'LendLoopOverdue1']
export const N8N_WORKFLOW_FILES = {
  LendLoopErrors01: 'automation-errors.json',
  LendLoopEvents01: 'loan-event-notifications.json',
  LendLoopOverdue1: 'overdue-reminders.json',
}

/**
 * The Clerk Frontend API URL (Convex's CLERK_JWT_ISSUER_DOMAIN), read from a publishable
 * key: `pk_test_` or `pk_live_` followed by base64 of `<frontend-api-host>$`.
 */
export function clerkIssuerFromPublishableKey(key) {
  const match = /^pk_(test|live)_([A-Za-z0-9+/=]+)$/.exec(key ?? '')
  const host = match ? Buffer.from(match[2], 'base64').toString('utf8') : ''
  if (!host.endsWith('$') || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(host.slice(0, -1))) {
    throw new Error('not a Clerk publishable key (expected pk_test_… or pk_live_…)')
  }
  return `https://${host.slice(0, -1)}`
}

/** Parses a .env file: KEY=value lines; `#` starts a comment at line start or after a space. */
export function parseEnv(text) {
  const env = {}
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/.exec(line)
    if (!match) continue
    let value = match[2].replace(/(^|\s)#.*$/, '').trim()
    if (/^(["']).*\1$/.test(value)) value = value.slice(1, -1)
    env[match[1]] = value
  }
  return env
}

/**
 * Sets `updates` in a .env file's text: every assignment of an existing key is rewritten
 * (Compose and Next.js both use the last one), and missing keys are appended.
 */
export function upsertEnv(text, updates) {
  const values = new Map(Object.entries(updates))
  const missing = new Set(values.keys())
  const lines = text.split('\n').map((line) => {
    const key = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line)?.[1]
    if (key === undefined || !values.has(key)) return line
    missing.delete(key)
    return `${key}=${values.get(key)}`
  })
  let out = lines.join('\n')
  if (missing.size === 0) return out
  if (out !== '' && !out.endsWith('\n')) out += '\n'
  return out + formatEnv(Object.fromEntries([...missing].map((key) => [key, values.get(key)])))
}

/** KEY=value lines, newline-terminated. */
export function formatEnv(values) {
  return Object.entries(values)
    .map(([key, value]) => `${key}=${value}\n`)
    .join('')
}

/**
 * The three n8n credentials the workflow exports reference by id and name (see
 * docs/automation.md#secrets), for `n8n import:credentials`, which encrypts `data`.
 * SMTP points at the Mailpit container, so no email leaves the machine.
 */
export function n8nCredentials({ webhookSecret, apiSecret }) {
  if (!webhookSecret || !apiSecret) throw new Error('both n8n HMAC secrets are required')
  return [
    { id: 'lendloopWebhkKey', name: 'LendLoop webhook secret', type: 'crypto', data: { hmacSecret: webhookSecret } },
    { id: 'lendloopApiKey01', name: 'LendLoop API secret', type: 'crypto', data: { hmacSecret: apiSecret } },
    {
      id: 'lendloopSmtp0001',
      name: 'LendLoop SMTP',
      type: 'smtp',
      data: { user: '', password: '', host: 'mailpit', port: 1025, secure: false, disableStartTls: true },
    },
  ]
}

/**
 * A copy of a workflow export with its Config node's placeholders replaced by `values`.
 * Throws if the workflow has no Config node or a Config field has no value, so a
 * placeholder URL never reaches a running workflow.
 */
export function localizeWorkflow(workflow, values) {
  const copy = structuredClone(workflow)
  const config = copy.nodes.find((node) => node.name === 'Config')
  if (!config) throw new Error(`workflow ${workflow.id} has no Config node`)
  for (const field of config.parameters.assignments.assignments) {
    if (!(field.name in values)) throw new Error(`no local value for Config.${field.name} in ${workflow.id}`)
    field.value = values[field.name]
  }
  return copy
}
