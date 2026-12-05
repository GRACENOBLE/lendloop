.PHONY: setup dev \
        dev-web dev-convex \
        test test-web test-e2e \
        build build-web \
        lint lint-web \
        tidy

# ── Setup ──────────────────────────────────────────────────────────────────────

setup:
ifeq ($(OS),Windows_NT)
	powershell -ExecutionPolicy Bypass -File scripts/setup.ps1
else
	bash scripts/setup.sh
endif

# ── Development ────────────────────────────────────────────────────────────────

dev:
ifeq ($(OS),Windows_NT)
	powershell -ExecutionPolicy Bypass -File scripts/dev.ps1
else
	bash scripts/dev.sh
endif

dev-web:
	cd web && pnpm dev

dev-convex:
	cd web && pnpm dev:convex

# ── Testing ────────────────────────────────────────────────────────────────────

test-web:
	cd web && pnpm test:run

test-e2e:
	cd web && pnpm test:e2e

test: test-web test-e2e

# ── Build ──────────────────────────────────────────────────────────────────────

build-web:
	cd web && pnpm build

build: build-web

# ── Utilities ──────────────────────────────────────────────────────────────────

lint-web:
	cd web && pnpm lint

lint: lint-web

tidy:
	cd web && pnpm install

# ── Deploy ─────────────────────────────────────────────────────────────────────

# Rebases `production` onto `main` and force-pushes (with lease) to trigger a
# deploy. Aborts if the working tree is dirty or the rebase conflicts; prompts
# for confirmation before pushing unless CONFIRM=yes is set.
deploy-prod:
ifeq ($(OS),Windows_NT)
	pwsh -ExecutionPolicy Bypass -File scripts/deploy-prod.ps1
else
	bash scripts/deploy-prod.sh
endif
