# Little Rabbani — Project Profile

> Technical reference, not a second instruction entrypoint. Keep concise and factual. `AGENTS.md` contains the high-impact rules; this file contains supporting context that agents consult when relevant.

## 1. Project context

- **Product:** Little Rabbani preschool management application.
- **Current phase in source AGENTS.md:** Active development — V2 rebuild; kid module shipped. Reconfirm against the repository and `temp/working-memory.md` before using this as current status.
- **Team size:** Solo developer.
- **Primary user identified in source:** Preschool owner-operator (Hanifah).
- **Other roles identified in source:** `owner` and `teacher`.

Domain vocabulary, workflows and business rules belong in [`CONTEXT.md`](../../CONTEXT.md), not duplicated here.

## 2. Stack

| Area            | Current project choice from source AGENTS.md              | Notes                                                                                                                                                 |
| --------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Package manager | Bun                                                       | Use `bun run`, `bunx`, `bun add`; do not use npm/pnpm/yarn.                                                                                           |
| Framework       | Next.js App Router                                        | Read the version-specific documentation shipped in `node_modules/next/dist/docs/` before coding; see generated instruction block in root `AGENTS.md`. |
| Rendering       | React Server Components by default                        | Use `"use client"` only when hooks, browser state, or event handlers require it.                                                                      |
| Styling         | Tailwind CSS 4                                            | CSS-first configuration; no `tailwind.config.ts`; do not use `@apply`.                                                                                |
| UI              | shadcn/ui, `base-nova` style, `@base-ui/react` primitives | Prefer the project's custom registry components, then standard shadcn components. Do not hand-edit generated `src/components/ui/`.                    |
| Icons           | Hugeicons                                                 | Follow existing project usage.                                                                                                                        |
| Validation      | Zod                                                       | Used at I/O boundaries; environment validation is in `env.mjs`.                                                                                       |
| Notifications   | Sonner                                                    | Toast feedback on user-facing mutations.                                                                                                              |
| Class merging   | clsx                                                      | No CVA outside generated `ui/` components.                                                                                                            |
| Tables          | `@tanstack/react-table` v9                                | See relevant table patterns and React Compiler gotcha below.                                                                                          |
| Tests           | Vitest and Playwright                                     | Vitest for unit/integration coverage; Playwright for E2E. Vitest uses native `tsconfigPaths` resolution.                                              |
| ORM / database  | Drizzle ORM + Neon Postgres                               | Uses `@neondatabase/serverless`; WebSocket `Pool` driver is required for transactions.                                                                |
| Authentication  | Better Auth + Drizzle adapter                             | Google OAuth and dev-session bypass. Roles currently identified as `owner` and `teacher`.                                                             |

> Verify stack versions against `package.json` and lockfile before making version-sensitive decisions. This profile is sourced from the uploaded project instructions, not a fresh dependency audit.

## 3. Architecture and data flow

### 3.1 Default request/data path

```text
Server Component / Client Form
              |
              v
           Service
              |
              v
          Repository
              |
              v
        Drizzle ORM
              |
              v
          Neon Postgres

Server Action (mutation, parse-only) ----> Service
```

### 3.2 Application boundaries

- **Reads:** Server Components call feature services, generally via `import * as xxxService from '@/features/<feature>/services'`; services call repositories.
- **Mutations:** Server Actions parse and forward inputs to services.
- **Action input:** Each Server Action parses `unknown` input using `parseInput()` from `src/lib/actions/` (Zod-backed).
- **Action responsibility:** Actions are parse-and-forward shells. They do not access `db` and do not call repositories directly.
- **Return contract:** Mutations return the project's discriminated-union result: `{ success: true, message?, data } | { success: false, message, error? }`, using `as const` where required so client forms narrow with `if (!result.success)`.
- **API routes:** Server Actions are used for application mutations. Exceptions in the supplied source are Better Auth's `api/auth/[...all]` and the dev-session helper.
- **Auth routing:** Auth traffic and session/role-based route guarding use `src/proxy.ts`.

Do not infer additional authorization placement rules from this profile.

### 3.3 Unresolved authentication design decision

The placement of authorization checks (`requireOwner` at action level, service level, or a future `roleGate`) was explicitly undecided in the supplied source. Track the active decision in `docs/patterns/violations.md`. Do not silently establish a new convention. Before changing affected code, inspect the current source and relevant decision record; escalate if the task requires choosing the project-wide pattern.

## 4. Source layout and file placement

The following is the documented intended layout from the uploaded AGENTS.md. Inspect the actual tree before creating or moving files.

