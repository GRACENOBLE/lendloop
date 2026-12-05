# Contributing to LendLoop

Thank you for your interest in contributing! This document covers how to report bugs, suggest features, and submit pull requests.

## Table of Contents

- [Code of Conduct](#code-of-conduct)
- [How Can I Contribute?](#how-can-i-contribute)
  - [Reporting Bugs](#reporting-bugs)
  - [Suggesting Features](#suggesting-features)
  - [Submitting Pull Requests](#submitting-pull-requests)
- [Development Setup](#development-setup)
- [Keeping Documentation Current](#keeping-documentation-current)
- [Style Guidelines](#style-guidelines)
- [Commit Messages](#commit-messages)

## Code of Conduct

This project follows the [Contributor Covenant Code of Conduct](CODE_OF_CONDUCT.md). By participating, you are expected to uphold it.

## How Can I Contribute?

### Reporting Bugs

Before submitting a bug report:

1. Search the [existing issues](../../issues) to see if it has already been reported.
2. Make sure you are running the latest version.

When opening a bug report, include:

- A clear, descriptive title
- Steps to reproduce the behavior
- What you expected to happen
- What actually happened (include error messages and stack traces)
- Your environment (OS, browser, Node version)

### Suggesting Features

Feature suggestions are welcome. Open an issue with:

- A clear title prefixed with `[Feature]`
- A description of the problem you are trying to solve
- An explanation of your proposed solution
- Any alternatives you have considered

### Submitting Pull Requests

1. **Fork** the repository and create your branch from `main`:

   ```bash
   git checkout -b feat/my-feature
   # or
   git checkout -b fix/my-bug
   ```

2. **Set up** the development environment following the [README](README.md#getting-started).

3. **Make your changes.** Keep them focused — one logical change per PR.

4. **Add or update tests** when changing behaviour. Convex functions are tested with `convex-test`, not database mocks.

5. **Verify** everything passes before opening the PR:

   ```bash
   cd web
   pnpm lint
   pnpm test    # includes Convex function tests
   pnpm build
   ```

6. **Open your pull request** against `main`. Fill in the PR template including:
   - What changed and why
   - Screenshots or recordings for UI changes
   - Related issue numbers (`Fixes #123`)

7. A maintainer will review your PR. Address any requested changes, then the PR will be merged.

## Development Setup

### Prerequisites

| Tool | Minimum version | Check |
|---|---|---|
| Node.js | 22 | `node --version` |
| pnpm | any | `pnpm --version` |

You also need a Firebase project. A Convex account is optional: `CONVEX_AGENT_MODE=anonymous pnpm dev:convex` runs a local deployment without one.

### First-time setup

Run the setup script once after cloning. It checks prerequisites, installs dependencies and copies `web/.env.example` to `web/.env.local`:

```bash
# macOS / Linux
./scripts/setup.sh

# Windows
./scripts/setup.ps1
```

Then connect Convex and tell it your Firebase project:

```bash
cd web
pnpm dev:convex                                        # log in and pick a project on first run
npx convex env set FIREBASE_PROJECT_ID <project-id>
```

### Starting the app

```bash
# macOS / Linux — starts Convex and Next.js in one terminal
./scripts/dev.sh

# Windows — opens a PowerShell window for each
./scripts/dev.ps1
```

Or start them individually from `web/`:

```bash
pnpm dev:convex   # Convex dev deployment
pnpm dev          # web → :3000
```

## Keeping Documentation Current

This project uses topic-based documentation in `web/docs/` to give AI coding agents accurate, up-to-date context. When your changes affect how the project works, update the relevant doc alongside your code — not in a separate PR.

### What to update

| If you change… | Update this doc |
|---|---|
| Convex schema, functions or auth | `web/docs/convex.md` |
| How the UI reads or writes data | `web/docs/data-fetching.md` |
| File uploads | `web/docs/storage.md` |
| Push notifications | `web/docs/fcm.md` |
| Sign-in, sessions or the proxy | `web/docs/auth.md` |
| tRPC routers or context | `web/docs/trpc.md` |
| App Router structure or route files | `web/docs/routing.md` |
| Tailwind or CSS conventions | `web/docs/styling.md` |
| Component patterns or TypeScript conventions | `web/docs/components.md` |
| Test setup or testing patterns | `web/docs/testing.md` |
| Data table component or TanStack Table usage | `web/docs/data-table.md` |

### How to update a doc

1. Edit the relevant file in `web/docs/`.
2. Update the `last_verified` date in the frontmatter to today's date.
3. Update the `sources` list if you added or removed source files.
4. If you introduce a new topic that isn't covered, create a new doc file and add it to `web/docs/_index.md`.

The `AGENTS.md` files at the root and in `web/` are entry points for AI agents — update them if you change project-level setup commands, tooling, or structure. Record significant technology decisions as an ADR in `docs/adr/`.

## Style Guidelines

### TypeScript/React (web)

- All new files should be TypeScript (`.ts` / `.tsx`), not JavaScript.
- Follow the existing ESLint configuration.
- Prefer server components by default; use client components only when interactivity is required.
- Co-locate component-specific styles with the component.

### Convex

- Validate every function's `args` and decide its auth up front, using the helpers in `web/convex/lib/auth.ts`.
- Query through indexes declared in `schema.ts`.
- Put third-party API calls in actions, never in queries or mutations.
- Commit `web/convex/_generated/` changes together with the change that produced them.

### General

- Keep pull requests small and reviewable — avoid mixing unrelated changes.
- Write meaningful variable and function names; avoid comments that just restate the code.
- Do not commit `.env` files or secrets.

## Commit Messages

Use the [Conventional Commits](https://www.conventionalcommits.org/) format. The scope is **required**:

```
<type>(<scope>): <short description>

[optional body]

[optional footer]
```

| Type       | When to use                                      |
|------------|--------------------------------------------------|
| `feat`     | A new feature                                    |
| `fix`      | A bug fix                                        |
| `docs`     | Documentation changes only                       |
| `refactor` | Code change that neither fixes a bug nor adds a feature |
| `test`     | Adding or updating tests                         |
| `chore`    | Build process, tooling, or dependency updates    |

| Scope     | Use for                                                   |
|-----------|-----------------------------------------------------------|
| `web`     | Anything under `web/`, including Convex functions         |
| `repo`    | Root-level files: scripts, CI, docs, agent config         |

Write the description in lowercase imperative mood ("add", not "added"), with no trailing period.

Commit each logical change on its own as you finish it. Don't batch unrelated changes into one commit.

Examples:

```
feat(web): add loan request mutation
fix(web): correct layout shift on small viewports
chore(repo): run Convex alongside Next.js in dev
docs(repo): add environment variable table to README
```
