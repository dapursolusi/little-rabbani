# Task Packet — TR-05A Snapshot runtime validation parser

## Classification

- Project: Little Rabbani
- Type: `feature_slice` (shared validation boundary)
- Mode: `autonomous`
- Priority: 4 (after TR-07, before every snapshot consumer)
- Size: S
- Cost ceiling: one implementation pass, one correction cycle
- Branch / worktree: `feat/term-report`

## Outcome

One shared runtime parser validates every persisted `termly_kid_report.aggregation` JSONB read.
Every consumer — review eligibility, sending, class overview, individual workspace, guardian
block and share — receives either a validated snapshot or a controlled "invalid" outcome; none
of them parses ad hoc and none of them can crash a page on malformed JSONB.

## Scope

### In scope

- `src/features/report/kid/termly/validation.ts` — new:
  - `termlyReportSnapshotSchema` (zod) mirroring `TermlyReportSnapshot` exactly
    (`src/features/report/kid/termly/types.ts:115`): `version: 1`, `aggregatedAt`, `period`,
    `coverage` (including `tier`), `attendance`, `mood`, `appetite`, `coOccurrence`, `patterns`,
    `themes`, `provenance`.
  - `parseTermlyReportSnapshot(value: unknown): { ok: true; snapshot } | { ok: false }` — never
    throws; invalid input is logged once with `logger.warn` (redacted; no row payload dump beyond
    the failing schema path) and returns `{ ok: false }`.
  - `TermlySnapshotInvalidError` in `src/lib/errors/business-error.ts`
    ("Data ringkasan laporan tidak valid. Buat ulang laporan untuk memperbaikinya.").
- Consumers adopt the parser (their own packets keep ownership of the behavior):
  - TR-09B review: invalid → refuse with `TermlySnapshotInvalidError`.
  - TR-09C send: invalid → refuse with `TermlySnapshotInvalidError` (before the period check).
  - TR-12A overview: invalid → row flagged `snapshotInvalid`, never a fabricated tier.
  - TR-10A workspace: invalid → "data ringkasan tidak tersedia" state, page still renders.
  - TR-11B guardian block/share: invalid → unavailable fallback; share disabled.
- Tests (`tests/unit/features/report/termly/validation.test.ts`): a real snapshot built by
  `buildTermlyReportSnapshot` parses; missing/extra-typed fields, wrong `version`, arrays as
  objects, and `null` all return `{ ok: false }` without throwing; logging path exercised with a
  mocked logger.

### Explicitly out of scope

- Changing the snapshot shape, the table, or the write paths.
- Validation inside any React component (forbidden by this correction — components consume the
  parser result).
- Migration/backfill (the table has no legacy rows).

## Existing evidence and context

- Drizzle `$type<TermlyReportSnapshot>()` is compile-time only; `jsonb` returns whatever was
  stored (`src/db/schema/report.ts:106`).
- Snapshot producer: `buildTermlyReportSnapshot` (`src/features/report/kid/termly/aggregation.ts:318`).
- `zod` is an existing dependency; `parseInput` is action-boundary-only, so this parser is a
  plain function, not an action schema.
- Recorded discrepancy (TR-00 §3 item 6): read validation was folded into TR-11B; TR-00A lifts it
  into this shared slice so guardian-only validation cannot leave other consumers exposed.

## Acceptance criteria

- [ ] Parser exists, is pure, never throws, and returns the discriminated result.
- [ ] All five consumer packets reference `parseTermlyReportSnapshot`; none reimplements it.
- [ ] Invalid snapshot behavior is defined per consumer (refuse / unavailable / disabled) and
      tested at the consumer seam.
- [ ] `logger.warn` used; no `console.*`; no `any`.
- [ ] Tests, typecheck, lint pass.

## Domain and data

- Invalid snapshots have no repair path at read time — the report must be regenerated/refreshed;
  the parser only classifies.
- Absence of a row is a different state than an invalid snapshot; consumers must keep them
  distinct.

## Project constraints

- Server code uses the project logger.
- No `any`; no edits to `src/components/ui/`.

## Required approvals and gates

| Gate                    | Required? | Owner | Evidence                       | Status               |
| ----------------------- | --------- | ----- | ------------------------------ | -------------------- |
| Intent and scope        | Yes       | Human | This packet                    | approved (TR-00A D8) |
| Domain/data             | N/A       | —     | Policy approved (D8)           | not_applicable       |
| UX                      | N/A       | —     | No UI                          | not_applicable       |
| Execution authorization | Yes       | Agent | Plan                           | pending              |
| Quality evidence        | Yes       | Agent | Tests                          | pending              |
| Human acceptance        | No        | —     | Exercised via TR-10A–F / TR-14 | not_applicable       |

## Execution plan and stop conditions

- Dependencies: TR-05 (accepted types).
- Verification: `bunx vitest run tests/unit/features/report/termly`, typecheck, lint.
- Stop and ask if: the schema cannot mirror `TermlyReportSnapshot` without changing the stored
  shape (it must not — the shape is accepted).

## Completion

- Status: **complete** (2026-11-20, commit `8c86f36`)
- Delivery evidence:
  - `src/features/report/kid/termly/validation.ts` — `termlyReportSnapshotSchema` +
    `parseTermlyReportSnapshot` (never throws; `{ ok: true; snapshot } | { ok: false }`; logs only
    the failing schema path).
  - `TermlySnapshotInvalidError` in `src/lib/errors/business-error.ts`.
  - `TermlyEligibilityTier` moved to `termly/constants.ts` (`TERMLY_ELIGIBILITY_TIER`/`_VALUES`),
    re-exported by `types.ts`, so the schema references constants per the TS pattern.
  - `tests/unit/features/report/termly/validation.test.ts` — 8 tests: real builder snapshot (with
    populated runs + co-occurrence pairs), null, missing block, extra-typed field, wrong version,
    arrays-as-objects, mocked-logger path.
  - Verified: `bunx vitest run tests/unit/features/report/termly` — 69 passed (8 files);
    `tsc --noEmit` exit 0; eslint exit 0; prettier clean. Full suite: 413 passed, 4 pre-existing
    failures (stale link/mock tests, identical on clean tree).
- Human verification handoff: none (no user-visible behavior in this slice).
- Working-memory update: parser built; snapshot consumers may proceed.
- Next action: TR-08 (after TR-01 floor approval), or TR-09B once TR-09A lands.
