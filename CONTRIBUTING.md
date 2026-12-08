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

1. **Fork** the repository and create your branch from an up-to-date `main`:

   ```bash
   git fetch origin
   git switch main && git merge --ff-only origin/main
   git checkout -b feat/my-feature
   # or
   git checkout -b fix/my-bug
   ```

2. **Set up** the development environment following the [README](README.md#run-it-locally).

3. **Make your changes.** Keep them focused — one logical change per PR.

4. **Add or update tests** when changing behaviour. Convex functions are tested with `convex-test`, not database mocks.

5. **Verify** everything passes before opening the PR:

   ```bash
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

You also need access to the Clerk application. A Convex account is optional: `CONVEX_AGENT_MODE=anonymous pnpm dev:convex` runs a local deployment without one.

### First-time setup

To run the whole stack in Docker instead (self-hosted Convex, n8n with the email workflows, a mail catcher and the web app), run `pnpm bootstrap:docker` and skip the rest of this section and [Starting the app](#starting-the-app): the stack already serves the app on port 3000, so `pnpm dev:all` would clash with it. See the README's [Run it locally](README.md#run-it-locally) for the Docker commands.

Otherwise, run the setup script once after cloning. It checks Node, installs dependencies and copies `.env.example` to `.env.local`:

```bash
pnpm bootstrap
```

Then link Clerk, and connect Convex and tell it which Clerk instance to trust:

```bash
pnpm dlx clerk@latest auth login
pnpm dlx clerk@latest link && pnpm dlx clerk@latest env pull   # Clerk keys → .env.local
npx convex dev --once                                          # log in and pick a project (push fails until the next line)
npx convex env set CLERK_JWT_ISSUER_DOMAIN <clerk-frontend-api-url>
```

### Starting the app

```bash
pnpm dev:all      # starts Convex and Next.js in one terminal
```

Or start them individually:

```bash
pnpm dev:convex   # Convex dev deployment
pnpm dev          # web → :3000
```

## Keeping Documentation Current

This project uses topic-based documentation in `docs/` to give AI coding agents accurate, up-to-date context. When your changes affect how the project works, update the relevant doc alongside your code — not in a separate PR.

### What to update

| If you change… | Update this doc |
|---|---|
| Convex schema, functions or auth | `docs/convex.md` |
| How the UI reads or writes data | `docs/data-fetching.md` |
| File uploads | `docs/storage.md` |
| Push notifications | `docs/fcm.md` |
| Sign-in, sessions or the proxy | `docs/auth.md` |
| tRPC routers or context | `docs/trpc.md` |
| App Router structure or route files | `docs/routing.md` |
| Tailwind or CSS conventions | `docs/styling.md` |
| Component patterns or TypeScript conventions | `docs/components.md` |
| Test setup or testing patterns | `docs/testing.md` |
| Data table component or TanStack Table usage | `docs/data-table.md` |

### How to update a doc

1. Edit the relevant file in `docs/`.
2. Update the `last_verified` date in the frontmatter to today's date.
3. Update the `sources` list if you added or removed source files.
4. If you introduce a new topic that isn't covered, create a new doc file and add it to `docs/_index.md`.

`AGENTS.md` is the entry point for AI agents — update it if you change project-level setup commands, tooling, or structure. Record significant technology decisions as an ADR in `docs/adr/`.

## Style Guidelines

### TypeScript/React (web)

- All new files should be TypeScript (`.ts` / `.tsx`), not JavaScript.
- Follow the existing ESLint configuration.
- Prefer server components by default; use client components only when interactivity is required.
- Co-locate component-specific styles with the component.

### Convex

- Validate every function's `args` and decide its auth up front, using the helpers in `convex/lib/auth.ts`.
- Query through indexes declared in `schema.ts`.
- Put third-party API calls in actions, never in queries or mutations.
- Commit `convex/_generated/` changes together with the change that produced them.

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
| `web`     | Next.js app: `app/`, `components/`, `features/`, `lib/`, `server/`, … |
| `convex`  | Convex backend: `convex/`                                 |
| `repo`    | Tooling, CI, docs, config, scripts, agent config          |

Write the description in lowercase imperative mood ("add", not "added"), with no trailing period.

Commit each logical change on its own as you finish it. Don't batch unrelated changes into one commit.

Examples:

```
feat(convex): add loan request mutation
fix(web): correct layout shift on small viewports
chore(repo): run Convex alongside Next.js in dev
docs(repo): add environment variable table to README
```
