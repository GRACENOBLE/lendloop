#!/usr/bin/env bash
# dev.sh — start all services in parallel in a single terminal
# Usage: ./scripts/dev.sh
# Press Ctrl+C to stop everything.

set -euo pipefail

BLUE='\033[1;34m'
YELLOW='\033[1;33m'
RESET='\033[0m'

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# Kill all background jobs when the script exits (Ctrl+C or error)
trap 'echo ""; echo "Stopping all services..."; kill $(jobs -p) 2>/dev/null; wait' EXIT

# ── Convex (pushes convex/ on save, regenerates types) ─────────────────────────
echo -e "${BLUE}[convex]   Starting Convex dev deployment...${RESET}"
(cd "$SCRIPT_DIR/web" && pnpm dev:convex) &

# ── Web (Next.js) ─────────────────────────────────────────────────────────────
echo -e "${YELLOW}[web]      Starting Next.js dev server on :3000...${RESET}"
(cd "$SCRIPT_DIR/web" && pnpm dev) &

# Block until Ctrl+C triggers the trap above
wait
