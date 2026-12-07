---
topic: components
last_verified: 2026-12-08
sources:
  - components/ui/button.tsx
  - components/ui/select.tsx
  - components/ui/textarea.tsx
  - components/ui/calendar.tsx
  - features/lending/components/BorrowForm.tsx
  - components/common/GlyphField.tsx
  - lib/glyphField.ts
  - components/common/Icon.tsx
  - components/common/Logo.tsx
  - components.json
  - components/common/container.tsx
  - components/common/h1.tsx
  - components/common/h2.tsx
  - components/common/h3.tsx
  - components/common/PageLoader.tsx
  - components/home/hero.tsx
  - components/home/quick-links.tsx
  - components/home/how-it-works.tsx
  - components/layout/header.tsx
  - components/layout/HeaderBar.tsx
  - components/layout/HeaderSearch.tsx
  - lib/useScrolledPast.ts
  - lib/useScrolled.ts
  - components/layout/footer.tsx
  - components/legal/LegalPage.tsx
  - lib/legal.ts
  - components/layout/NavAuth.tsx
  - components/layout/AppSidebar.tsx
  - components/layout/SidebarUser.tsx
  - components/layout/HeaderCrumbs.tsx
  - features/lending/components/HeaderToolSearch.tsx
  - hooks/use-mobile.ts
  - components/layout/SmoothScroll.tsx
  - components/data-table/index.ts
  - features/lending/components/
  - features/admin/components/AdminLoans.tsx
  - features/lending/hooks/useSignedInQuery.ts
  - features/lending/hooks/useToolPages.ts
  - features/lending/labels.ts
  - features/auth/components/
  - features/auth/forms.ts
  - components/ui/breadcrumb.tsx
  - components/ui/combobox.tsx
  - components/ui/input-group.tsx
  - lib/utils.ts
---

# Component Conventions

## Default: Server Components
All components are Server Components unless they have a `"use client"` directive.
Server Components can be `async`, fetch data directly, and access server-only resources.

## When to add `"use client"`
Only when you need:
- `useState`, `useReducer`, `useContext`, or other React hooks
- `useEffect` or lifecycle behavior
- Browser APIs (`window`, `document`, `localStorage`)
- Event handlers (`onClick`, `onChange`, etc.) on the component itself

Do not add `"use client"` to layouts, pages, or wrapper components just because a child needs it — push `"use client"` down to the smallest possible component.

