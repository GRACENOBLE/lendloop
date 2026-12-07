---
topic: lending
last_verified: 2026-12-08
sources:
  - convex/schema.ts
  - convex/lib/lending.ts
  - convex/lib/automation.ts
  - convex/lib/permissions.ts
  - convex/tools.ts
  - convex/loans.ts
  - convex/automation.ts
  - convex/bookmarks.ts
  - convex/admin.ts
  - convex/users.ts
  - convex/files.ts
  - convex/crons.ts
  - convex/seed.ts
  - convex/seedImages.ts
  - convex/demo.ts
  - convex/demoCatalog.ts
  - convex/lib/images.ts
  - proxy.ts
  - app/page.tsx
  - app/(auth)/login/page.tsx
  - app/(auth)/register/page.tsx
  - features/auth/redirects.ts
  - features/auth/server.ts
  - app/(dashboard)/layout.tsx
  - app/(dashboard)/tools/page.tsx
  - app/(dashboard)/tools/[toolId]/page.tsx
  - app/(dashboard)/tools/[toolId]/error.tsx
  - app/(dashboard)/listings/page.tsx
  - app/(dashboard)/listings/new/page.tsx
  - app/(dashboard)/listings/[toolId]/edit/page.tsx
  - app/(dashboard)/listings/[toolId]/edit/error.tsx
  - app/(dashboard)/admin/loans/page.tsx
  - app/(dashboard)/requests/page.tsx
  - app/(dashboard)/incoming/page.tsx
  - app/(dashboard)/bookmarks/page.tsx
  - components/home/hero.tsx
  - components/home/quick-links.tsx
  - components/layout/header.tsx
  - components/layout/HeaderBar.tsx
  - lib/useScrolled.ts
  - components/layout/AppSidebar.tsx
  - components/layout/HeaderCrumbs.tsx
  - features/lending/components/HeaderToolSearch.tsx
  - features/lending/components/ToolSearchCombobox.tsx
  - components/ui/combobox.tsx
  - lib/useDebouncedValue.ts
  - features/lending/components/CategoryFilter.tsx
  - features/lending/labels.ts
  - features/lending/dates.ts
  - features/lending/ids.ts
  - features/lending/errors.ts
  - features/lending/photo.ts
  - features/lending/bookmarks.ts
  - features/lending/automation.ts
  - features/lending/hooks/useSignedInQuery.ts
  - features/lending/hooks/useToolPages.ts
  - features/lending/components/LoadMoreButton.tsx
  - features/lending/hooks/useToolFilters.ts
  - features/lending/hooks/useBookmarkAfterSignIn.ts
  - features/lending/components/
  - features/admin/components/AdminLoans.tsx
  - lib/useUpload.ts
  - next.config.ts
  - e2e/lending.spec.ts
---

# Tool-lending board

Neighbors list tools they own; other signed-in neighbors ask to borrow them for a date range; the owner approves, declines, and later marks the loan returned.

## Domain

### Tables (`convex/schema.ts`)

