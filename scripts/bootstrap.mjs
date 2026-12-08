// First-run setup for new contributors (macOS, Linux and Windows).
//
//   pnpm bootstrap         checks Node, installs dependencies, copies .env.example to .env.local.
//                          You then run Convex in the cloud (`pnpm dev:convex`) and Next.js on your machine.
//   pnpm bootstrap:docker  the same checks, then the whole stack in Docker (docker-compose.yml):
//                          self-hosted Convex, n8n, Mailpit and the web app, wired together and seeded.
//                          Safe to re-run: it redeploys the functions and rotates the n8n secrets.
import { execFileSync, execSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { dirname, join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'
import {
  N8N_WORKFLOW_FILES,
  N8N_WORKFLOW_IDS,
  clerkIssuerFromPublishableKey,
  formatEnv,
  localizeWorkflow,
  n8nCredentials,
  parseEnv,
  upsertEnv,
} from './lib/docker-setup.mjs'

const MIN_NODE = 22
const root = fileURLToPath(new URL('..', import.meta.url))
const docker = process.argv.includes('--docker')

/** Where the browser and the Convex CLI reach the self-hosted backend (docker-compose.yml). */
const CONVEX_URL = 'http://127.0.0.1:3210'
/** Container-to-container addresses on the compose network. */
const N8N_LOAN_EVENTS_URL = 'http://n8n:5678/webhook/lendloop/loan-events'
const LOCAL_N8N_CONFIG = {
  convexSiteUrl: 'http://convex:3211',
  appUrl: 'http://localhost:3000',
  fromEmail: 'LendLoop <lendloop@localhost>',
  alertEmail: 'alerts@localhost',
}
const WEB_ENV_FILE = '.env.docker' // the web container's env: Clerk keys and the Convex URL
// The Convex CLI's: the self-hosted admin key. docker/secrets/ is gitignored, and the web
// container sees it as an empty directory (a tmpfs over it in docker-compose.yml).
const ADMIN_ENV_FILE = 'docker/secrets/convex-admin.env'
/** Host ports each compose service binds (all on 127.0.0.1). */
const SERVICE_PORTS = { convex: [3210, 3211], 'convex-dashboard': [6791], n8n: [5678], mailpit: [8025], web: [3000] }

console.log(`\nLendLoop — first-run setup${docker ? ' (Docker)' : ''}\n`)

const nodeMajor = Number(process.versions.node.split('.')[0])
if (nodeMajor < MIN_NODE) {
  fail(`node v${process.versions.node} found; need ${MIN_NODE} or later. Install from https://nodejs.org/`)
}
console.log(`✓ node v${process.versions.node} (≥ ${MIN_NODE})`)

if (docker) {
  try {
    execFileSync('docker', ['compose', 'version'], { stdio: 'ignore' })
  } catch {
    fail('Docker with the Compose plugin is required: https://docs.docker.com/get-docker/')
  }
  console.log('✓ docker compose')
}

console.log('\nInstalling dependencies (pnpm install)...')
execSync('pnpm install', { cwd: root, stdio: 'inherit' })
console.log('✓ dependencies installed')

if (docker) {
  await setUpDocker()
} else {
  const envLocal = join(root, '.env.local')
  if (existsSync(envLocal)) {
    console.log('→ .env.local already exists; left as is')
  } else {
    copyFileSync(join(root, '.env.example'), envLocal)
    console.log('✓ .env.example → .env.local')
  }

  console.log(`
You're all set. Next:

  Clerk keys → .env.local:
    pnpm dlx clerk@latest link && pnpm dlx clerk@latest env pull

  Start Convex and Next.js in one terminal:
    pnpm dev:all

  Or each on its own:
    pnpm dev:convex     # Convex (first run asks you to log in or pick a project)
    pnpm dev            # Next.js → http://localhost:3000

  Or run everything in Docker instead: pnpm bootstrap:docker
`)
}

// ---------------------------------------------------------------------------------------

async function setUpDocker() {
  await checkPorts()
  const clerk = await clerkKeys()
  const issuer = clerkIssuerFromPublishableKey(clerk.publishableKey)
  writeSecretFile(
    WEB_ENV_FILE,
    upsertEnv(readText(WEB_ENV_FILE) ?? '# The web container\'s environment (docker-compose.yml). Never commit it.\n', {
      NEXT_PUBLIC_CONVEX_URL: CONVEX_URL,
      NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: clerk.publishableKey,
      CLERK_SECRET_KEY: clerk.secretKey,
    }),
  )
  console.log(`✓ ${WEB_ENV_FILE} (Clerk instance ${issuer})`)

  step('Starting Convex, n8n and Mailpit')
  compose(['up', '--detach', '--wait', 'convex', 'convex-dashboard', 'n8n', 'mailpit'])

  // A new admin key each run: keys are cheap, and an old one stops working if the
  // Convex volume is ever removed.
  const adminKey = compose(['exec', '-T', 'convex', './generate_admin_key.sh'], { capture: true })
    .split('\n')
    .find((line) => line.includes('|'))
    ?.trim()
  if (!adminKey) fail('could not read an admin key from the Convex container')
  writeSecretFile(
    ADMIN_ENV_FILE,
    `# Convex CLI access to the local backend: pnpm exec convex <command> --env-file ${ADMIN_ENV_FILE}\n` +
      '# Full admin rights over local data. Never commit it.\n' +
      formatEnv({ CONVEX_SELF_HOSTED_URL: CONVEX_URL, CONVEX_SELF_HOSTED_ADMIN_KEY: adminKey }),
  )
  console.log(`✓ ${ADMIN_ENV_FILE}`)

  // Fresh HMAC secrets on every run, set on both sides below, so they always match.
  const webhookSecret = randomBytes(32).toString('hex')
  const apiSecret = randomBytes(32).toString('hex')

  step('Configuring and deploying Convex')
  // Values go through stdin, never the command line.
  convex(['env', 'set', '--force'], {
    input: formatEnv({
      CLERK_JWT_ISSUER_DOMAIN: issuer,
      N8N_LOAN_EVENTS_URL,
      N8N_WEBHOOK_SECRET: webhookSecret,
      N8N_API_SECRET: apiSecret,
    }),
  })
  // Codegen and typecheck off: convex/_generated is committed and must not change here.
  convex(['deploy', '--codegen', 'disable', '--typecheck', 'disable', '--yes'])

  step('Adding sample data')
  convex(['run', 'seed:seed'])
  try {
    convex(['run', 'seed:seedPhotos'])
  } catch {
    console.warn(`! Photo download failed (it needs the internet). Re-run: pnpm exec convex run seed:seedPhotos --env-file ${ADMIN_ENV_FILE}`)
  }

  step('Wiring n8n to Convex')
  n8nImport('credentials', JSON.stringify(n8nCredentials({ webhookSecret, apiSecret })))
  for (const id of N8N_WORKFLOW_IDS) {
    const file = join(root, 'n8n', 'workflows', N8N_WORKFLOW_FILES[id])
    n8nImport('workflow', JSON.stringify(localizeWorkflow(JSON.parse(readFileSync(file, 'utf8')), LOCAL_N8N_CONFIG)))
  }
  for (const id of N8N_WORKFLOW_IDS) compose(['exec', '-T', 'n8n', 'n8n', 'publish:workflow', `--id=${id}`], { capture: true })
  // Restart so n8n loads the new credentials and registers the webhook.
  compose(['restart', 'n8n'])
  compose(['up', '--detach', '--wait', 'n8n'])
  console.log('✓ credentials imported, workflows published')

  step('Starting the web app (the first start installs dependencies in the container)')
  compose(['up', '--detach', '--build', 'web'])
  const web = await waitForWeb('http://localhost:3000', 15 * 60_000)
  if (web === 'exited') fail('The web container stopped. See why with: docker compose logs web')
  if (web === 'timeout') fail('The web app did not answer within 15 minutes. See why with: docker compose logs -f web')
  console.log('✓ http://localhost:3000 is up')

  console.log(`
LendLoop is running:

  App                 http://localhost:3000
  Mail inbox          http://localhost:8025   every email n8n sends lands here
  n8n                 http://localhost:5678   create the owner account on first visit
  Convex dashboard    http://localhost:6791   log in with CONVEX_SELF_HOSTED_ADMIN_KEY from ${ADMIN_ENV_FILE}

  In your Clerk development instance, activate the Convex integration and add the
  name, email and picture claims to the session token (README → Clerk).

  Make yourself an admin after signing in once:
    pnpm exec convex run admin:setRole '{"clerkUserId":"user_…","role":"admin"}' --env-file ${ADMIN_ENV_FILE}

  Stop: docker compose stop      Remove everything, data included: docker compose down --volumes
`)
}

/** Clerk development keys from .env.docker, then .env.local, then the environment, then a prompt. */
async function clerkKeys() {
  const sources = [parseEnv(readText(WEB_ENV_FILE) ?? ''), parseEnv(readText('.env.local') ?? ''), process.env]
  const pick = (name) => sources.map((env) => env[name]).find((value) => value)
  let publishableKey = pick('NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY')
  let secretKey = pick('CLERK_SECRET_KEY')

  if ((!publishableKey || !secretKey) && process.stdin.isTTY) {
    console.log('\nLendLoop signs people in with Clerk. Paste the keys of a Clerk development instance')
    console.log('(dashboard.clerk.com → your application → API keys):')
    const prompt = createInterface({ input: process.stdin, output: process.stdout })
    publishableKey ||= (await prompt.question('  Publishable key (pk_test_…): ')).trim()
    secretKey ||= (await prompt.question('  Secret key (sk_test_…): ')).trim()
    prompt.close()
  }
  if (!publishableKey || !secretKey) {
    fail(`Clerk keys missing. Put NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY of a Clerk development instance in ${WEB_ENV_FILE}, then run this again.`)
  }
  if (!publishableKey.startsWith('pk_test_') || !secretKey.startsWith('sk_test_')) {
    fail('Use the keys of a Clerk development instance (pk_test_…, sk_test_…): production instances only accept their own domain.')
  }
  try {
    clerkIssuerFromPublishableKey(publishableKey)
  } catch (error) {
    fail(error.message)
  }
  return { publishableKey, secretKey }
}

/** Fails early if a port the stack needs is taken by something other than this stack. */
async function checkPorts() {
  const running = new Set(compose(['ps', '--services', '--status', 'running'], { capture: true }).split(/\r?\n/))
  const busy = []
  for (const [service, ports] of Object.entries(SERVICE_PORTS)) {
    if (running.has(service)) continue
    for (const port of ports) if (!(await portIsFree(port))) busy.push(`${port} (${service})`)
  }
  if (busy.length > 0) {
    fail(`Port ${busy.join(', ')} already in use. Stop what holds it (often a \`pnpm dev\` server on 3000), then run this again.`)
  }
  console.log('✓ ports free')
}

function portIsFree(port) {
  return new Promise((resolve) => {
    const server = createServer()
    server.once('error', () => resolve(false))
    server.listen(port, '127.0.0.1', () => server.close(() => resolve(true)))
  })
}

/** `n8n import:<kind>` of one JSON document passed on stdin, through a temp file in the container. */
function n8nImport(kind, json) {
  const script = `umask 077; f=$(mktemp); cat > "$f" && n8n import:${kind} --input="$f"; rc=$?; rm "$f"; exit $rc`
  compose(['exec', '-T', 'n8n', 'sh', '-c', script], { input: json, capture: true })
}

function compose(args, { input, capture = false } = {}) {
  return execFileSync('docker', ['compose', ...args], {
    cwd: root,
    input,
    encoding: 'utf8',
    stdio: [input === undefined ? 'inherit' : 'pipe', capture ? 'pipe' : 'inherit', 'inherit'],
  })
}

/** The repo's Convex CLI, pointed at the local backend by ADMIN_ENV_FILE (never .env.local). */
function convex(args, { input } = {}) {
  execFileSync('pnpm', ['exec', 'convex', ...args, '--env-file', ADMIN_ENV_FILE], {
    cwd: root,
    input,
    stdio: [input === undefined ? 'inherit' : 'pipe', 'inherit', 'inherit'],
    // pnpm is a .cmd shim on Windows. No argument here holds a quote or a secret.
    shell: process.platform === 'win32',
    // CONVEX_DEPLOYMENT (a cloud dev deployment) would conflict with the self-hosted settings.
    env: { ...process.env, CONVEX_DEPLOYMENT: '' },
  })
}

/** 'up' once the app answers, 'exited' if its container stops first, 'timeout' otherwise. */
async function waitForWeb(url, timeoutMs) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(10_000) })
      if (res.status < 500) return 'up'
    } catch {
      // not listening yet
    }
    const running = compose(['ps', '--services', '--status', 'running'], { capture: true }).split(/\r?\n/)
    if (!running.includes('web')) return 'exited'
    process.stdout.write('.')
    await new Promise((resolve) => setTimeout(resolve, 10_000))
  }
  return 'timeout'
}

function readText(file) {
  const path = join(root, file)
  return existsSync(path) ? readFileSync(path, 'utf8') : undefined
}

/** Writes a gitignored file holding secrets, readable only by you where the OS supports it. */
function writeSecretFile(file, text) {
  const path = join(root, file)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text, { mode: 0o600 })
  chmodSync(path, 0o600)
}

function step(message) {
  console.log(`\n→ ${message}...`)
}

function fail(message) {
  console.error(`✗ ${message}`)
  process.exit(1)
}
