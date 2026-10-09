# 0012 — Tailwind CSS and shadcn/ui design system

## Status

Accepted

## Context

M1–M9 established the monorepo, infrastructure, API, authentication, customer portal, and admin authorization shell. Frontend apps used ad hoc CSS with duplicated layout and control styles. The product needed one maintainable UI foundation across `apps/web`, `apps/admin`, and the Electron renderer without introducing a second monorepo or competing component frameworks.

## Decision

1. **Tailwind CSS v4** is the only styling utility framework.
2. **shadcn/ui** (new-york style, Lucide icons, CSS variables) is the component and UI-block foundation.
3. **`packages/ui` (`@project/ui`)** is the sole shared source of reusable UI primitives and semantic design tokens.
4. **Bootstrap is explicitly excluded**, along with Material UI, Chakra UI, Mantine, and other competing UI frameworks.
5. Shared UI remains **presentation-only** — no auth secrets, API clients, database, Redis, queue, or authorization logic in `@project/ui`.
6. Domain-specific blocks stay in their owning applications; apps compose shared primitives with real M6–M9 services.

### Compatibility rationale

- Next.js 15 and React 19 are compatible with Tailwind CSS v4 PostCSS integration.
- The Electron renderer uses Vite 7 with `@tailwindcss/vite`.
- shadcn components are vendored as source with Radix primitives and CVA, matching the repository’s React 19 peer range.
- The existing monorepo was configured in place; `shadcn init --monorepo` was not used to replace the repository.

## Consequences

- Customer and admin UIs migrate to shared tokens and primitives while preserving Better Auth and admin authorization behavior.
- Future milestones reuse `@project/ui` without rebuilding styling infrastructure.
- Developers add shared components via the shadcn CLI against `packages/ui/components.json`, and keep app blocks local.
- Architecture and dependency rules continue to forbid `@project/ui` depending on apps or server packages.