| Path                                 | Responsibility / convention                                                                                                                                                                                                                                                                      |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/app/`                           | Next.js routes and pages. Route groups such as `(group)/` separate auth/public areas. API routes are limited to auth framework routes and the existing dev-session helper.                                                                                                                       |
| `src/components/`                    | Shared components only; avoid entity-specific components here.                                                                                                                                                                                                                                   |
| `src/components/features/<feature>/` | Components shared by two or more feature verticals, e.g. `term/term-selector.tsx`. This is distinct from `src/features/`, which contains feature-specific vertical code.                                                                                                                         |
| `src/components/layout/`             | Global application shell: sidebar, header, breadcrumbs.                                                                                                                                                                                                                                          |
| `src/components/sections/`           | Shared section blocks such as confirm dialog, empty state, pagination and search input.                                                                                                                                                                                                          |
| `src/components/<concern>/`          | Shared, logic-heavy concerns such as forms and tables.                                                                                                                                                                                                                                           |
| `src/components/ui/`                 | Auto-generated shadcn/base-nova primitives; do not hand-edit.                                                                                                                                                                                                                                    |
| `src/config/`                        | Application configuration, navigation and constants.                                                                                                                                                                                                                                             |
| `src/contexts/`                      | React contexts, e.g. ongoing-term context.                                                                                                                                                                                                                                                       |
| `src/db/`                            | Drizzle schema (one file per entity), selections and seeds.                                                                                                                                                                                                                                      |
| `src/features/<module>/`             | Feature vertical. Default to one flat file per entity concern where practical: `actions.ts`, `services.ts`, `validation.ts`, `types.ts`, `columns.tsx`, `fields.tsx`, `constants.ts`, `navigation.ts`. Split into subdirectories and an index barrel when multiple entities/concerns justify it. |
| `src/features/<module>/<layer>/`     | Nested domain submodules when needed, e.g. `report/kid/` and `report/month/`.                                                                                                                                                                                                                    |
| Feature `actions`                    | Server Action/controller boundary.                                                                                                                                                                                                                                                               |
| Feature `repositories/`              | Feature database access.                                                                                                                                                                                                                                                                         |
| Feature `services/`                  | Feature business logic.                                                                                                                                                                                                                                                                          |
| Feature `validations/`               | Feature input/output validation.                                                                                                                                                                                                                                                                 |
| Feature `components/`                | Feature-specific client components.                                                                                                                                                                                                                                                              |
| Feature `columns` / `fields`         | Table columns and form fields; use `.tsx` only when rendering is needed.                                                                                                                                                                                                                         |
| `src/hooks/`                         | Shared React hooks.                                                                                                                                                                                                                                                                              |
| `src/lib/`                           | Framework/infrastructure glue, including `actions/` (`parseInput`, `requireOwner`), AI, validation, auth and PII utilities.                                                                                                                                                                      |
| `src/types/`                         | Project-wide shared types.                                                                                                                                                                                                                                                                       |
| `src/utils/`                         | Pure reusable helpers.                                                                                                                                                                                                                                                                           |
| `tests/`                             | Vitest tests mirroring `src/`, e.g. `tests/features/<feature>/`, `tests/lib/`, `tests/utils/`; shared fakes in `tests/helpers/`.                                                                                                                                                                 |

## 5. Commands

The source instructions point to `package.json` as the source of truth for scripts. Inspect it before running a command not already known.

```bash
bun install
bun run <script>
```

Additional commands documented in the source instructions:

```bash
bunx shadcn@latest add <component>  # Add a base-nova component; not a package.json script
bunx playwright install            # First-time Playwright browser setup
```

Use the exact scripts in the current `package.json`; do not invent script names.

## 6. Known technical gotchas

### React Compiler / TanStack Table

The source instructions state that React Compiler is enabled (`reactCompiler: true`, React 19). It auto-memoizes values. A documented stable-identity issue exists with the TanStack Table `table` instance: getters may be memoized stale because the instance identity remains stable. The documented workaround is to mirror the relevant state into `useState` and derive UI values from that; `"use no memo"` is a component-level escape hatch. Inspect the current relevant pattern before applying this workaround.

### Server Actions

- `'use server'` must be the first line of every `actions.ts` / `actions/<name>.ts` Server Action module.
- Do not put `'use server'` on a barrel `index.ts` that re-exports functions; Next.js permits only async function exports in a Server Action module.
- The supplied source explains that omitting the directive can cause the server dependency chain to enter the client bundle and fail at runtime with a misleading database connection error.

### Environment and database

- `env.mjs` registers environment variables. Inspect it before changing environment configuration.
- Follow the project's database migration and deployment runbooks, including [`docs/known-issues.md`](../known-issues.md).
- Never infer that a local development database operation is safe for a shared or production Neon database.

## 7. Product and design references

- [`CONTEXT.md`](../../CONTEXT.md): domain vocabulary and business rules.
- [`DESIGN.md`](../../DESIGN.md): visual and UI direction.
- [`docs/adr/`](../adr/): settled architecture decisions; current ADRs referenced by the supplied source include kid+guardian form, identity-only kid and form engine.
- [`docs/patterns/`](../patterns/): project implementation patterns. Read only the relevant pattern.
- [`docs/patterns/violations.md`](../patterns/violations.md): unresolved auth-gating placement and other recorded violations.
- [`docs/known-issues.md`](../known-issues.md): CI, environment, ESLint and database migration gotchas.
- [`docs/runbooks/incident-response.md`](../runbooks/incident-response.md): incident response.
- `src/lib/pii.ts`: `detectPiiField`, `maskPiiFields`, and `maskPiiValue`.
- `env.mjs`: environment variable registration.

## 8. Tool and workflow references

- Graphify and CodeGraph are used by this project for code intelligence. Read [`docs/patterns/graphify-codegraph.md`](../patterns/graphify-codegraph.md) when relevant.
- GitHub Issues in `narasena/little-rabbani` are the project backlog; see [`docs/agents/issue-tracker.md`](../agents/issue-tracker.md).
- Canonical triage labels are `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, and `wontfix`; see [`docs/agents/triage-labels.md`](../agents/triage-labels.md).
- Deployment dashboard referenced by the source instructions: [Vercel project](https://vercel.com/narasena/little-rabbani).

## 9. Maintenance

Update this profile only when a durable project fact changes: stack, architecture, data flow, file placement, commands, known gotchas or source-of-truth links. Do not add temporary task status here; use the existing `temp/working-memory.md`. Do not copy domain or design specifications into this document.
