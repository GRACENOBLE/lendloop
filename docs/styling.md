---
topic: styling
last_verified: 2026-12-05
sources:
  - app/globals.css
  - components/layout/header.tsx
  - e2e/viewport-scale.spec.ts
  - postcss.config.mjs
---

# Styling

## Framework
Tailwind CSS v4. No `tailwind.config.js` — v4 uses CSS-first configuration.

## Imports
`app/globals.css` imports four stylesheets in this order:
```css
@import "tailwindcss";
@import "tw-animate-css";
@import "shadcn/tailwind.css";
@import "@clerk/ui/themes/shadcn.css";
```

The last one styles Clerk's components to match the `shadcn` theme passed to `ClerkProvider` in `app/layout.tsx` (see [auth.md](auth.md)).

`globals.css` must be imported in `app/layout.tsx`.

## Dark mode
Dark mode uses the `.dark` class selector, not a media query. The custom variant is declared at the top of `globals.css`:
```css
@custom-variant dark (&:is(.dark *));
```
Add the `dark` class to the `<html>` element to activate dark mode. Do not use `@media (prefers-color-scheme: dark)`.

## Theme tokens (`@theme inline`)
All design tokens are declared in `@theme inline` in `globals.css`. They map Tailwind utility names to the raw CSS custom properties defined in `:root` and `.dark`:

**Color tokens** (each has a `-foreground` counterpart where applicable):
- `--color-background`, `--color-foreground`
- `--color-card`, `--color-card-foreground`
- `--color-popover`, `--color-popover-foreground`
- `--color-primary`, `--color-primary-foreground`
- `--color-secondary`, `--color-secondary-foreground`
- `--color-muted`, `--color-muted-foreground`
- `--color-accent`, `--color-accent-foreground`
- `--color-destructive`
- `--color-border`, `--color-input`, `--color-ring`
- `--color-chart-1` through `--color-chart-5`
- `--color-sidebar`, `--color-sidebar-foreground`, `--color-sidebar-primary`, `--color-sidebar-primary-foreground`, `--color-sidebar-accent`, `--color-sidebar-accent-foreground`, `--color-sidebar-border`, `--color-sidebar-ring`

**Radius tokens** (derived from base `--radius: 0.625rem`):
- `--radius-sm` = `calc(var(--radius) * 0.6)`
- `--radius-md` = `calc(var(--radius) * 0.8)`
- `--radius-lg` = `var(--radius)`
- `--radius-xl` = `calc(var(--radius) * 1.4)`
- `--radius-2xl` = `calc(var(--radius) * 1.8)`
- `--radius-3xl` = `calc(var(--radius) * 2.2)`
- `--radius-4xl` = `calc(var(--radius) * 2.6)`

**Font tokens:**
- `--font-sans: var(--font-sans)`
- `--font-mono: var(--font-geist-mono)`
- `--font-heading: var(--font-sans)`

## Color space
All raw color values in `:root` and `.dark` use `oklch(...)`. Example:
```css
:root {
  --primary: oklch(0.205 0 0);
  --destructive: oklch(0.577 0.245 27.325);
}
```

## Base layer
`@layer base` in `globals.css` applies defaults globally:
```css
@layer base {
  * {
    @apply border-border outline-ring/50;
  }
  body {
    @apply bg-background text-foreground;
  }
  html {
    @apply font-sans;
  }
}
```

## Toaster theming
The `.toaster` block wires shadcn/sonner toast colors to the shared token system:
```css
.toaster {
  --normal-bg: var(--popover);
  --normal-text: var(--popover-foreground);
  --normal-border: var(--border);
  --border-radius: var(--radius);
}
```

## Wide screens: viewport scale
Layouts are authored for screens up to 1280px (`80rem`, the `Container`'s `max-w-7xl`). Past that, `globals.css` grows the root font size instead of leaving empty margins:

```css
@supports (width: calc(100vw / 80rem * 1px)) {
  html {
    font-size: calc(100% * clamp(1, 0.5 + 100vw / 160rem, 1.3));
  }
}
```

| Viewport | Scale | Root font size |
|---|---|---|
| ≤ 1280px | 1 | 16px |
| 1600px | 1.125 | 18px |
| 1920px | 1.25 | 20px |
| ≥ ~2100px | 1.3 (cap) | 20.8px |

It is the same curve as the portfolio project's `--viewport-scale` (half the viewport's rate, capped at 1.3), applied differently: the portfolio zooms a wrapper with CSS `zoom`, this scales `rem`.
- Everything sized in `rem` grows together: Tailwind spacing, text, max widths and container queries, and also portalled popovers, dialogs, `Select` menus and Clerk's UI, which a zoomed wrapper would miss.
- `vh`/`svh` units (the dashboard sidebar's `h-svh`) and media-query breakpoints still mean the real viewport. Inside a zoomed wrapper they would be multiplied too.
- Size things in `rem` (Tailwind's scale) so they follow; `px` values (borders, hairlines) stay fixed on purpose.
- The scale is written out on `html` rather than kept in a custom property. On `<html>`, `rem` is the browser default; anywhere else it is the scaled size, so the same expression would give a different answer. Registering a `<number>` property with `@property` doesn't help either: Chromium rejects this `clamp()` for it and falls back to the initial value.
- `100%` keeps the visitor's own browser font-size setting. Browsers without length division in `calc()` stay at 100%.
- `Header` uses the same `Container` (`sm:px-8`) as the page, so its logo and buttons line up with the content at every scale.

`e2e/viewport-scale.spec.ts` checks the root font size at 390, 1280, 1600, 1920 and 2560px, and that the home page never scrolls sideways.

## PostCSS
Config in `postcss.config.mjs`. Uses `@tailwindcss/postcss` plugin. Do not modify unless adding a non-Tailwind PostCSS plugin.

## Rules
- Tailwind classes only — no CSS modules, no styled-components, no inline `style={}`.
- New design tokens go in `globals.css` under `@theme inline`, not in a config file.
- Size with Tailwind's `rem`-based scale so wide screens scale it (see [Wide screens](#wide-screens-viewport-scale)); avoid `px` except for hairlines.
- Always use semantic tokens (`bg-background`, `text-foreground`, `bg-primary`) over raw color utilities (`bg-white`, `text-gray-900`) so dark mode works automatically.
- Do not use `@media (prefers-color-scheme: dark)` — the project uses class-based dark mode exclusively.