## Directory structure
```
components/
  ui/          — shadcn primitives: avatar, badge, breadcrumb, button, calendar, card, combobox,
                 dialog, dropdown-menu, form, input, input-group, label, select, separator,
                 sheet, sidebar, skeleton, sonner, textarea, tooltip
  common/      — cross-feature reusable UI: GlyphField, Icon, Logo, ReloadButton (the error pages'
                 "Try again": a full page reload), PageLoader (the logo mark turning, a
                 role="status"; still and pulsing for reduced motion), container, h1, h2, h3
  home/        — home page sections: hero (muted panel: tagline and ToolSearchCombobox size="lg" over GlyphField),
                 quick-links (How it works button, Lend a tool, My requests),
                 how-it-works (HowItWorks: dialog with the list, request, return steps,
                 opened by the element passed as children)
  layout/      — header.tsx    (Header: Logo, HeaderSearch and NavAuth inside HeaderBar, a grid of three
                                columns from md (1fr / minmax(0,32rem) / 1fr) so the search is in the true
                                middle; used by app/page.tsx)
                 HeaderSearch.tsx ("use client": ToolSearchCombobox surface="white", shown once the hero's
                                search ([data-slot="hero-search"]) has scrolled up behind the 4rem header
                                (lib/useScrolledPast.ts, an IntersectionObserver); until then opacity-0,
                                inert and aria-hidden; fades in and out; from md up only)
                 HeaderBar.tsx ("use client": the sticky <header>, pt-2, around a rounded-xl panel (like the
                                tool cards) inside the page's Container, so it is as wide as the content:
                                bg-transparent at the top of the page, so the hero's glyphs show behind it,
                                bg-muted once scrolled (useScrolled); contents never move)
                 footer.tsx    (Footer: a muted strip inset like the hero (mx-2 mb-2 rounded-2xl bg-muted,
                                no rule): © year LendLoop, then a "Legal" nav with Privacy, Terms and a
                                mailto Contact; on the home page and the legal pages)
  legal/       — LegalPage.tsx (the privacy policy and terms of use: home header, h1, "Last updated", a
                                muted contents box linking to each numbered section's #anchor, the sections,
                                the footer; ContactEmail, the contact address as a mail link). Who runs
                                LendLoop, the contact address, the country (Uganda) and the version date come
                                from lib/legal.ts (LEGAL), so both documents agree. Update its lastUpdated
                                when either document changes in substance. The terms quote MAX_LOAN_DAYS.
                 NavAuth.tsx   (Clerk <Show>: signed out, Sign in + "Lend a tool"; signed in, "Go to the
                   board" + <UserButton>; inside <Suspense>)
                 AppSidebar.tsx ("use client" sidebar for app/(dashboard)/layout.tsx, after Gigz's: variant="inset",
                   collapsible="icon" (folds to an icon rail with tooltips, mark only), grouped navItems with the
                   current page lit, SidebarUser in the footer. Groups: Lending, Account, and Admin (All loans,
                   /admin/loans), the last rendered by AdminNav only when useQuery(api.users.me) has isAdmin:
                   hidden while loading and signed out. Tidiness only; the server enforces the role)
                 SidebarUser.tsx ("use client" footer row styled like the nav items: 32px avatar (the row's full height) + name in a
                   SidebarMenuButton, opening a dropdown with name/email, Manage account (Clerk's profile
                   modal) and Sign out; avatar only on the rail)
                 HeaderCrumbs.tsx ("use client" shadcn Breadcrumb beside the top bar's toggle, on the pages in
                   CRUMB_PAGES (/incoming and /admin, each with the pages under it), where the search and filter
                   hide: sidebar group, then page, e.g. "Admin › All loans")
                 SmoothScroll.tsx (root Lenis instance, mounted in app/providers.tsx, and AppScroll, the
                   signed-in card's own instance, used by app/(dashboard)/layout.tsx; see styling.md)
                 __tests__/NavAuth.test.tsx, __tests__/AppSidebar.test.tsx, __tests__/SidebarUser.test.tsx,
                 __tests__/HeaderCrumbs.test.tsx
  data-table/  — DataTable (TanStack Table v8) + columns; see data-table.md
features/
  lending/     — the tool-lending board; see below and lending.md
  admin/       — admin-only views (AdminLoans); see below and lending.md
  auth/        — sign-in, sign-up and SSO callback on Clerk's hooks; see below and auth.md
lib/
  utils.ts     — cn() utility and other non-React helpers
types/         — shared TypeScript type definitions
```

