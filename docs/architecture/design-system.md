# Design system

## Summary

The product UI is built on three layers:

1. **Tailwind CSS** — styling, layout, responsive utilities, and theme tokens
2. **shadcn/ui** — accessible component primitives and higher-level UI blocks
3. **`@project/ui`** — the shared workspace package that owns reusable components and semantic design tokens

Applications (`apps/web`, `apps/admin`, Electron renderer in `apps/desktop`) consume `@project/ui`. They own routing, authentication, authorization, API calls, and domain-specific UI blocks.

## Why Tailwind CSS

Tailwind is the only styling utility framework in the monorepo. It provides:

- consistent spacing, typography, and responsive layout
- CSS-variable-driven semantic tokens that match shadcn/ui theming
- predictable source detection across workspace packages (`@source`)

**Bootstrap is not used.** Do not install Bootstrap CSS, Bootstrap React packages, or Bootstrap utilities. Do not introduce Material UI, Chakra UI, Mantine, or another competing component/styling framework.

## Why shadcn/ui

shadcn/ui supplies accessible primitives (often Radix-based) as **source code** inside the repository. Components are customized in place, versioned with the monorepo, and updated via the CLI when needed.

UI blocks (login shells, admin nav compositions, account sections) may start from official blocks, but:

- reusable primitives live in `packages/ui`
- domain-specific blocks stay in the owning app
- demo handlers and mock data must be replaced with real M6–M9 services

## Role of `packages/ui` (`@project/ui`)

`@project/ui` is the sole shared UI package. It provides:

- canonical stylesheet: `@project/ui/globals.css`
- semantic light/dark tokens
- `cn()` and component variants (CVA)
- shared primitives (Button, Input, Dialog, Table, …)
- compositions that remain presentation-only (FormField, PasswordInput, EmptyState, StatusLabel, Spinner)
- optional `ThemeProvider` / `useTheme`

It must **not** contain Better Auth server code, API clients, database/Redis/queue access, admin authorization logic, billing, or AI providers.

## Component ownership

| Kind                         | Location                    |
| ---------------------------- | --------------------------- |
| Shared primitives / tokens   | `packages/ui`               |
| Customer auth/account blocks | `apps/web`                  |
| Admin login/shell blocks     | `apps/admin`                |
| Desktop renderer UI          | `apps/desktop/src/renderer` |

Do not import Next.js `Link` or Electron main/preload APIs into `@project/ui`.

## Tailwind version

The monorepo uses **Tailwind CSS v4** with:

- `@import "tailwindcss"` and `@theme inline` in the shared stylesheet
- `@tailwindcss/postcss` for Next.js apps
- `@tailwindcss/vite` for the Electron renderer
- `@source` directives so classes in `packages/ui` and each app are detected

Do not copy Tailwind v3 `tailwind.config.js` content arrays into this setup unless a documented compatibility constraint requires it.

## shadcn `components.json`

Configured workspaces:

- `packages/ui/components.json` — shared primitives target
- `apps/web/components.json`
- `apps/admin/components.json`
- `apps/desktop/components.json`

Conventions:

- style: `new-york`
- base color: `neutral`
- icon library: `lucide`
- CSS variables: enabled
- aliases use `@project/ui` (not placeholder `@workspace/ui`)

## Shared stylesheet architecture

`packages/ui/src/styles/globals.css` owns:

- Tailwind + animation imports
- light and dark CSS variables
- `@theme inline` color/radius mappings
- base focus and reduced-motion rules

Each app imports it once:

```css
@import '@project/ui/globals.css';
```

Apps may add small layout helpers (for example `.public-shell`) but must not redefine semantic token values.

## Theme strategy

- Light and dark semantic tokens are defined on `:root` and `.dark`
- Default preference is `system` via `ThemeProvider`
- Theme preference storage is optional and must not touch auth/session data
- Avoid hydration mismatches; do not read `localStorage` during server module init

## Customization policy

- Prefer official shadcn implementations as the starting point
- Keep accessibility behavior intact
- Document intentional deviations near the component or in this file
- Update component tests when variants or semantics change

## Electron renderer

Only the renderer may import `@project/ui`. Main and preload stay free of React UI and shared component CSS pipelines. Vite loads Tailwind via `@tailwindcss/vite` and resolves `@project/ui` for the renderer bundle.

## Accessibility conventions

- Semantic HTML and labeled form controls
- Visible `:focus-visible` styles
- Dialog/dropdown keyboard behavior via Radix primitives
- Status messaging through roles (`alert` / `status`)
- Do not rely on color alone for errors or status
- Honor `prefers-reduced-motion`

## Package exports

Stable public surfaces include:

- `@project/ui` — barrel of shared components/utilities
- `@project/ui/globals.css` — shared stylesheet
- `@project/ui/components/*` — direct component entry points
- `@project/ui/lib/utils` — `cn` helper

Consumers should not deep-import private implementation paths outside these exports.
