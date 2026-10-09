# UI component development

## Prerequisites

- Node.js and pnpm as documented in the root README
- Workspace dependencies installed (`pnpm install`)
- Familiarity with [design system architecture](../architecture/design-system.md)

## Adding a shared shadcn primitive

1. Confirm the component belongs in `packages/ui` (reusable, no business logic).
2. From `packages/ui`, run the CLI against the local `components.json`:

   ```bash
   pnpm dlx shadcn@latest add button
   ```

3. Review the generated file under `packages/ui/src/components/`.
4. Ensure imports use the package’s `cn` helper (`../lib/utils.js` after TypeScript emit).
5. Export the component from `packages/ui/src/index.ts` if it should be part of the barrel.
6. Build the package: `pnpm --filter @project/ui build`
7. Add or update component tests under `packages/ui/src/**/*.test.tsx`

Do not run the CLI from the repository root in a way that scaffolds a new monorepo. Configure the existing workspaces in place.

## Adding an app-local UI block

1. Keep the block in the owning app (`apps/web`, `apps/admin`, or `apps/desktop/src/renderer`).
2. Import primitives from `@project/ui` (or `@project/ui/components/...`).
3. Wire real auth/API handlers — never leave demo block submit handlers.
4. Prefer composition over copying primitive source into the app.

## Updating `components.json`

Keep these fields aligned across configured workspaces:

- `style`, `baseColor`, `iconLibrary`, `tailwind.cssVariables`
- aliases that resolve to **actual** paths and the real package name `@project/ui`

App configs should point `ui` / `utils` aliases at `@project/ui`, while `components` / `lib` remain app-local.

## Design tokens and Tailwind classes

- Edit semantic tokens in `packages/ui/src/styles/globals.css`
- Prefer token-backed utilities (`bg-primary`, `text-muted-foreground`) over one-off hex values
- Ensure each app CSS file includes `@source` coverage for app sources and `packages/ui/src`
- Avoid dynamic class name construction the scanner cannot see

## Theme

Wrap interactive apps with `ThemeProvider` from `@project/ui` in a client provider. Theme toggles are optional per app. Persistence, if enabled, stores only the theme preference.

## Testing

```bash
pnpm --filter @project/ui test
pnpm --filter @project/web test
pnpm --filter @project/admin test
```

Cover variants, disabled states, label association, dialog open/close semantics, and theme token presence where implemented.

### Dev showcase

In development, open `http://localhost:3000/ui-showcase` on the customer app. The route returns 404 in production builds.

## Build checks

```bash
pnpm --filter @project/ui build
pnpm --filter @project/web build
pnpm --filter @project/admin build
pnpm --filter @project/desktop build
```

Verify:

- shared CSS imports resolve
- Tailwind utilities appear for classes used in `@project/ui` and each app
- Electron renderer build includes shared component classes
- no Bootstrap packages appear in `package.json` / lockfile

## Avoid

- Duplicating primitives into every app
- Installing a second CSS framework or component library
- Putting API/auth/db code in `packages/ui`
- Importing shadcn components into Electron main or preload
- Committing CLI output without reviewing dependency and path changes
