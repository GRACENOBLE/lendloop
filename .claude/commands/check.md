Run the full quality gate for the web app and its Convex backend. Report pass/fail for each step. Stop on the first critical failure.

```bash
cd web && pnpm lint
cd web && pnpm test          # components, hooks, utilities and Convex functions
cd web && pnpm build
cd web && npx tsc --noEmit -p convex   # typecheck Convex functions as Convex does
```

Show all output for failing steps. For each failure, identify the root cause and suggest a fix — but do not apply fixes without confirmation.

End with a summary table:

| Check | Status |
|---|---|
| pnpm lint | ✓ / ✗ |
| pnpm test | ✓ / ✗ |
| pnpm build | ✓ / ✗ |
| Convex typecheck | ✓ / ✗ |