New primitives (tabs, popover, calendar, …) are added with the shadcn CLI, not written by hand. `select.tsx` (Radix `Select` from `radix-ui`, `"use client"`; exports `Select`, `SelectTrigger`, `SelectValue`, `SelectContent`, `SelectItem`, `SelectGroup`, `SelectLabel`, `SelectSeparator`, `SelectScrollUpButton`, `SelectScrollDownButton`) and `textarea.tsx` (`Textarea`, a styled `<textarea>`) were added this way for `NewListingForm`. `calendar.tsx` (react-day-picker) was added this way for `BorrowForm`. The radix-nova registry gives it `import { cn } from "cn"` and lists an npm package `cn` as a dependency: point the import at `@/lib/utils` and don't install `cn`. Answer no when the CLI asks to overwrite `button.tsx`. Our `button.tsx` differs from the registry's: its base classes add `hover:cursor-pointer`, since Tailwind v4 leaves buttons on the default arrow. Every `Button`, and anything styled with `buttonVariants` (the calendar's days and arrows), shows the pointer; disabled ones don't, since they have `pointer-events-none`.

## `features/<feature>/` — feature folders

Code used by one feature lives in its folder, not in `components/`:

```
features/lending/
  components/          — feature UI (named exports)
    PublicToolFeed.tsx   "use client"  public feed on `/`: CategoryNav with counts + photo grid
    ToolBoard.tsx        "use client"  board on /tools: the grid (search and filter are in the top bar)
    LoadMoreButton.tsx                 centred outline "Load more" ("Loading…", disabled, while loading)
    HeaderToolSearch.tsx "use client"  top bar: ToolSearchCombobox + CategoryFilter; filters /tools or navigates there
    CategoryFilter.tsx   "use client"  filter button with a count badge; dropdown menu of category checkboxes
    ToolSearchCombobox.tsx "use client" top bar and home hero search (size lg): shadcn Combobox suggesting tools as
                                       you type (tools.suggest, or tools.suggestPublic signed out)
    ToolDetailView.tsx   "use client"  tool page; renders BorrowForm or a note, BookmarkButton, and edit/remove
                                       actions from tools.get's canEdit / canRemove (never roles); skeleton,
                                       not ToolNotFound, while its own removal is in flight
    BookmarkButton.tsx   "use client"  bookmark toggle; signed out → sign in, then bookmark
    BorrowForm.tsx       "use client"  shadcn Calendar in range mode, inline → loans.request; past days and days
                                       over 30 from the first are disabled; one day picked = a one-day loan
    ListingForm.tsx      "use client"  shared create/edit form (+ ListingFormSkeleton): react-hook-form + zod,
                                       photo uploaded on selection; onSubmit(values, photo: PhotoChange)
    NewListingForm.tsx   "use client"  ListingForm → tools.create
    EditListing.tsx      "use client"  tools.get → ListingForm prefilled → tools.update; owner-only notice when !canEdit
    RemoveListingButton.tsx "use client" confirm dialog → tools.remove; renders nothing without canRemove;
                                       optional onRemoveStart / onRemoveFailed callbacks
    MyListings.tsx, MyRequests.tsx, IncomingRequests.tsx, MyBookmarks.tsx   "use client"
    AutomationNote.tsx   "use client"  one line under a request: the loan's lastAutomation from the viewer's side
                                       (describeAutomation); see automation.md
    ToolCard.tsx, ToolGrid.tsx (+ ToolGridSkeleton; `dense`, `action`), ToolImage.tsx, CategoryNav.tsx,
    Badges.tsx (AvailabilityBadge, AvailabilityLabel, LoanStatusBadge: pending and returned are white pills with no outline, for the muted request rows; TrustedLenderBadge), EmptyState.tsx, PageHeader.tsx
    (PageContainer; signed-in pages show no visible title, just an sr-only h1), RequestList.tsx (+ RequestListSkeleton; each row its own muted panel, no outline or dividers), ToolNotFound.tsx
    __tests__/           component tests + fixtures.ts
  hooks/
    useSignedInQuery.ts  useQuery that waits for Convex auth to settle
    useToolPages.ts      a tool list five grid rows at a time, with Load more (see lending.md)
    useToolFilters.ts    ?category= (any number, comma-separated) and ?q= via nuqs, plus query args
    useBookmarkAfterSignIn.ts   bookmarks the tool on ?bookmark=1 once signed in
  labels.ts            enum orders, display labels, category icons
  dates.ts, ids.ts, errors.ts, photo.ts, bookmarks.ts, automation.ts   pure helpers, each with a .test.ts
```

- Only components that use hooks or event handlers have `"use client"`. Presentational pieces (`ToolCard`, `ToolGrid`, `ToolImage`, `CategoryNav`, `Badges`, `EmptyState`, `PageContainer`, `RequestList`, `ToolNotFound`) have none and render inside whichever boundary uses them.
- Route files in `app/(dashboard)/` stay Server Components and import from `@/features/<feature>/components/…`; inside a feature, imports are relative (`../labels`, `./ToolCard`), and across features they use the `@/` alias.
- UI types come from the Convex modules (`import type { ToolSummary } from '@/convex/tools'`), not from duplicated interfaces.
- Shared primitives still come from `components/ui/` (`Button`, `Badge`, `Skeleton`, `Input`, `Select`, `Textarea`, `Form`, `Dialog`).

### Listing form and actions

`ListingForm` (`features/lending/components/ListingForm.tsx`) is used by `NewListingForm` and `EditListing`:

```ts
export type PhotoChange = Id<'_storage'> | null | undefined

interface ListingFormProps {
  initial?: { values: ListingValues; imageUrl: string | null } // leave out for a new listing
  submitLabel: string
  submittingLabel: string
  cancelHref: string
  onSubmit: (values: ListingValues, photo: PhotoChange) => Promise<void> // handles its own errors
}
```

`photo` follows `tools.update`'s `imageId`: a storage id for a finished upload, `null` when the listing's existing photo was removed, `undefined` when unchanged (or no photo on a new listing). `NewListingForm` passes `imageId` only for an id; `EditListing` passes it unless `undefined`. With `initial.imageUrl`, the current photo shows with "Replace photo" and "Remove photo" until removed or replaced by a finished upload. `ListingFormSkeleton` (`data-testid="listing-form-skeleton"`) is the loading outline for the edit page.

`EditListing` and `RemoveListingButton` read `canEdit` / `canRemove` from `ToolDetail`; neither checks roles. `RemoveListingButton` takes `Pick<ToolDetail, '_id' | 'name' | 'ownerName' | 'canEdit' | 'canRemove'>`: with `canEdit` it is the owner's "Delete listing" (then `/listings`), otherwise an admin's "Remove listing" (then `/tools`).

```ts
interface RemoveListingButtonProps {
  tool: Pick<ToolDetail, '_id' | 'name' | 'ownerName' | 'canEdit' | 'canRemove'>
  className?: string
  onRemoveStart?: () => void  // called just before tools.remove runs
  onRemoveFailed?: () => void // called when tools.remove throws, after onRemoveStart
}
```

Convex drops the tool from its queries before the `tools.remove` promise resolves, so a page reading `tools.get` sees `null` before the button navigates away. `ToolDetailView` passes both callbacks (via `BorrowSection` and `AdminRemove`) to keep a `leaving` flag and renders `ToolDetailSkeleton` rather than `ToolNotFound` for `null` while it is set.

`TrustedLenderBadge` (`Badges.tsx`, optional `className`) is a `secondary` `Badge` with `CheckmarkBadge01Icon` and "Trusted lender", rendered beside an owner's name when `ownerTrusted` is true (`ToolDetailView`, `MyRequests`, `AdminLoans`).

### `features/admin/`

```
features/admin/
  components/
    AdminLoans.tsx       "use client"  /admin/loans: every loan, paginated (usePaginatedQuery, 'skip' unless
                                       users.me says isAdmin), Load more, Mark/Remove trusted per row
    __tests__/AdminLoans.test.tsx
```

It imports shared lending pieces by alias (`@/features/lending/components/Badges`, `EmptyState`, `RequestList`, `@/features/lending/dates`, `errors`, `hooks/useSignedInQuery`) and types from `@/convex/admin` (`AdminLoan`).

See [lending.md](lending.md) for what each view does.

```
features/auth/
  components/
    AuthShell.tsx          (server)      app/(auth)/layout.tsx's shell: brand panel with GlyphField from lg, form column
    AuthParts.tsx          (server)      AuthHeading (the step's h1), FormAlert (role="alert"), OrDivider, GoogleButton
    SignInForm.tsx         "use client"  useSignIn(): credentials → email code / forgot-password steps
    SignUpForm.tsx         "use client"  useSignUp(): details (+ #clerk-captcha) → email code
    EmailCodeStep.tsx      "use client"  6-digit code, send/resend with a 30s cooldown, back link
    ResetPasswordSteps.tsx "use client"  ResetEmailStep, NewPasswordStep
    SsoCallback.tsx        "use client"  spinner around Clerk's <HandleSSOCallback>
    __tests__/             component tests + clerkFakes.ts (fake signIn / signUp objects)
  hooks/
    useNavigateAfterAuth.ts   the finalize({ navigate }) callback, on router.replace
  redirects.ts         safeRedirect, authHref, DEFAULT_REDIRECT ('/tools')
  server.ts            destinationFrom(searchParams) for the auth pages (reads headers())
  errors.ts            authErrors: Clerk error codes → field and form messages
  flow.ts              signInNextStep, signUpNextStep, navigateAfterAuth, attempt
  forms.ts             zod schemas (emailSchema, newPasswordSchema, codeSchema, PASSWORD_MIN), applyAuthErrors
```

- The forms are built from the shared primitives (`Form`, `Input`, `Button`, `Separator`) and react-hook-form + zod, like `NewListingForm`. Each step's errors go on its fields via `applyAuthErrors`, the rest in a `FormAlert`.
- Components that don't use hooks (`AuthShell`, `AuthParts`) have no `"use client"`; `GoogleButton` takes its `onClick` from the client form that renders it.
- The `app/(auth)/` pages stay Server Components and pass the checked destination as `redirectUrl`. See [auth.md](auth.md#sign-in-and-sign-up-pages).

`Logo` (`components/common/Logo.tsx`) is a named export: a `next/link` to `/` showing the mark (`h-7`) and the "LendLoop" wordmark, with optional `tone` and `className`. `LogoMark` is the mark alone: an inline SVG, `aria-hidden`, sized with a height class. It is a circle (`data-part="badge"`) with the loop inside, turned 45° so it rises to the right.

- The circle is centered on the loop's center (204, 101.5) with a radius of 275. The loop's tips reach 203.3 units from that center, about 74% of the radius: a thin diagonal band can come that close to the edge without looking crowded. The viewBox is the circle's bounds. The SVG is `overflow-visible`, so when Chrome snaps a fractional size (1.75rem on a scaled-up screen) to whole pixels, the edge isn't shaved off.
- `tone="default"`: a dark circle (`fill-primary`) with a white loop (`fill-primary-foreground`), for light surfaces. Dark mode flips `primary`, so there it is a light circle with a dark loop. `AppSidebar` uses `LogoMark` at `h-7` with its own wordmark, which hides on the icon rail; the mark stays `h-7` there, and in the same place: the link's padding is `px-0.5` in both states, so with the header's `p-2` the mark centers 24px in, over the nav icons (a menu button's 16px icon, inside 0.5rem of group and 0.5rem of button padding). `Header` uses `Logo`, over the muted hero.
- `tone="inverted"`: the reverse, a light circle with a dark loop, for dark panels (`bg-primary`). The auth pages' brand panel uses it.

The loop is two fill paths (the arms) and a cut path drawn over them in the circle's color (stroke width 6), which separates the fingers and wrists. To add a tone, give the cut the circle's color.

The favicon (`app/icon.svg`) is the same badge but fills more of the circle (the tips at 79% of the radius), since at 16px every pixel of the mark counts.

The app icons use the same mark, light on a `#171717` tile like the header, through Next.js's file conventions in `app/`:
- `icon.svg`: the browser tab icon, on a rounded tile.
- `favicon.ico`: 16, 32 and 48px, for browsers without SVG icons.
- `apple-icon.png`: 180px on a full square, since iOS rounds the corners itself.

They are static files. If the mark changes, regenerate the PNG and ICO from `icon.svg`, e.g. with `rsvg-convert` and ImageMagick.

Route files (`page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx`) live in `app/` only.

## `cn()` utility
All conditional class merging uses `cn()` from `lib/utils.ts`:
```ts
// lib/utils.ts
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
```
Import it as `import { cn } from "@/lib/utils"` in every component that merges classes.

## `components/ui/` — shadcn primitives
Generated by shadcn/ui. Use `class-variance-authority` (`cva`) for variant logic and `Slot` from `radix-ui` for the `asChild` pattern. Do not hand-edit these files directly; re-run the shadcn CLI to update them.

Pattern from `button.tsx`:
```tsx
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"
import { cn } from "@/lib/utils"

const buttonVariants = cva("<base-classes>", {
  variants: {
    variant: { default: "...", outline: "...", secondary: "...", ghost: "...", destructive: "...", link: "..." },
    size: { default: "...", xs: "...", sm: "...", lg: "...", icon: "...", "icon-xs": "...", "icon-sm": "...", "icon-lg": "..." },
  },
  defaultVariants: { variant: "default", size: "default" },
})

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"
  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
```

`hooks/use-mobile.ts` (`useIsMobile`, used by the sidebar to switch to a sheet below `md`) is a `useSyncExternalStore` over a `matchMedia` listener. Its server snapshot is `false`, so hydration always matches the server's desktop markup and phones re-render as mobile straight after. Don't read `window` in a `useState` initializer there: that made phones hydrate the sheet over the desktop sidebar (a hydration error).

## Icons (Hugeicons)
Icons come from [Hugeicons](https://hugeicons.com): the free set in `@hugeicons/core-free-icons`, drawn by `@hugeicons/react`. `components.json` has `"iconLibrary": "hugeicons"`, so components added with the shadcn CLI use them too. lucide-react is not installed.

Hugeicons icons are data, not components. Render them with `Icon` (`components/common/Icon.tsx`), a thin wrapper over `HugeiconsIcon`:

```tsx
import { Search01Icon } from '@hugeicons/core-free-icons'
import { Icon, type IconData } from '@/components/common/Icon'

<Icon icon={Search01Icon} className="size-4 text-muted-foreground" />

// Passing an icon around: type it as IconData and render it with <Icon icon={…} />.
function Note({ icon }: { icon: IconData }) {
  return <Icon icon={icon} className="size-5" />
}
```

- `Icon` is `aria-hidden` by default, because every icon here sits next to text (lucide did the same). For an icon that stands alone, pass `aria-hidden={false}`, `role="img"` and an `aria-label`; for an icon-only button, keep it hidden and give the button an `sr-only` label, as `dialog.tsx` does.
- Size with `size-*` classes and color with `text-*`; icons draw in `currentColor`. Hugeicons' default stroke is 1.5; `ToolImage` uses 1.25 for its large placeholder.
- The shadcn primitives in `components/ui/` render `Icon` too (close, check, chevrons, sidebar toggle, toast icons).
- Find names by searching the icon site or `node_modules/@hugeicons/core-free-icons/dist/types/`. Many have numbered variants (`ArrowRight01Icon`, `Settings01Icon`); pick one and reuse it for the same meaning.

## `components/common/` — hand-crafted cross-feature components
These are hand-written and use `cn()` with Tailwind classes directly. They do not use `cva`.

`Container` — constrains max width and centers content:
```tsx
const Container = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <div className={cn("mx-auto max-w-7xl px-4", className)}>{children}</div>
)
```

`H1`, `H2`, `H3` — semantic heading wrappers that forward a `className` prop through `cn()`. `H2` makes `className` optional; `H1` and `H3` require it.

`Loader` — accepts a required `className` prop and renders a `div` with those classes applied via `cn()`.

`GlyphField` (default export, client) — a grid of small glyphs (`·`, `+`, `×`) on a canvas that fills its positioned parent (`absolute inset-0`, `pointer-events-none`, `aria-hidden`). The pattern comes from `lib/glyphField.ts` (pure, unit tested): two octaves of value noise drift over the grid, so clusters grow, fade and wander, brighter toward their cores. On its own the field swells and ebbs as a whole (from 1% of cells lit to half the grid within seconds, and nearly empty at the start), so each frame is shifted by `steadyOffset` to keep `COVERAGE` (26%) of the cells lit, the first frame included, before the cursor's lift is added; lit cells reshuffle between `+` and `×` a couple of times a second, and the mouse lifts the field in a patch around it (`CURSOR_RADIUS_REM`, 6rem from its center to where it fades, whatever the cell size; eased in and out). Cells are `0.75rem`, so the grid follows the wide-screen scale. Each glyph is drawn once as a shape (strokes, not a font's thin `×`) and stamped per cell. It reads the pointer from the window, ignores touch, pauses off screen and in hidden tabs, holds a still frame under `prefers-reduced-motion` (the patch still follows the pointer), and stays an empty canvas without a 2D context. Props: `color` (any CSS color; each level draws it at its own opacity); `tools` (Hugeicons icon data: lit cells show one of these in place of `+` and `×`, picked per cell by `toolFor` and kept for about five seconds before some swap; the faintest level stays dots so clusters still fade at their edges; each icon's paths, read by `iconStrokes`, are drawn once as a `Path2D` sprite scaled from its 24-unit box to 78% of the cell, strokes ×1.2 to read at this size; pass a stable array, since a new one redraws the sprites); `cellRem` (the cell size, `0.75` by default; icons need more room). Used by the home hero (`components/home/hero.tsx`) and the auth pages' brand panel, both with `tools={TOOL_GLYPHS}` and `cellRem={TOOL_CELL_REM}` (`components/common/toolGlyphs.ts`: drill, hammer, wrench, axe, shovel, paint roller and tape measure, in 1.25rem cells) at `opacity-50` (`features/auth/components/AuthShell.tsx`), both blaze orange (`#ff6700`, also the default): on the hero's `bg-muted` and on the auth panel's `bg-primary`. Tests give it a fake 2D context, since jsdom can't draw; components that use it mock the module.

## `components/home/` — home page sections
Components specific to the home page (`hero.tsx`, `quick-links.tsx`, `how-it-works.tsx`). Scoped to avoid polluting `common/`. The hero's background is `GlyphField` in an `aria-hidden` `absolute inset-0` wrapper (`data-slot="hero-background"`) at `opacity-50`, so the brightest tools stay under half strength and the pattern stays a background, drawing blaze orange tool icons (`#ff6700`, a fixed color: the theme is all neutrals). The hero is a `bg-muted` panel with dark text, `rounded-[2rem]` on every corner and inset `mx-2` from the page's sides, like a screen inside the screen. `-mt-14` pulls it up under the sticky header (`pt-2` + `h-14`) to 0.5rem from the top, level with the header's panel, which is see-through until the page scrolls (`HeaderBar`), so the logo, buttons and pattern share the hero. Its top padding includes the header's height and equals the bottom padding, so the content is centered in the panel below the header. The hero is `relative isolate overflow-hidden` so it is clipped to the rounded corners, and the content sits above it with `relative`. The home page's tool feed comes from `features/lending/components/PublicToolFeed.tsx`.

## TypeScript rules
- No `any`. Use proper interfaces or `unknown`.
- For shadcn primitives, extend `React.ComponentProps<"element">` (not `ButtonHTMLAttributes`) and combine with `VariantProps<typeof variantsFn>`.
- For common/feature components, inline prop types in the same file unless the type is shared across multiple files — then move it to `types/`.
- Import types with `import type` to keep runtime bundles clean.
- React 19: JSX transform is automatic — no `import React from "react"` needed unless you reference `React.*` directly.

## Imports
Use TypeScript path aliases (`@/`) from `tsconfig.json`. Do not write deep relative import chains.
