---
topic: url-state
last_verified: 2026-12-06
sources:
  - app/providers.tsx
  - features/lending/components/ToolBoard.tsx
  - features/lending/components/PublicToolFeed.tsx
  - features/lending/components/ToolSearch.tsx
  - features/lending/components/HeaderToolSearch.tsx
  - features/lending/components/ToolSearchCombobox.tsx
  - features/lending/components/CategoryFilter.tsx
  - features/lending/hooks/useToolFilters.ts
  - features/lending/hooks/useBookmarkAfterSignIn.ts
  - app/page.tsx
  - app/(dashboard)/tools/page.tsx
---

# URL Search-Param State (nuqs)

[nuqs](https://nuqs.47ng.com) synchronises React state with URL search params. It replaces manual `useSearchParams` + `router.push` wiring and works with Next.js App Router out of the box.

## Adapter

`NuqsAdapter` is already mounted as the outermost provider in `app/providers.tsx`. No extra setup is needed.

## Basic usage

```tsx
'use client'
import { useQueryState, parseAsInteger } from 'nuqs'

export function PageSizeSelector() {
  const [pageSize, setPageSize] = useQueryState('pageSize', parseAsInteger.withDefault(20))

  return (
    <select value={pageSize} onChange={e => setPageSize(Number(e.target.value))}>
      <option value={10}>10</option>
      <option value={20}>20</option>
      <option value={50}>50</option>
    </select>
  )
}
```

The URL becomes `?pageSize=50`; removing the param resets to the default.

## In this project: tool categories and search

`features/lending/hooks/useToolFilters.ts` keeps the tool list's categories in `?category=` and its search in `?q=`, on `/` and on `/tools`:

```tsx
import { parseAsArrayOf, parseAsString, parseAsStringLiteral, useQueryStates } from 'nuqs'
import { CATEGORIES } from '../labels'

const [{ category, q }, setFilters] = useQueryStates({
  // Comma-separated (?category=garden,kitchen); unknown values are dropped.
  category: parseAsArrayOf(parseAsStringLiteral(CATEGORIES)).withDefault([]),
  q: parseAsString.withDefault(''),
})
```

It returns:

- `categories`: in the category list's order, so the URL is the same whatever order they were ticked.
- `category`: the one picked, or `null` when none or several are picked.
- `filterCount`: `categories.length`, which the filter button's badge shows.
- `search`, `args`, `setCategory`, `toggleCategory`, `clearCategories` and `setSearch`.

`search` is `q` trimmed, and `setSearch('  ')` removes `?q=`. `setCategory(c)` picks just `c` (for the home page's single-choice list); `setCategory(null)`, `clearCategories()` and toggling the last one off all remove `?category=`. `args` holds only the filters that are set, ready for `tools.listPublic` / `tools.list`:

```tsx
const { categories, args, toggleCategory } = useToolFilters()
const tools = useSignedInQuery(api.tools.list, args)   // ToolBoard: { categories?: [...], search? }
const tools = useQuery(api.tools.listPublic, args)     // PublicToolFeed
```

- `parseAsStringLiteral(CATEGORIES)` inside `parseAsArrayOf` narrows each value to `ToolCategory`, so the list can be passed straight to the Convex queries' `categories` arg. An old single-value link (`?category=garden`) reads as one category.
- `ToolSearch` (the hero's search box) and `ToolSearchCombobox` (the signed-in top bar's, in `HeaderToolSearch`) hold the typed text in local state and write `?q=` only on submit; the combobox's suggestions never touch the URL. When `?q=` changes elsewhere ("Clear search"), they adopt the new value.
- Every component reading these hooks needs a `<Suspense>` boundary: `app/page.tsx` wraps `PublicToolFeed`, `hero.tsx` wraps `ToolSearch`, `app/(dashboard)/layout.tsx` wraps `HeaderToolSearch`, and `app/(dashboard)/tools/page.tsx` wraps `ToolBoard`. `HeaderToolSearch` writes `?q=` and `?category=` only on `/tools`; elsewhere it navigates to `/tools?q=` or `/tools?category=`.
- The filters survive sign-in: `/tools?category=garden` redirects to `/login?redirect_url=/tools?category=garden` and back (see [auth.md](auth.md#redirect-back-after-sign-in)).
- Tests render with `withNuqsTestingAdapter({ searchParams, onUrlUpdate })` from `nuqs/adapters/testing` and assert `onUrlUpdate`'s `queryString`.

## In this project: bookmark after sign-in

`?bookmark=1` on `/tools/<id>` asks the page to bookmark the tool once the visitor is signed in (see [lending.md](lending.md#bookmarks)). `useBookmarkAfterSignIn` reads it with `useQueryState('bookmark', parseAsStringLiteral(['1']))`. `parseAsBoolean` would not do here: it only accepts `true`. After bookmarking it clears the parameter with `{ history: 'replace' }`. `ToolDetailView` renders inside the dashboard layout, which is already client-rendered under `NuqsAdapter`.

## Multiple params at once

```tsx
'use client'
import { useQueryStates, parseAsString, parseAsInteger } from 'nuqs'

const [{ q, page }, setSearch] = useQueryStates({
  q: parseAsString.withDefault(''),
  page: parseAsInteger.withDefault(1),
})

// Merge-update (only touches specified keys):
setSearch({ page: 2 })

// Full replace:
setSearch({ q: 'hello', page: 1 })
```

## Built-in parsers

| Parser | URL value | JS value |
|---|---|---|
| `parseAsString` | `?q=hello` | `'hello'` |
| `parseAsInteger` | `?page=2` | `2` |
| `parseAsBoolean` | `?open=true` | `true` |
| `parseAsFloat` | `?price=9.99` | `9.99` |
| `parseAsIsoDateTime` | `?date=2026-06-27T...` | `Date` |
| `parseAsArrayOf(parseAsString)` | `?tags=a&tags=b` | `['a', 'b']` |
| `parseAsJson(zodSchema.parse)` | `?filter=%7B...%7D` | parsed object |

## Server Component access

Server Components receive search params as a prop — no hook needed:

```tsx
// app/search/page.tsx
export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>
}) {
  const { q = '', page = '1' } = await searchParams
  // pass to server action / tRPC caller
}
```

Use `createSearchParamsCache` from nuqs/server to parse and validate in one step:

```tsx
import { createSearchParamsCache, parseAsString, parseAsInteger } from 'nuqs/server'

export const searchParamsCache = createSearchParamsCache({
  q: parseAsString.withDefault(''),
  page: parseAsInteger.withDefault(1),
})

export default async function SearchPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { q, page } = searchParamsCache.parse(await searchParams)
  // ...
}
```

## When to use nuqs vs. plain `useSearchParams`

| Scenario | Use |
|---|---|
| Syncing filter/sort/pagination UI with the URL | `useQueryState` / `useQueryStates` |
| Reading params in a Server Component | `searchParams` prop (or `createSearchParamsCache`) |
| One-off read-only access in a Client Component | `useSearchParams()` (Next.js built-in) |
| Programmatic navigation without state binding | `router.push` / `router.replace` |

Prefer nuqs whenever a Client Component both reads and writes a search param — it handles serialisation, defaults, and shallow routing automatically.