| Table | Fields | Indexes |
|---|---|---|
| `tools` | `ownerId` (`users`), `name`, `category`, `condition`, `description`, `imageId?` (`_storage`) | `by_owner`, `by_category`, `by_image` (one listing per photo; used by the orphan sweep); search index `search_name` (`name`, filter on `category`) |
| `loans` | `toolId`, `ownerId` (denormalized from the tool), `borrowerId`, `startDate`, `endDate` (`YYYY-MM-DD`), `status`, `decidedAt?`, `returnedAt?` | `by_tool_and_status`, `by_borrower`, `by_owner`, `by_status_and_end_date` (overdue loans, for the n8n reminders) |
| `bookmarks` | `userId`, `toolId`; at most one per user and tool | `by_user` (a user's bookmarks in the order made), `by_user_and_tool`, `by_tool` (clears a removed tool's bookmarks) |
| `automationActivity` | what n8n did for a loan (notification or daily reminder, `sent` / `failed`); see [automation.md](automation.md#automationactivity-and-idempotency) | `by_key`, `by_loan_and_at` |

Validators exported from `schema.ts` and reused by functions and the UI types:

| Validator | Values |
|---|---|
| `toolCategory` | `power_tools`, `hand_tools`, `garden`, `kitchen`, `camping`, `cleaning`, `other` |
| `toolCondition` | `like_new`, `good`, `fair`, `worn` |
| `loanStatus` | `pending`, `approved`, `declined`, `returned` |

A `loans` row is a borrow request; it is a loan once approved. `ownerId` is copied onto the loan so `loans.incoming` reads through one index (`by_owner`).

### Status flow

```
pending ──approve──▶ approved ──markReturned──▶ returned
   └────decline────▶ declined
```

Only the tool's owner (`loan.ownerId === caller`) can approve, decline or mark returned. Each action requires the expected current status (`ownedLoan` in `convex/loans.ts`), otherwise `conflict`. Approving one request does not change other pending requests on the same tool.

Every status a loan reaches is announced by email through n8n (on deployments where `N8N_LOAN_EVENTS_URL` and `N8N_WEBHOOK_SECRET` are set; elsewhere each event is recorded as a failed notification at once, so the request lists show "Couldn't notify …"). The mutation snapshots a loan event and schedules its delivery (`scheduleLoanEvent` in `convex/lib/automation.ts`), so nothing is sent if the mutation throws:

| Mutation | Event | Emailed to |
|---|---|---|
| `loans.request` | `pending` | owner |
| `loans.approve` / `decline` / `markReturned` | `approved` / `declined` / `returned` | borrower |
| `tools.remove` | `declined`, for each pending request it declines | each borrower |

Delivery, retries and the write-back are in [automation.md](automation.md). Approved loans past their `endDate` also get a daily reminder email from n8n.

### Availability (`toolAvailability` in `convex/lib/lending.ts`)

A tool is `on_loan` while any of its loans has status `approved` (one `by_tool_and_status` lookup); otherwise `available`. Dates do not affect availability. `loans.approve` throws `conflict` if the tool is already on loan. Borrowers can still request a tool that is on loan (for later dates).

### Request rules (`loans.request`)

- Caller must be signed in (`upsertCurrentUser` → `unauthorized`).
- Tool must exist (`not_found`); caller must not own it (`forbidden`).
- One pending request per borrower per tool (`conflict`). Several borrowers can have pending requests on the same tool.
- Dates (`validateLoanDates` → `invalid_argument`):
  - both are real `YYYY-MM-DD` dates (`parseIsoDate` rejects rollovers like `2027-02-30`);
  - `endDate >= startDate`;
  - at most `MAX_LOAN_DAYS` (30) days, counting start and end day (`end - start + 1 <= 30`);
  - `startDate` is no earlier than **yesterday in UTC**, so a borrower whose local date is behind UTC can still ask for "today".

The client mirrors these in `validateLoanRange` (`features/lending/dates.ts`), but with `startDate >= the browser's local today`. The local date is never earlier than yesterday UTC, so anything that passes the client passes the server. `MAX_LOAN_DAYS` and `parseIsoDate` are imported from `convex/lib/lending.ts`, not duplicated.

### Listing rules (`tools.create`, `tools.update`, `tools.remove`)

Create:

- Caller must be signed in; the owner is the caller.
- `name` (1–80 chars) and `description` (1–280 chars) are trimmed, then length-checked (`invalid_argument`).
- `imageId`, when given, must exist in `_storage` (`invalid_argument`, `image not found`) and must not be used by another listing, whoever owns it, the caller's own other listings included (`invalid_argument`, `image is already in use`). Both checks are `requireImage` in `convex/tools.ts`.

Edit (`tools.update({ toolId, name, category, condition, description, imageId? })`):

- Owner only (`canEditTool` in `convex/lib/permissions.ts`). Admins can't edit other people's listings (`forbidden`, `only the owner can edit this listing`).
- Same trimming and length checks as `create`.
- `imageId`: left out keeps the photo, `null` removes it, a storage id replaces it. A replacement goes through `requireImage` (must exist, not used by another listing). Passing the tool's current `imageId` is not a change: it is accepted and not checked. A replaced or removed photo is deleted from storage once no other listing uses it (`releaseImage`: listings made before the one-listing-per-photo check may share one); on a rejected update both photos stay.

Remove (`tools.remove({ toolId })`):

- The owner or any admin (`canRemoveTool`); anyone else gets `forbidden`.
- The owner can't remove a tool while it is on loan (`conflict`, `this tool is on loan; mark it returned first`). An admin can.
- Side effects (`deleteListing` in `convex/tools.ts`, shared with `demo:unseed`): the tool's bookmarks are deleted (`by_tool`), its pending requests are declined (`decidedAt` set, and a `declined` loan event naming the tool is scheduled for each, so n8n emails each borrower), and its photo is deleted from storage after the tool, unless another listing still uses it (`releaseImage`). Approved, returned and declined loans stay as history; `myRequests` and `incoming` skip them, and `admin.allLoans` shows them with `toolName: null`.

Who may do what is decided on the server only. The UI reads `canEdit` / `canRemove` from `tools.get` and never checks roles (see [convex.md](convex.md#roles-and-permissions)).

`ListingForm` checks the same limits with a zod schema (`NAME_MAX`, `DESCRIPTION_MAX` are repeated there).

## Public vs signed-in data

| Query | Auth | Returns |
|---|---|---|
| `tools.listPublic({ categories?, search?, limit? })` | none | `PublicTool[]`: `_id`, `name`, `category`, `imageUrl` only. Available tools only; returns at most `limit` (default 60), reading past tools on loan until it has that many or runs out, so a shorter list means there are no more |
| `tools.publicCategoryCounts` | none | `CategoryCounts`: `{ total, byCategory }`, available tools per category (every category present, `0` when empty), counted within the newest 500 tools. Counts only |
| `tools.list({ categories?, search?, limit? })` | signed in; `[]` when signed out | `ToolSummary[]`: adds `condition`, `description`, `availability`, `isMine`. All tools, at most `limit` (default 100) |
| `tools.suggest({ search, categories? })` | signed in; `[]` when signed out or the search is blank | `PublicTool[]`: the best 6 name matches, on loan or not, for the top bar's typeahead. The search index matches the last word as a prefix, so "cordless dri" finds "Cordless drill" |
| `tools.suggestPublic({ search, categories? })` | none; `[]` for a blank search | `PublicTool[]`: the best 6 name matches among available tools (on loan ones skipped, like `listPublic`, reading on until it has six or the matches run out), for the home page's typeahead |
| `tools.get({ toolId })` | signed in; `null` when signed out or missing | `ToolDetail`: adds `ownerName`, `ownerTrusted`, `myPendingRequest`, `canEdit` (`canEditTool`: owner) and `canRemove` (`canRemoveTool`: owner or admin). Both flags are `false` for a caller with no `users` row |
| `tools.myListings` | signed in; `[]` otherwise | `MyListing[]`: the caller's tools plus `pendingRequestCount` |
| `loans.myRequests` | signed in; `[]` otherwise | `MyRequest[]`: caller's requests as borrower, newest first, with tool name/category/photo, `ownerName`, `ownerTrusted` and `lastAutomation` |
| `loans.incoming` | signed in; `[]` otherwise | `IncomingRequest[]`: requests on the caller's tools, newest first, with `borrowerName` and `lastAutomation` |
| `bookmarks.myBookmarkIds` | signed in; `[]` otherwise | `Id<'tools'>[]`: the tools the caller bookmarked (at most 500), for the bookmark buttons |
| `bookmarks.myBookmarks` | signed in; `[]` otherwise | `ToolSummary[]`: the caller's bookmarked tools, most recently bookmarked first; deleted tools skipped |
| `admin.allLoans({ paginationOpts })` | admin (`requireAdmin`); throws `unauthorized` / `forbidden` otherwise | `PaginationResult<AdminLoan>`: every loan and request, newest first, with `toolName` (`null` once the tool is removed), `ownerName`, `ownerTrusted`, `borrowerName` |

Both lists order newest first, and take whole numbers for `limit`, from 1 to 500 (`MAX_LIMIT`): a smaller or larger one is raised or cut to fit, a fraction rounded down, and `NaN` counts as none. They are not cursor-paginated: "Load more" (see [`useToolPages`](#usetoolpages-featureslendinghooksusetoolpagests)) asks again with a larger `limit`, so a category merge or a search works as for the first page, and nothing new is missed or shown twice when tools are added between clicks. With a non-blank `search` (trimmed, cut to 100 characters) they read the `search_name` full-text index instead, best name matches first; a blank search is ignored. `categories` keeps tools in any of the listed categories; missing or empty means all, and repeats are ignored. One category reads `by_category` (or filters the search index). Several read once per category, at most a handful, and merge: newest first, or with a search, each category's next-best match in turn, since search scores can't be compared across queries. Every list reads lazily (`findTools` is an async iterable; `firstTools` stops once it has enough), so the public lists skip any number of tools on loan without a fixed scan window.

`listPublic` never returns owner details (no `ownerId`, no owner name), nor condition or description. Public queries can be called directly by any client with the deployment URL, so the return shape is the privacy boundary, not the UI. Who lends what is visible only to signed-in users.

`myRequests` and `incoming` skip loans whose tool was deleted. `userName` returns `'Former neighbor'` for a deleted user.

`lastAutomation` (`LoanAutomation | null`, from `latestAutomation` in `convex/lib/automation.ts`) is the loan's newest `automationActivity` row: `{ kind, status, at, recipient }`, where `recipient` is `'owner'` only for the new-request notification. `null` until n8n has acted on the loan.

The interfaces (`PublicTool`, `CategoryCounts`, `ToolSummary`, `ToolDetail`, `MyListing`, `MyRequest`, `IncomingRequest`, `LoanAutomation`, `AdminLoan`) and types (`ToolCategory`, `ToolCondition`, `LoanStatus`) are exported from `convex/tools.ts` / `convex/loans.ts` / `convex/admin.ts` and imported by the UI.

## Routes and views

| Route | File | Component (`features/lending/components/`) | Convex functions |
|---|---|---|---|
| `/` (public) | `app/page.tsx` | `PublicToolFeed` (in `<Suspense>`), `ToolSearchCombobox size="lg"` in the hero | `tools.listPublic`, `tools.publicCategoryCounts`, `tools.suggestPublic` |
| `/tools` | `app/(dashboard)/tools/page.tsx` | `ToolBoard` (in `<Suspense>`) | `tools.list` |
| `/tools/[toolId]` | `app/(dashboard)/tools/[toolId]/page.tsx` | `ToolDetailView` → `BorrowForm`, `BookmarkButton`, `RemoveListingButton` | `tools.get`, `loans.request`, `bookmarks.add` (after sign-in), `tools.remove` |
| `/listings` | `app/(dashboard)/listings/page.tsx` | `MyListings` | `tools.myListings` |
| `/listings/new` | `app/(dashboard)/listings/new/page.tsx` | `NewListingForm` → `ListingForm` | `tools.create`, `files.generateUploadUrl`, `files.getUrl` (via `useUpload`) |
| `/listings/[toolId]/edit` | `app/(dashboard)/listings/[toolId]/edit/page.tsx` | `EditListing` → `ListingForm` | `tools.get`, `tools.update`, `files.generateUploadUrl`, `files.getUrl` (via `useUpload`) |
| `/requests` | `app/(dashboard)/requests/page.tsx` | `MyRequests` | `loans.myRequests` |
| `/incoming` | `app/(dashboard)/incoming/page.tsx` | `IncomingRequests` | `loans.incoming`, `loans.approve`, `loans.decline`, `loans.markReturned` |
| `/bookmarks` | `app/(dashboard)/bookmarks/page.tsx` | `MyBookmarks` | `bookmarks.myBookmarks` (and `BookmarkButton`'s) |
| `/admin/loans` | `app/(dashboard)/admin/loans/page.tsx` | `AdminLoans` (`features/admin/components/`) | `users.me`, `admin.allLoans`, `admin.setTrustedLender` |

- Every `(dashboard)` page is a Server Component that calls `currentUser()` and `redirect('/login')` if null, then renders a Client Component that reads Convex. None checks roles; `/admin/loans` leaves that to `AdminLoans` and `admin.allLoans`.
- The `(dashboard)` layout's top bar (`app/(dashboard)/layout.tsx`), on every signed-in page, is a three-column grid: the sidebar toggle, `HeaderToolSearch` (in `<Suspense>`) centered in the card (`md:grid-cols-[1fr_minmax(0,36rem)_1fr]`; on phones it takes the space left over), and a "List a tool" button to `/listings/new`, pinned to the last column (`col-start-3`) so it stays at the right edge on pages where the search renders nothing. `HeaderToolSearch` pairs `ToolSearchCombobox` with `CategoryFilter`. `ToolSearchCombobox` is shadcn's Combobox (`components/ui/combobox.tsx`, on Base UI's `Combobox`), muted with a search icon. As you type it lists up to six tools from `tools.suggest`, or `tools.suggestPublic` (available tools only) when signed out (asked 150ms after typing pauses, once `useConvexAuth` has settled, via `useDebouncedValue`; within the board's picked categories; the last results stay up while the next load), each a row with a thumbnail, name and category that opens `/tools/<id>`, then a "Search for “…”" row that searches the board. Enter with no row highlighted searches the board too, and so does Enter in a blank box. Escape or a click outside closes the list but keeps the text: only typing changes the box (`onInputValueChange` with reason `input-change`), since Base UI empties it as the list closes (`input-clear`). On `/tools` the search and filter write `?q=` and `?category=` in place, each keeping the other. On `/incoming` and under `/admin` (`CRUMB_PAGES` in `components/layout/HeaderCrumbs.tsx`) the search and filter hide, and a shadcn breadcrumb sits beside the toggle instead: the sidebar group as plain text, then the page ("Lending › Incoming requests", "Admin › All loans", from `navItems` and `groupLabels`). On any other page a search pushes `/tools?q=<query>` (or `/tools` when empty), and ticking a category pushes `/tools?category=<it>`; the layout stays mounted, so the menu stays open on the board for more picks.
- `CategoryFilter` (`features/lending/components/CategoryFilter.tsx`) is a filter-icon button (`FilterHorizontalIcon`) that opens a `DropdownMenu` of `DropdownMenuCheckboxItem`s, one per category with its icon. Ticking calls `onToggle` and keeps the menu open (`onSelect` prevents the default close), and "Clear filters" is disabled when nothing is picked. A badge on the button counts the picks (`data-testid="filter-count"`, hidden from screen readers); the button's label says it instead ("Filter by category, 2 selected"). The board (`/tools`) has no visible title or description; its `h1` ("Tools") is `sr-only`.
- Layout of `/`: a muted search panel, rounded and inset 0.5rem from the page's sides and top (`hero.tsx`: tagline, `ToolSearchCombobox` with `size="lg"`: the dashboard's search as a big white box with a Search button, inset 6px all round (`has-[>button]:mr-0` cancels shadcn's pull-out margin), placeholder "What do you need to borrow?"; signed out, it suggests available tools, each opening its page, which sends the visitor to `/login?redirect_url=/tools/<id>` first (proxy.ts), and Search, Enter or the last row filter the feed with `?q=` (no `onSearch`: it writes the URL itself); over a changing pattern of blaze orange tool icons with a patch that follows the mouse (`GlyphField` with `tools`)), then `PublicToolFeed`: `CategoryNav` with available counts in a left sidebar from `lg` (a scrolling chip row below that), and beside it `QuickLinks` (a How it works button that opens the `HowItWorks` dialog, then links to Lend a tool, My requests and Saved items), a heading ("Available now", the category name, or "Results for “…”" with a "Clear search" button) and a two-column-on-phones photo grid (`ToolGrid dense`). The header is a panel 0.5rem from the top, rounded like the tool cards (`rounded-xl`) and as wide as the page's content: see-through over the hero at the top of the page, filled `bg-muted` once the page scrolls, so it floats over the feed (`HeaderBar`, `lib/useScrolled.ts`). In its middle, once the hero's search has scrolled up behind it, the same search appears, white on the muted header (`HeaderSearch`, from `md` up; both show the same `?q=`). It (`NavAuth`) has "Sign in" and a black "Lend a tool" button to `/listings/new` when signed out, and a "Go to the board" button to `/tools` and the avatar menu when signed in.
- The signed-in pages (`/tools`, `/listings`, `/listings/new`, `/listings/[toolId]/edit`, `/requests`, `/incoming`, `/bookmarks`, `/admin/loans`) show no visible title or description: each starts with an `sr-only` `<h1>` for screen readers, then its content. Listing a tool is the top bar's "List a tool" button, from every page. The pages that can show an `EmptyState` (`/tools`, `/listings`, `/listings/[toolId]/edit`, `/requests`, `/incoming`, `/bookmarks`, `/admin/loans`) pass `fill` to `PageContainer`, which makes the page a flex column as tall as the space under the top bar (`flex flex-1 flex-col`). `EmptyState` is `flex-1` with its contents centered (`justify-center`), so its dashed box fills the rest of the page. With `fill` the bottom padding is `pb-4`, the same as the sides (`px-4`), so the box sits evenly; without it, it is `pb-8 sm:pb-10`. In a normal block, like the home page feed, `flex-1` has no effect and the box keeps its own height. The request pages (`/requests`, `/incoming`, `/admin/loans`) use `max-w-none` like the grid pages, so the empty state spans the card; `RequestList` and its skeleton cap themselves at `max-w-4xl`, centered.
- `PublicToolFeed` and `ToolBoard` show five rows of the grid at first, and a centred "Load more" (`LoadMoreButton`, outline; "Loading…" and disabled while more load) under it while more tools match; each click adds five rows. See [`useToolPages`](#usetoolpages-featureslendinghooksusetoolpagests).
- `ToolBoard` on `/tools` is the grid alone: no category list and no search box. It reads the `?category=` and `?q=` the top bar writes. Its empty states name the picked categories ("No garden or kitchen tools yet.", via `Intl.ListFormat` disjunction), with "Clear filters" or "Clear search".
- Category and search: `useToolFilters` (`features/lending/hooks/`) keeps both in the URL: `?category=`, comma-separated, any number (nuqs `parseAsArrayOf(parseAsStringLiteral(CATEGORIES))`; unknown values are dropped), and `?q=` (trimmed; blank removes it). It returns `args` for `tools.listPublic` / `tools.list`. `ToolSearchCombobox` (the top bar's and the home hero's) only writes `?q=` on submit, not per keystroke; the combobox's suggestions don't touch the URL. Used by `PublicToolFeed` (one category at a time, via `category`/`setCategory`), `ToolBoard`, `ToolSearchCombobox` and `HeaderToolSearch` (any number, via `categories`/`toggleCategory`/`clearCategories`). See [url-state.md](url-state.md).
- `ToolGrid` sets its columns with container queries (`@container`, `@lg:` / `@2xl:` / `@4xl:` / `@5xl:`), so it fits beside the dashboard sidebar and the home page's category list alike: up to four by the grid's width; `dense` (the home feed) stops there. The signed-in grids take a fifth column by the screen's width instead: `min-[1720px]:@4xl:grid-cols-5`, so a ~1600px-wide laptop shows four and a 1920px or wider monitor five. The grid's own width can't separate them: a laptop with the sidebar folded has a wider grid (≈82rem) than a 1920px monitor with it open (≈79rem, beside the 14rem sidebar). The signed-in grid pages (`/tools`, `/listings`, `/bookmarks`) use `PageContainer className="max-w-none"`, so the grid fills the card's width but for its padding. `PageContainer` pads its sides like the top bar (`px-4`), so content lines up with the toggle and search, with only a small top gap (`pt-2`) under the bar.
- `ToolDetailView` opens with a "Tools" link back to `/tools` on phones only (`md:hidden`): from `md` up the sidebar, with Tools in it, is always on screen. It puts the name (`h1`) and "Lent by <ownerName>", with `TrustedLenderBadge` when `ownerTrusted`, under the photo in its column (`data-part="photo-column"`), with the description under them, to save height. Side by side (`lg`), that column is sticky (`lg:sticky lg:top-2`, in `AppScroll`, at the page's `pt-2`), so it stays put while the properties and borrow form scroll beside it. The other column opens with the properties card (`dl`): Availability first (`AvailabilityLabel`: the availability dot and label as plain text, no pill), then Category and Condition. Below it, `BorrowForm` (a muted panel with no outline: shadcn's Calendar in range mode, inline on a white card and stretched across it (`w-full!`; its rows stay a cell tall, `aspect-auto` on the day cells, where `calendar.tsx` makes them square), then the dates picked with a day count, and the send button. Clicks pick the first and last day; the next one starts over. While the last day is being picked, days more than 29 from the first are disabled, so no loan passes 30 days; past days always are, and the calendar can't page back before this month. A first day alone is a one-day loan. `validateLoanRange` still runs on sending, for a page left open past midnight), or a note when the tool is the caller's own (`isMine`) or the caller already has a pending request (`myPendingRequest`), on the same muted panel with no outline. Its edit and remove actions follow the server's `canEdit` / `canRemove` flags from `tools.get`, never roles:
  - Own listing with `canEdit`: under the "This is your listing" note, an "Edit listing" button to `/listings/<id>/edit` and `RemoveListingButton` ("Delete listing").
  - `canRemove && !canEdit` (an admin on someone else's listing): a dashed panel, "As an admin, you can take this listing off the board.", with `RemoveListingButton` ("Remove listing"). The borrow form still shows above it.
- `RemoveListingButton` (`features/lending/components/`) renders nothing without `canRemove`. It opens a confirm `Dialog`, then calls `tools.remove`. As the owner (`canEdit`): "Delete <name>?", toast "<name> was deleted.", then `router.push('/listings')`. Otherwise (an admin): "Remove <name>?", naming the owner ("You're removing <owner>'s listing as an admin."), toast "<name> was removed.", then `/tools`. Failures, including the owner's on-loan `conflict`, show in a toast via `errorMessage`; the dialog can't be dismissed while removing. Convex applies the query update before the mutation's promise resolves, so `tools.get` returns `null` while the page is still mounted. To avoid flashing `ToolNotFound`, `ToolDetailView` passes `onRemoveStart` (sets its `leaving` state) and `onRemoveFailed` (clears it) to `RemoveListingButton`, and shows `ToolDetailSkeleton` instead of `ToolNotFound` for `null` while `leaving` until `router.push` navigates away. A tool that is `null` without a removal in flight still shows `ToolNotFound`.
- `EditListing` (`/listings/[toolId]/edit`) reads `tools.get` with `useSignedInQuery`: `ListingFormSkeleton` while loading, `ToolNotFound` for `null`, and an "Only the owner can edit this listing" `EmptyState` (link back to the tool) when `!canEdit`. Otherwise it renders `ListingForm` prefilled from the tool; saving calls `tools.update`, toasts "Saved your changes to <name>.", and returns to `/tools/<id>`. Cancel also goes to the tool page.
- `NewListingForm` and `EditListing` share `ListingForm` (`features/lending/components/ListingForm.tsx`): react-hook-form + zod, `submitLabel` / `submittingLabel` / `cancelHref`, and `onSubmit(values, photo)` where `photo` is a `PhotoChange`: a storage id for a new upload, `null` when an existing photo was removed, `undefined` when unchanged (or none, for a new listing). `NewListingForm` sends `imageId` only for an id; `EditListing` sends it unless `undefined`. When editing, the current photo shows ("Current photo", with "Replace photo" and "Remove photo") until removed or a replacement finishes uploading.
- `ToolCard` (an `<article>`) links every card to `/tools/<id>`, including on the public feed. It has no border or card surface: the photo sits in a rounded square tile (`ToolImage` with `aspect-square` and `alt=""`, since the name right under it names it), and the name and any `children` sit under it, with no category line on any grid. The link is the name, and its `::after` stretches over the whole card (`after:absolute after:inset-0`), so the photo is clickable too and keyboard focus rings the whole card. "Yours" (`isMine`) sits over the photo's top-left corner (`data-testid="tool-card-badges"`) and the availability badge (when given) over its top-right (`data-testid="tool-card-availability"`), on solid frosted backgrounds (`bg-background/90 backdrop-blur-sm`) so they read over any photo. `AvailabilityBadge` sets `text-[0.6875rem] leading-none` so the label centers in the 20px pill, and its dot is `shrink-0` and `size-[round(0.375rem,1px)]` so it stays round: Chrome snaps a box's edges to whole pixels, so at a fractional size (0.375rem is ~7.4px on a scaled-up wide screen) the dot could paint 8×7. Rounded to whole pixels, width and height snap alike. It is green (`bg-success`) when available, grey on loan. `action` puts a control at the end of the name's row, beside the link rather than inside it (a button can't go in a link), raised above the stretched link (`relative z-10`) so it gets its own clicks: `PublicToolFeed`, `ToolBoard` (not on your own tools) and `MyBookmarks` pass a `BookmarkButton`.
- `ToolGridSkeleton` (`ToolGrid.tsx`) draws placeholder cards in the same shape: the square photo, then one row with a name bar (`w-2/3`) and, at its end, a `size-5` square for the Save button. `action={false}` leaves the square out, on grids without the button (`MyListings`).
- `MyRequests` and `IncomingRequests` rows show `AutomationNote` (`features/lending/components/AutomationNote.tsx`) under the request when `lastAutomation` isn't `null`, with `viewer="borrower"` / `viewer="owner"`: one muted `text-xs` line such as "Owner notified 3 hours ago", "You were notified yesterday" or "Reminder sent 2 days ago", red with an alert icon when it failed ("Couldn't notify the borrower 5 minutes ago"). The wording comes from `describeAutomation` (`features/lending/automation.ts`); full table in [automation.md](automation.md#ui-featureslending).
- `AppSidebar` `navItems`, each with a `group`: Lending (Tools `/tools`, My listings, My requests, Saved items (`/bookmarks`), Incoming requests), Account (Settings) and Admin (All loans `/admin/loans`). The Admin group (`AdminNav`) renders only when `useQuery(api.users.me)` returns `isAdmin: true`; it is hidden while loading and when signed out. Hiding it is tidiness only: the page and `admin.*` check the role themselves. The current page's item is lit (`isActivePath`: the page or any page under it, so `/tools/<id>` lights Tools). A clicked item lights at once, before its page answers: `PendingMark`, inside each item's `Link`, reads `useLinkStatus()` and renders a hidden `data-pending` span while the page is on its way; the item's `has-[[data-pending]]:` classes give it the white chip and medium weight, and the current page's item drops them meanwhile (`group-has-[[data-pending]]/nav:data-active:not-has-[[data-pending]]:`, with `group/nav` on `SidebarContent`), so only one item is lit. Next prefetches each page's `loading.tsx` in production, so the spinner usually shows at once there; in development nothing is prefetched, and this is the click's only immediate answer. The `next/link` mock (`__mocks__/next/link.tsx`) exports a `useLinkStatus` that is never pending; `AppSidebar.test.tsx` overrides it.

### Invalid tool ids

`/tools/[toolId]` checks `isConvexIdShape(toolId)` (`features/lending/ids.ts`: 31–37 chars of Convex base32) before rendering `ToolDetailView`; a malformed id renders `ToolNotFound` without calling the query. A well-shaped id for another table still fails argument validation; `app/(dashboard)/tools/[toolId]/error.tsx` catches it, logs to the console, and renders `ToolNotFound` with `ReloadButton`, a "Try again" that reloads the page.

`/listings/[toolId]/edit` does the same: `isConvexIdShape` before `EditListing`, and `app/(dashboard)/listings/[toolId]/edit/error.tsx` renders `ToolNotFound` titled "We couldn't load this listing" with `ReloadButton`, a "Try again" that reloads the page.

## Sign-in gate

Signed-out visitors see only `/` and its public feed. Every lending route is in `proxy.ts`'s `createRouteMatcher` (`/tools(.*)`, `/listings(.*)`, `/requests(.*)`, `/incoming(.*)`, `/bookmarks(.*)`, `/admin(.*)`). The proxy only checks sign-in, not roles.

1. A signed-out visitor opens a protected URL, e.g. a public card's `/tools/<id>` or `/tools?category=garden`.
2. `auth.protect()` (with `signInUrl: '/login'`) redirects to `/login?redirect_url=<that URL>`.
3. The login page turns `redirect_url` into a same-origin path with `safeRedirect` (via `destinationFrom`, `features/auth/`), so after sign-in (or sign-up via the "Sign up" link, which keeps `redirect_url`) the user lands back on the exact page, query string included.
4. `/tools` applies when there is no usable `redirect_url` (e.g. the header's plain `/login` link, or a URL on another origin). See [auth.md](auth.md#redirect-back-after-sign-in).

On `/`, signed-out visitors sign in from the header's "Sign in" link (`/login`, which falls back to `/tools`) or by opening a card. Signed-in visitors never see `/`: `proxy.ts` redirects them to `/tools`, keeping `?q=` and `?category=`. The header's signed-in state ("Go to the board", then the avatar, in `components/layout/NavAuth.tsx`) only shows if they sign in elsewhere, e.g. another tab, while the home page is open, since Clerk updates the open page without a request. `e2e/lending.spec.ts` asserts the `redirect_url` for each protected route.

## Bookmarks

Signed-in users save tools to find them again on `/bookmarks`. The UI calls this "Save" and "Saved items" (the button, its tooltip and toasts, the sidebar item, the home page link, the page's heading and empty state); the code, the route, the `?bookmark=1` parameter and the database keep the name bookmarks. `bookmarks.add({ toolId })` and `bookmarks.remove({ toolId })` require sign-in (`unauthorized` otherwise). Both are idempotent: adding twice keeps one bookmark, and removing a missing one does nothing. `add` throws `not_found` for a deleted tool. `users.deleteMe` deletes the user's bookmarks.

`BookmarkButton` (`features/lending/components/`) is a toggle with `aria-label="Save <name>"`, and `aria-pressed` while saved. It has no box or padding around the icon: the button is the icon's own size, `size-5` (a badge's height; on a card it sits at the end of the name's row), and the icon fills it (`size-full`). An invisible `after:-inset-2` widens the tap area. The icon has a dark outline and is filled with `muted`, or solid once bookmarked. `ToolDetailView` sizes it up with `size-7`. A tooltip (`components/ui/tooltip.tsx`) names the action: "Save", or "Remove from saved items" once saved. A failed toggle shows "Couldn't save it. Try again." or "Couldn't remove it from your saved items. Try again." It reads `bookmarks.myBookmarkIds` (skipped when signed out) and updates that query optimistically on click.

A signed-out visitor who clicks it:
1. goes to `signInToBookmarkUrl(toolId, origin)` (`features/lending/bookmarks.ts`): `/login?redirect_url=<origin>/tools/<id>?bookmark=1`;
2. signs in (or signs up) and lands on the tool's page with `?bookmark=1`;
3. `useBookmarkAfterSignIn` (`features/lending/hooks/`, called by `ToolDetailView`) waits until Convex sees the sign-in and the tool has loaded, then calls `bookmarks.add` once, shows a "Saved <name>" toast, and drops the parameter (`history: 'replace'`), so a reload doesn't repeat it. It does nothing on the caller's own listing, which has no bookmark button.

`e2e/lending.spec.ts` checks steps 1 and 2 from a home-page card.

## Trusted Lender

An admin can mark any lender a Trusted Lender (`users.trustedLender`, written only by `admin.setTrustedLender`). Queries expose it as `ownerTrusted` (`isTrustedLender` in `convex/lib/lending.ts`; `false` for an unmarked or deleted user), and `users.me` returns the caller's own `trustedLender`.

`TrustedLenderBadge` (`features/lending/components/Badges.tsx`) is a `secondary` `Badge` with `CheckmarkBadge01Icon` and "Trusted lender". It sits beside the owner's name:

| Where | Field |
|---|---|
| `ToolDetailView`, after "Lent by <ownerName>" | `ToolDetail.ownerTrusted` |
| `MyRequests` rows, after "from <ownerName>" | `MyRequest.ownerTrusted` |
| `AdminLoans` rows, after the lender's name | `AdminLoan.ownerTrusted` |

Tool cards, `IncomingRequests` and the public feed don't show it.

## Admin: All loans (`/admin/loans`)

`AdminLoans` (`features/admin/components/AdminLoans.tsx`) lists every loan and request, newest first, 25 at a time (`PAGE_SIZE`).

```tsx
const me = useSignedInQuery(api.users.me, {})
const isAdmin = me?.isAdmin === true
const { results, status, loadMore } = usePaginatedQuery(api.admin.allLoans, isAdmin ? {} : 'skip', {
  initialNumItems: PAGE_SIZE,
})
```

- `admin.allLoans` throws for non-admins, so it is skipped until `users.me` says `isAdmin`. The server checks again regardless.
- `me === undefined`: `RequestListSkeleton`. Not an admin, or signed out (`null`): an "Admins only" `EmptyState` with "Back to tools". `LoadingFirstPage`: skeleton. No rows: "No loans yet."
- Each row (`AdminLoanRow`): the tool name linking to `/tools/<id>`, or "Removed listing" (muted, no link) when `toolName` is `null`; "Lent by <owner>" with `TrustedLenderBadge`, "to <borrower>", the date range, `LoanStatusBadge`, and a "Mark trusted" / "Remove trusted" button (screen readers hear ": <owner>" too). It calls `admin.setTrustedLender({ userId: loan.ownerId, trusted })` and toasts "<owner> is now a trusted lender." / "<owner> is no longer a trusted lender."; failures toast via `errorMessage`.
- "Load more" shows while `status` is `CanLoadMore` or `LoadingMore` (disabled, "Loading…" while loading) and calls `loadMore(25)`.

Roles are set from the CLI only (`admin:setRole`); see [convex.md](convex.md#bootstrapping-the-first-admin) and `RUNBOOK.md`.

## `useSignedInQuery` (`features/lending/hooks/useSignedInQuery.ts`)

```ts
const tools = useSignedInQuery(api.tools.list, { categories: ['garden'] })
```

`useQuery` that passes `'skip'` while `useConvexAuth().isLoading`, so it returns `undefined` (loading) until Convex auth has settled. Convex renders children before Clerk's token reaches it; a plain `useQuery` on `tools.list` / `tools.get` would first run signed out and flash an empty list or "Tool not found". Used by `ToolDetailView`, `EditListing`, `MyListings`, `MyRequests`, `IncomingRequests`, `MyBookmarks`, and `AdminLoans` (for `users.me`). `ToolBoard` does the same through `useToolPages`' `skip` (below). `PublicToolFeed` doesn't wait, because `listPublic` answers the same either way.

## `useToolPages` (`features/lending/hooks/useToolPages.ts`)

```tsx
const { isLoading } = useConvexAuth()
const { measureGrid, tools, hasMore, loadingMore, loadMore } = useToolPages(api.tools.list, args, { skip: isLoading })
return (
  <div ref={measureGrid}>
    {tools === undefined ? <ToolGridSkeleton /> : <ToolGrid>…</ToolGrid>}
    {hasMore && <LoadMoreButton loading={loadingMore} onClick={loadMore} />}
  </div>
)
```

Shows a tool list (`tools.listPublic` or `tools.list`) `PAGE_ROWS` (5) rows at a time:

- **Rows, not a count.** `measureGrid` is a ref callback for an element that stays mounted around the grid and its skeleton. The hook counts the columns of the `[data-tool-grid]` inside it (`ToolGrid` sets that attribute) from its computed `grid-template-columns`, and again whenever it resizes (`ResizeObserver`). `limit` is rows × columns, so the last row is full: 20 tools in the home feed's four columns, 10 in two on a phone. Until it has measured, the query is skipped. Where there's no layout (`none`, as in jsdom) it assumes 4 columns, and while the grid isn't showing (an empty state) it keeps the last count.
- **One extra.** It asks for `limit + 1` and shows `limit`. `hasMore` is whether the extra one came back.
- **No flash.** `loadMore` adds five rows. Until the larger page arrives, the last page shown stays subscribed and on screen (`loadingMore` is true), then it's let go. A resize that changes the column count works the same way. The hook keeps only which limit loaded, never a copy of the tools, so what's shown is always live.
- **Filters start again.** A change of `args` (the `?category=` / `?q=` filters) starts again from five rows and shows the skeleton, not the old filter's tools. Coming back to filters expanded earlier starts from five rows too.
- **Limits.** The queries cap `limit` at 500. Past that, the button goes away even if more tools exist.

## Photos

- Uploaded from `ListingForm` (new and edit) with `useUpload` (`lib/useUpload.ts`) as soon as a file is chosen; `photoProblem` (`features/lending/photo.ts`) first rejects non-`image/*` files and files over `MAX_PHOTO_BYTES` (5 MB).
- The resulting `storageId` is sent as `imageId` (to `tools.create` or `tools.update`) only if the upload succeeded and the photo was not removed. When editing, removing the current photo sends `imageId: null`; leaving it untouched omits `imageId`. Submit is disabled while uploading.
- A photo belongs to one listing: `tools.create` and `tools.update` reject a storage id another listing already uses (`image is already in use`, via `tools.by_image`), so deleting one listing's photo never removes another's.
- `tools.update` (replaced or removed photo) and `tools.remove` delete the old file from storage.
- Uploads no listing uses (photo removed or replaced before saving, form abandoned) are deleted after 24 h by `files.sweepOrphanUploads`, run every 6 h by `convex/crons.ts`. Only `tools.imageId` protects a file from the sweep. See [storage.md](storage.md#orphan-sweep).
- Queries resolve `imageUrl` with `ctx.storage.getUrl` (`toolImageUrl`); `null` when there is no photo.
- `ToolImage` (`features/lending/components/ToolImage.tsx`) renders the photo with `next/image` `fill unoptimized` in a 4:3 frame (the className can change the ratio; `ToolCard` makes it square), or the category's Hugeicons icon (`CATEGORY_ICONS`, typed `IconData`) when `src` is null.

`unoptimized` makes the browser load the Convex URL directly (`http://127.0.0.1:3210` locally, `https://<name>.convex.cloud` in production). The Next.js image optimizer never fetches user-uploaded files, so `next.config.ts` needs no Convex `remotePatterns` entry and no `dangerouslyAllowLocalIP` for the local deployment.

## Errors

Codes thrown by lending functions as `ConvexError({ code, message })`:

| Code | Thrown by |
|---|---|
| `unauthorized` | `tools.create`/`update`/`remove`, `loans.request`/`approve`/`decline`/`markReturned` when signed out (via `upsertCurrentUser`); `admin.allLoans`/`setTrustedLender` when signed out or with no `users` row |
| `invalid_argument` | `tools.create`/`update` (lengths, missing image), `loans.request` (dates) |
| `not_found` | `tools.update`/`remove` (tool), `loans.request` (tool), owner actions (request), `admin.setTrustedLender` (user) |
| `forbidden` | `tools.update` by anyone but the owner (admins included); `tools.remove` by a non-owner non-admin; `loans.request` on own tool; owner actions by a non-owner; `admin.*` by a non-admin |
| `conflict` | duplicate pending request; owner action on the wrong status; approving a tool already on loan; `tools.remove` by the owner while the tool is on loan |

Lending queries do not throw for signed-out callers; they return `[]` or `null`. `admin.allLoans` is the exception: it throws, so `AdminLoans` skips it for non-admins.

UI handling:

- Mutations: `catch (err) { toast.error(errorMessage(err, fallback)) }` (sonner). `errorMessage` (`features/lending/errors.ts`) returns the `ConvexError`'s `data.message` with the first letter capitalized, or the fallback (default `'Something went wrong. Please try again.'`) for any other error, so internal details never reach the screen. Used in `BorrowForm`, `NewListingForm`, `EditListing`, `RemoveListingButton`, `IncomingRequests`, `AdminLoans`.
- Client-side validation messages render inline (`<p role="alert">` in `BorrowForm` and for photo errors; `<FormMessage>` in `ListingForm`).
- Query errors on the tool and edit pages: the route's `error.tsx` (see Invalid tool ids).

## Shared helpers (`features/lending/`)

| File | Exports |
|---|---|
| `labels.ts` | `CATEGORIES`, `CONDITIONS` (ordered tuples), `CATEGORY_LABELS`, `CATEGORY_ICONS`, `CONDITION_LABELS`, `LOAN_STATUS_LABELS`, `AVAILABILITY_LABELS`, `isToolCategory`, type `Availability` |
| `dates.ts` | `toIsoDate`, `todayIso` (browser-local), `addDays`, `loanDays`, `validateLoanRange`, `formatDateRange` (UTC formatting), re-exported `MAX_LOAN_DAYS` |
| `ids.ts` | `isConvexIdShape` |
| `errors.ts` | `errorMessage` |
| `photo.ts` | `MAX_PHOTO_BYTES`, `photoProblem` |
| `automation.ts` | `timeAgo`, `describeAutomation` (the `AutomationNote` label) |

## Seeding (dev only)

Run in this order, against a dev deployment:

```bash
npx convex run seed:seed         # users, tools (no photos), loans
npx convex run seed:seedPhotos   # downloads a photo for each seeded tool
```

`seed` (`convex/seed.ts`) is an `internalMutation`, so clients can't call it; the CLI and dashboard can. It inserts three users (`clerkUserId` `seed_amara`, `seed_ben`, `seed_chen`; no one can sign in as them), twelve tools without photos, one approved loan (Cordless drill, Amara → Ben) and one pending request (Four-person tent, Ben ← Chen). It is idempotent: if the `seed_amara` user exists it returns `{ skipped: true }` and writes nothing.

### Photos (`seed:seedPhotos`)

`seedPhotos` is an `internalAction`. It downloads one openly licensed photo per seeded tool from Wikimedia Commons (`SEED_IMAGES` in `convex/seedImages.ts`, 1280px-wide JPEG renditions, about 4.7 MB in total) and stores it in Convex file storage as the tool's `imageId`.

- `seed:toolsNeedingPhotos` (`internalQuery`) finds the tools: it resolves the three seed users through `by_clerk_user_id`, reads their tools through `by_owner`, and keeps those without `imageId` whose name is in `SEED_IMAGES`. Real users' tools are never touched, even with the same name.
- Each download is sequential, sends `User-Agent: LendLoopSeed/1.0 (dev seed images)` (Wikimedia refuses requests without one), and must return `res.ok` with an `image/*` content type.
- `seed:setToolImage` (`internalMutation`) attaches the file only if the tool still has no photo and belongs to a seed user; otherwise it deletes the stored file and returns `false`.
- Returns `{ attached, skipped, failed }`: `skipped` counts files `setToolImage` refused (the tool got a photo or was deleted mid-run); `failed` lists the names of tools whose download or storage failed (the reason is logged with `console.warn`). One failure doesn't stop the others.
- Idempotent: tools that already have a photo are not fetched, so a second run returns `{ attached: 0, skipped: 0, failed: [] }` and a run after a partial failure retries only the failed tools.

Run both only against a dev deployment. Never run them with `--prod` or against a production deployment; nothing in the functions checks the environment. The photos are for the dev seed only.

### Photo credits

CC BY and CC BY-SA require crediting the author and the license. Keep this table in sync with `SEED_IMAGES` (`convex/seedImages.test.ts` checks every seeded tool has exactly one entry).

| Tool | Author | License | Source |
|---|---|---|---|
| Cordless drill | TaurusEmerald | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Black_%26_Decker_Cordless_20V_Drill.jpg) |
| Wheelbarrow | Acabashi | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Feeringbury_Manor_garden_wheelbarrow,_Feering_Essex_England.jpg) |
| Camping stove | Oaktree b | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Butane_camp_stove.JPG) |
| Socket wrench set | Abduldedysubhansyah | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:TOOLKIT.jpg) |
| Pressure washer | Mark Hunter | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Sealey_PC2952_Pressure_Washer_(4295125564).jpg) |
| Folding ladder | Ser Amantio di Nicolao | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Just_a_stepladder_standing_at_a_street_corner.jpg) |
| Circular saw | George Gillams from Southampton, UK | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:JCB_Circular_Saw_(28835151736).jpg) |
| Claw hammer and nail set | Grieslightnin | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Hammer-1629587.jpg) |
| Four-person tent | Paste | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Dome_tent.JPG) |
| Carpet cleaner | Ktr101 | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Floor_cleaner_inside_Sullivan_Hall.jpg) |
| Hedge trimmer | KVDP | Public domain | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Hedge_trimmers.JPG) |
| Stand mixer | Your Best Digs | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:White_KitchenAid_mixer_(KSM150PSWH).jpg) |

## Demo catalogue (production too)

`convex/demo.ts` fills an empty board with demo neighbours and their tools. Unlike the dev seed, it is meant for production as well. All three functions are internal, so clients can't call them:

```bash
npx convex run --prod demo:seed          # 12 demo neighbours, 117 tools (no photos)
npx convex run --prod demo:seedPhotos    # their photos; re-run until remaining is 0
npx convex run --prod demo:unseed        # removes all of it again
```

Leave out `--prod` to run against your dev deployment.

- **Data** (`convex/demoCatalog.ts`): `DEMO_USERS` (Clerk ids `demo_<key>`, no email, no role) and `DEMO_TOOLS`, each with an owner key, name, category, condition, description and `image` (`url`, `source`, `license`). `convex/demoCatalog.test.ts` checks: at least 100 tools; unique names and photos; every category and condition used; every owner exists and lists something; names and descriptions fit the listing limits (80 / 280 characters); photos are CC0 or public domain.
- **`demo:seed`** (`internalMutation`): inserts missing demo neighbours (looked up by `by_clerk_user_id`), then each catalogue tool its owner doesn't already list by that name (`by_owner`). Tools are inserted taking each category in turn (`insertionOrder`), so the newest-first board opens with one of every category. Returns `{ users, tools }` added; a second run returns `{ users: 0, tools: 0 }`. A demo tool someone removed comes back on the next run. Real neighbours' tools are never touched, even with the same name. No loans are created.
- **`demo:seedPhotos({ limit? })`** (`internalAction`): `demo:toolsNeedingPhotos` (`internalQuery`) lists demo tools with no `imageId` and their catalogue photo. Each photo is downloaded sequentially with `downloadImage` (`convex/lib/images.ts`, `User-Agent: LendLoopSeed/1.0 (demo catalogue)`), stored, and attached through `demo:setToolImage` (`internalMutation`). `setToolImage` attaches the photo only to a demo neighbour's tool that still has none; otherwise it deletes the file and returns `false`. Returns `{ attached, skipped, failed, remaining }`. Failures (logged with `console.warn`) don't stop the run; re-run until `remaining` is 0. `limit` caps the downloads per run if Wikimedia rate-limits (`HTTP 429`).
- **`demo:unseed`** (`internalMutation`): for every demo neighbour, removes each of their tools with `deleteListing` (as `tools.remove` does: bookmarks and photo deleted, pending requests declined and the borrowers emailed through n8n), then deletes the neighbour. Returns `{ users, tools }` removed.

Demo neighbours can't sign in and have no email. A real neighbour's request for a demo tool stays pending until `demo:unseed` declines it. n8n records the owner's `request_notification` as `failed` ("recipient has no email address"), so the borrower's request shows the red "Couldn't notify the owner" note ([automation.md](automation.md)).

### Demo photos

117 photos from Wikimedia Commons (960px thumbnails, or 500px for files narrower than that: Wikimedia answers `429` to Convex for original files), each CC0 or public domain. They need no credit on the site; `source` in `DEMO_TOOLS` links each file's Commons page. They were picked by hand to show the tool itself, without patent drawings, posters or people front and centre.

Both lists open with five rows of the newest tools; "Load more" reaches the rest of the catalogue.

## Tests

- `convex/tools.test.ts`, `convex/loans.test.ts`, `convex/seed.test.ts` — `convex-test` (`seed.test.ts` stubs `fetch` with `vi.stubGlobal` for `seedPhotos`)
- `convex/automation.test.ts` — loan events scheduled by `loans.*` and `tools.remove`, delivery and retries, `recordActivity`, `overdueLoans`, `lastAutomation` on both lists; `convex/http.test.ts` — the `/automation/*` routes
- `convex/seedImages.test.ts` — every seeded tool has exactly one `SEED_IMAGES` entry
- `convex/demo.test.ts` — `demo:seed`, `seedPhotos` (with `fetch` stubbed), `setToolImage`, `unseed`; `convex/demoCatalog.test.ts` — the catalogue's invariants; `convex/lib/images.test.ts` — `downloadImage`
- `features/lending/*.test.ts` — utilities (incl. `automation.test.ts`); `features/lending/hooks/useSignedInQuery.test.ts`; `features/lending/hooks/useToolPages.test.tsx` (measured and fallback columns, `hasMore`, "Load more" keeping the earlier page until the next arrives, filters starting again, resizing)
- `features/lending/components/__tests__/` — component tests with `convex/react` mocked; shared data in `fixtures.ts` (`lastAutomation: null` by default; includes `EditListing`, `RemoveListingButton`, `Badges`, `ToolDetailView`, `MyRequests`, `IncomingRequests`, `AutomationNote`)
- `features/admin/components/__tests__/AdminLoans.test.tsx` — mocks `usePaginatedQuery` and asserts `'skip'` for non-admins
- `app/(dashboard)/__tests__/tool-error.test.tsx`, `app/(dashboard)/__tests__/edit-listing-error.test.tsx` — the tool and edit page error boundaries
- `e2e/lending.spec.ts` — sign-in redirects with `redirect_url` (including `/admin/loans`) and the public home page
