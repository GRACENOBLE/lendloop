// Rebases `production` onto origin/main and force-pushes it (with lease) to trigger a
// production deploy. Usage: pnpm deploy:prod (macOS, Linux and Windows).
//
// Aborts if the working tree is dirty. `production` starts from exactly what is on the remote,
// so stale local commits are never rebased onto main. The push uses --force-with-lease, never
// a bare --force: it fails instead of clobbering work if the remote `production` moved since
// the fetch. Asks before pushing unless CONFIRM=yes is set. On a rebase conflict it leaves the
// branch mid-rebase for you to resolve; otherwise it returns to the branch you started on.
import { spawnSync } from 'node:child_process'
import { createInterface } from 'node:readline/promises'

const REMOTE = 'origin'
const BASE_BRANCH = 'main'
const DEPLOY_BRANCH = 'production'

/** Runs git; returns trimmed stdout. Throws on a non-zero exit unless `allowFailure`. */
function git(args, { capture = false, allowFailure = false } = {}) {
  const result = spawnSync('git', args, { stdio: capture ? ['inherit', 'pipe', 'inherit'] : 'inherit', encoding: 'utf8' })
  if (result.error) throw result.error
  if (result.status !== 0 && !allowFailure) throw new Error(`git ${args.join(' ')} failed (exit ${result.status})`)
  return { ok: result.status === 0, out: (result.stdout ?? '').trim() }
}

const refExists = (ref) => git(['show-ref', '--verify', '--quiet', ref], { allowFailure: true }).ok

async function confirm(question) {
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  try {
    return /^(y|yes)$/i.test((await rl.question(question)).trim())
  } finally {
    rl.close()
  }
}

if (git(['status', '--porcelain'], { capture: true }).out) {
  console.error('Working tree is not clean. Commit, stash, or discard changes before deploying.')
  process.exit(1)
}

const originalBranch = git(['rev-parse', '--abbrev-ref', 'HEAD'], { capture: true }).out
let returnToOriginal = true

try {
  console.log(`Fetching from ${REMOTE}...`)
  git(['fetch', REMOTE])

  const deployBranchExists = refExists(`refs/remotes/${REMOTE}/${DEPLOY_BRANCH}`)
  if (deployBranchExists) {
    if (refExists(`refs/heads/${DEPLOY_BRANCH}`)) git(['checkout', '--quiet', DEPLOY_BRANCH])
    else git(['checkout', '--quiet', '-b', DEPLOY_BRANCH, `${REMOTE}/${DEPLOY_BRANCH}`])
    // Start from exactly what's on the remote, so stale local commits are never rebased onto main.
    git(['reset', '--hard', `${REMOTE}/${DEPLOY_BRANCH}`])
  } else {
    // First deployment: the remote branch doesn't exist yet.
    git(['checkout', '--quiet', '-b', DEPLOY_BRANCH, `${REMOTE}/${BASE_BRANCH}`])
  }

  console.log(`Rebasing ${DEPLOY_BRANCH} onto ${REMOTE}/${BASE_BRANCH}...`)
  if (!git(['rebase', `${REMOTE}/${BASE_BRANCH}`], { allowFailure: true }).ok) {
    returnToOriginal = false // leave the branch mid-rebase for you to resolve
    console.error(
      [
        'Rebase hit conflicts. Resolve them, then run:',
        '  git rebase --continue',
        `  git push --force-with-lease ${REMOTE} ${DEPLOY_BRANCH}`,
        'Or abort with: git rebase --abort',
      ].join('\n'),
    )
    process.exitCode = 1
  } else {
    console.log(`\nAbout to force-push (with lease) ${DEPLOY_BRANCH} to ${REMOTE}. This will trigger a production deploy.`)
    if (deployBranchExists) {
      const commits = git(['log', `${REMOTE}/${DEPLOY_BRANCH}..${DEPLOY_BRANCH}`, '--oneline'], { capture: true }).out
      console.log(commits || `No new commits — ${DEPLOY_BRANCH} already matches ${BASE_BRANCH}.`)
    } else {
      console.log(`Creating ${DEPLOY_BRANCH} on ${REMOTE} from ${BASE_BRANCH} (first deployment).`)
    }

    if (process.env.CONFIRM !== 'yes' && !(await confirm('Continue? [y/N] '))) {
      console.log('Aborted. No push was made.')
      process.exitCode = 1
    } else {
      git(['push', '--force-with-lease', REMOTE, DEPLOY_BRANCH])
      console.log(`Deployed: ${DEPLOY_BRANCH} pushed to ${REMOTE}.`)
    }
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
} finally {
  if (returnToOriginal) git(['checkout', '--quiet', originalBranch], { allowFailure: true })
}
