// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  N8N_WORKFLOW_IDS,
  clerkIssuerFromPublishableKey,
  formatEnv,
  localizeWorkflow,
  n8nCredentials,
  parseEnv,
  upsertEnv,
} from '../lib/docker-setup.mjs'

const publishableKey = (host, mode = 'test') => `pk_${mode}_${Buffer.from(`${host}$`).toString('base64')}`

describe('clerkIssuerFromPublishableKey', () => {
  it('decodes the Frontend API host from a development key', () => {
    expect(clerkIssuerFromPublishableKey(publishableKey('happy-cat-12.clerk.accounts.dev'))).toBe(
      'https://happy-cat-12.clerk.accounts.dev',
    )
  })

  it('decodes a production key with a custom domain', () => {
    expect(clerkIssuerFromPublishableKey(publishableKey('clerk.example.com', 'live'))).toBe('https://clerk.example.com')
  })

  it.each([undefined, '', 'sk_test_abc', 'pk_test_', 'pk_test_!!!', `pk_test_${Buffer.from('no-dollar').toString('base64')}`])(
    'rejects %j',
    (key) => {
      expect(() => clerkIssuerFromPublishableKey(key)).toThrow(/publishable key/)
    },
  )
})

describe('env files', () => {
  it('parses KEY=value lines, ignoring comments, blanks and inline comments after spaces', () => {
    const env = parseEnv('# comment\n\nA=1\nB = two \nC=   # empty\nD="quoted value"\nE=x#y\n')
    expect(env).toEqual({ A: '1', B: 'two', C: '', D: 'quoted value', E: 'x#y' })
  })

  it('updates existing keys in place and appends new ones, keeping everything else', () => {
    const text = '# Clerk\nA=old\n\n# other\nB=keep\n'
    expect(upsertEnv(text, { A: 'new', C: '3' })).toBe('# Clerk\nA=new\n\n# other\nB=keep\nC=3\n')
  })

  it('updates every assignment of a repeated key, since Compose and Next.js read the last one', () => {
    expect(upsertEnv('A=old\nB=1\nA=older\n', { A: 'new' })).toBe('A=new\nB=1\nA=new\n')
  })

  it('formats values with a trailing newline', () => {
    expect(formatEnv({ A: '1', B: 'x y' })).toBe('A=1\nB=x y\n')
  })
})

describe('n8nCredentials', () => {
  const creds = n8nCredentials({ webhookSecret: 'w'.repeat(64), apiSecret: 'a'.repeat(64) })
  const byId = Object.fromEntries(creds.map((c) => [c.id, c]))

  it('uses the ids and names the workflow exports reference', () => {
    expect(creds.map((c) => [c.id, c.name, c.type])).toEqual([
      ['lendloopWebhkKey', 'LendLoop webhook secret', 'crypto'],
      ['lendloopApiKey01', 'LendLoop API secret', 'crypto'],
      ['lendloopSmtp0001', 'LendLoop SMTP', 'smtp'],
    ])
  })

  it('puts each secret in its own credential', () => {
    expect(byId.lendloopWebhkKey.data).toEqual({ hmacSecret: 'w'.repeat(64) })
    expect(byId.lendloopApiKey01.data).toEqual({ hmacSecret: 'a'.repeat(64) })
  })

  it('sends mail to the Mailpit container without TLS or a login', () => {
    expect(byId.lendloopSmtp0001.data).toMatchObject({ host: 'mailpit', port: 1025, secure: false, user: '', password: '' })
  })

  it('refuses a missing secret rather than importing a credential that fails closed later', () => {
    expect(() => n8nCredentials({ webhookSecret: '', apiSecret: 'a' })).toThrow(/secret/)
  })
})

describe('localizeWorkflow', () => {
  const workflow = {
    id: 'LendLoopEvents01',
    active: false,
    nodes: [
      { name: 'Webhook', parameters: { path: 'x' } },
      {
        name: 'Config',
        parameters: {
          assignments: {
            assignments: [
              { name: 'convexSiteUrl', value: 'https://YOUR-DEPLOYMENT.convex.site' },
              { name: 'appUrl', value: 'https://YOUR-APP.example.com' },
            ],
          },
        },
      },
    ],
  }

  it('fills in the Config values the workflow has, leaving the original untouched', () => {
    const local = localizeWorkflow(workflow, { convexSiteUrl: 'http://convex:3211', appUrl: 'http://localhost:3000', alertEmail: 'a@b' })
    const values = local.nodes[1].parameters.assignments.assignments.map((a) => [a.name, a.value])
    expect(values).toEqual([
      ['convexSiteUrl', 'http://convex:3211'],
      ['appUrl', 'http://localhost:3000'],
    ])
    expect(workflow.nodes[1].parameters.assignments.assignments[0].value).toBe('https://YOUR-DEPLOYMENT.convex.site')
  })

  it('throws when a Config value is left without a local value', () => {
    expect(() => localizeWorkflow(workflow, { convexSiteUrl: 'http://convex:3211' })).toThrow(/appUrl/)
  })

  it('throws when the workflow has no Config node', () => {
    expect(() => localizeWorkflow({ id: 'x', nodes: [] }, {})).toThrow(/Config/)
  })
})

it('imports the error workflow first, so the others can point at it', () => {
  expect(N8N_WORKFLOW_IDS[0]).toBe('LendLoopErrors01')
})
