<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Little Rabbani — Agent Instructions

These are the project's high-impact, agent-neutral rules. Read only the linked project documentation relevant to the task. Do not treat this file as a complete project specification.

## Project context

- Product context, current phase, primary users, stack, architecture and commands: [`docs/engineering/PROJECT_PROFILE.md`](docs/engineering/PROJECT_PROFILE.md).
- Domain vocabulary and business rules: [`CONTEXT.md`](CONTEXT.md).
- Visual/UI direction: [`DESIGN.md`](DESIGN.md).
- Settled architecture decisions: [`docs/adr/`](docs/adr/).
- Implementation patterns: [`docs/patterns/`](docs/patterns/). Read only the relevant pattern.
- Known issues and unresolved technical decisions: [`docs/known-issues.md`](docs/known-issues.md) and [`docs/patterns/violations.md`](docs/patterns/violations.md).
- Current project status and priorities: existing [`temp/working-memory.md`](temp/working-memory.md). This is the single working-memory file; do not create a competing one.

## Non-negotiable project rules

1. Inspect the relevant source, tests, configuration and project documentation before changing code. Source and tests show current implementation; requirements and ADRs show intended behavior. Report conflicts instead of silently choosing one.
2. Use **Bun only**: `bun run`, `bunx`, and `bun add`. Never use `npm`, `npx`, `pnpm` or `yarn`.
3. Use the existing shadcn/ui base-nova components and custom registries for UI. Prefer existing project components. Do not introduce another component system without approval.
4. Responsive behavior is required. Check mobile and desktop layouts for user-facing UI changes.
5. Use Sonner toast feedback for user-facing mutations.
6. Check `env.mjs` before adding or changing environment variables. Add only variables required by the approved feature.
7. Every page must export `metadata`, using `baseMetadata` from `@/lib/metadata`.
8. Never use `any`; use `unknown` or a proper type.
9. In server code, use the project logger (`src/lib/logger.ts`, Pino with redaction). Do not use `console.log` or `console.error`.
10. Do not use `@apply` in CSS; this project uses Tailwind CSS 4.
11. Do not edit `src/components/ui/`; these base-nova shadcn components are auto-generated.
12. Do not refactor working, unrelated legacy code. Make the smallest complete change within the approved task.
13. Follow established project patterns. Promote a new pattern into `docs/patterns/` only after it proves reusable; promote it into this file only when it becomes a high-impact project-wide invariant.
14. When a task changes project behavior or implementation status, update only the relevant parts of `temp/working-memory.md` before ending the session. Do not turn it into a session diary.

## Architecture guardrails

The normal data path is:

```text
Server Component / Client Form
          -> Service -> Repository -> Drizzle -> Neon
Server Action (mutation, parse-only) ------^
```

- Server Components that need feature data call feature services; services call repositories.
- Server Actions are parse-and-forward shells. They parse `unknown` input with `parseInput()` from `src/lib/actions/`, call the appropriate service, and return the project's discriminated-union result. They do not access `db` or call repositories directly.
- Preserve the existing result contract: `{ success: true, message?, data } | { success: false, message, error? }` (`as const`) unless an approved contract change says otherwise.
- Do not invent new API routes. Server Actions are the application mutation/API mechanism except Better Auth's `api/auth/[...all]` and the existing dev-session helper.
- Auth traffic and route guarding currently use `src/proxy.ts`. Authentication gating placement inside actions/services is an unresolved design decision. Check `docs/patterns/violations.md`; do not establish a new convention or expand auth enforcement placement without approval.
- Consult `docs/engineering/PROJECT_PROFILE.md` for detailed architecture and file-placement guidance.

## Before asking the human

Ask or escalate when a decision materially changes user-visible behavior, business rules, authorization, data semantics, schema, environment management, dependencies, architecture or production safety. For ordinary reversible implementation choices, follow established patterns, state a reasonable assumption when useful, and proceed.

If blocked after two materially different attempts, stop, record evidence and the blocker, and ask for direction. Do not repeat minor variations indefinitely.

## Task and delivery workflow

- Follow the global agent protocol and the `engineering-delivery` workflow when available.
- Every non-trivial engineering task, including every sequential backlog packet, MUST invoke `engineering-delivery` before investigation or implementation. Other workflow skills are subordinate and may only provide techniques within its approved execution plan. They must not replace or bypass its gates.
- For non-trivial feature work, prepare a scoped task packet using [`docs/engineering/templates/TASK_PACKET_TEMPLATE.md`](docs/engineering/templates/TASK_PACKET_TEMPLATE.md).
- For a multi-slice phase, use [`docs/engineering/templates/SEQUENTIAL_BACKLOG_TEMPLATE.md`](docs/engineering/templates/SEQUENTIAL_BACKLOG_TEMPLATE.md) after the scope and feature order are agreed.
- The 13-layer project quality matrix is not instantiated yet. Do not invent its canonical layer names. Use the canonical source when it is supplied.
- Report exact checks actually run, relevant diff findings, unverified behavior and the human verification steps. Never claim verification that was not performed.

## Claude Code-specific instructions

Claude Code subagent mappings and tool-specific instructions live in the repository's `CLAUDE.md` and `.claude/`. They are deliberately not repeated here.
