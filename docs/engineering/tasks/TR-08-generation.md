# Task Packet — TR-08 Single-child generation and regeneration

## Classification

- Project: Little Rabbani
- Type: `feature_slice`
- Mode: `gated` (blocked on the TR-01 owner approval for the volume floor)
- Priority: 5
- Size: M
- Cost ceiling: one implementation pass, one correction cycle
- Branch / worktree: `feat/term-report`

## Outcome

A teacher can generate (first time) or regenerate (replace) one child's termly report through a
Server Action. The draft is the formatted AI narrative and its matching aggregation snapshot,
persisted atomically. Guards enforce enrollment, term-start availability (D1), DCR existence,
tier eligibility, and sent-immutability.

## Scope

### In scope

- Apply the owner-approved `MIN_PRESENT_OBSERVATIONS = 10` (approved 2026-11-20, TR-01;
  see `docs/specs/termly-volume-analysis.md`) to
  `src/features/report/kid/termly/constants.ts:37` (replace `null`; update the comment to
  record the approval date, the provisional framing — not a calibrated threshold — and the
  January 2027 revisit after Batch II 2026 completes).
- New error classes in `src/lib/errors/business-error.ts`:
  `FutureTermReportError`, `TermlyGenerationNotOpenError` (D1), `TermlyInsufficientCoverageError`.
  Reuse `KidNotEnrolledError`, `NoDcrsError({ term: true })`, `ReportAlreadySentError`.
- `src/features/report/kid/termly/aggregation.ts` — add a pure helper
  `generationOpensOn(term): string` returning the later of `term.startDate` and
  `YYYY-MM-01` of the month containing `term.endDate`; unit-test it (month boundary, term starting
  inside the final month, already-ended term).
- `src/features/report/kid/termly/services.ts` — `generateTermlyReport({kidId, termId})`:
  1. term exists and has started → else `FutureTermReportError`.
  2. today ≥ `generationOpensOn(term)` → else `TermlyGenerationNotOpenError` (D1).
  3. existing report is not sent → else `ReportAlreadySentError` (before the provider call).
  4. live enrollment → else `KidNotEnrolledError` (reuse
     `dcrService.getDcrsWithObservationsByKidAndMonth`, which throws it).
  5. DCR days > 0 → else `NoDcrsError({ term: true })`.
  6. tier is not manual (tier from the snapshot computed in this call) → else
     `TermlyInsufficientCoverageError`.
  7. aggregate → build evidence (`child`, `period` with `asOf = aggregatedAt`) → AI → format →
     `upsertTermlyReport` with narrative + snapshot together.
  8. empty upsert result → `ReportAlreadySentError` (concurrent send).
  - `isEdited` semantics: generation writes `isEdited: false`.
- `src/features/report/kid/termly/actions.ts` — `'use server'`; `generateTermlyReport` action
  with `requireReportEditor` (owner-only, session id unused here) and `parseInput`; return the
  project's discriminated union.
- Tests: unit tests for `generationOpensOn`; lifecycle tests for the service with mocked
  collaborators (in-memory store via `tests/helpers/termly-report-store.ts`, mocked AI, mocked
  DCR/kid-enrollment services): first generation inserts, regeneration replaces narrative +
  snapshot together, sent refuses before the provider call, pre-open date refused, manual tier
  refused, no-DCR refused, provider failure leaves an existing report intact.

### Explicitly out of scope

- Manual first save (TR-09A), review (TR-09B), send (TR-09C), evidence refresh (TR-09D).
- UI and pages.
- Batch orchestration (TR-13A).
- Any change to the repo contract (TR-05 accepted).

## Existing evidence and context

- Repo contract (accepted): `src/features/report/kid/termly/repositories.ts` —
  `findTermlyReportRow`, `insertTermlyReportIfMissing`, `upsertTermlyReport`,
  `updateTermlyReport` (sent-immutable at SQL level).
- Aggregation contract (accepted): `aggregateTermlyReport`, `buildTermlyReportSnapshot`,
  `eligibilityTier` in `src/features/report/kid/termly/aggregation.ts`.
- Snapshot parser: `parseTermlyReportSnapshot` (TR-05A) — the tier read for review/send comes
  from the validated snapshot; generation itself computes the tier from this call's live
  aggregation (the snapshot does not exist yet).
- DCR read reuse: `dcrService.getDcrsWithObservationsByKidAndMonth` (`src/features/daily-class-report/services/dcr.ts:50`)
  — resolves the live enrollment class itself.
- Kid basic info: `kidService.getKidBasicInfo` (used by monthly aggregation).
- Monthly precedent: `src/features/report/kid/monthly/services.ts:40` (`generateMonthlyReport`),
  `src/features/report/kid/monthly/actions.ts`.
- Spec: §2.1, §3, §3.1, §3.2 guard order, §4, §7.1. Deltas D1, D3 in the backlog.

## Acceptance criteria

- [ ] First generation creates one row with formatted narrative, `reportStatus = draft`,
      `isEdited = false`, and a snapshot whose `period.end` equals the clipped window end.
- [ ] Regeneration on the same kid/term replaces narrative and snapshot in one write and resets
      lifecycle to draft (repository already does this; the service must pass both values).
- [ ] A sent report is refused server-side before any provider call; the action returns
      `success: false` with the public message.
- [ ] Before `generationOpensOn(term)` the action is refused with the D1 message, even though the
      term has started.
- [ ] Manual-tier and zero-DCR results are refused with their specific messages.
- [ ] A provider failure (thrown) leaves any existing draft untouched.
- [ ] `requireReportEditor` rejects non-owner sessions.
- [ ] Unit/lifecycle tests pass; typecheck, lint pass.

## Domain and data

- One report per `(kid, term)`; snapshot mandatory on every create path.
- Tier is evaluated from this call's snapshot (tier request-level), then persisted inside
  `coverage.tier` for audit.
- `asOf` in evidence and `aggregatedAt` in the snapshot are the same instant.

## Project constraints

- Actions parse-only; no `db` import in actions.
- Sent rows immutable; write guards in SQL (already present) stay authoritative.
- `logger` for server errors, no `console.*`; no `any`.

## Required approvals and gates

| Gate                    | Required? | Owner | Evidence                                     | Status                                               |
| ----------------------- | --------- | ----- | -------------------------------------------- | ---------------------------------------------------- |
| Intent and scope        | Yes       | Human | This packet                                  | approved (TR-00)                                     |
| Volume floor value      | Yes       | Human | TR-01 analysis doc                           | approved 2026-11-20 (provisional `10`; applied here) |
| Domain/data             | N/A       | —     | Contract approved; floor applied as approved | not_applicable                                       |
| UX                      | N/A       | —     | No UI in this slice                          | not_applicable                                       |
| Execution authorization | Yes       | Agent | Plan below                                   | passed                                               |
| Quality evidence        | Yes       | Agent | Tests, typecheck                             | passed                                               |
| Human acceptance        | No        | —     | Exercised via TR-10A–F / TR-14               | not_applicable                                       |

## Execution plan and stop conditions

- Verification:
  `bunx vitest run tests/unit/features/report/termly tests/integration/report/termly`, typecheck,
  lint.
- Stop and ask if: TR-01's approved value conflicts with the percentage gates in a way that makes
  real data ineligible; the D1 boundary differs from the recorded definition; a needed error shape
  would change the shared `ActionResult` contract.

## Completion

- Status: **complete** (2026-11-23).
- Delivery evidence: `MIN_PRESENT_OBSERVATIONS = 10` applied (constant narrowed to `number`;
  dead `null` branch removed from `eligibilityTier`); `generationOpensOn` added to
  `termly/aggregation.ts` (3 unit tests: month boundary, term starting inside the final month,
  ended term); `FutureTermReportError`, `TermlyGenerationNotOpenError(opensOn)` (D1 message
  "Laporan AI dapat dibuat mulai …"), `TermlyInsufficientCoverageError` added; `termly/services.ts`
  `generateTermlyReport` with the packet's guard order; `termly/actions.ts` owner-gated action.
  Verification: `bunx vitest run tests/unit/features/report/termly tests/integration/report/termly`
  → 85 passed (12 new lifecycle tests); `bunx tsc --noEmit` exit 0; lint 0 errors (warnings only,
  pre-existing); prettier clean. Two-axis review applied: dead window guard removed, regeneration
  test now asserts draft/reviewedAt cleared/isEdited false.
- Known limitation carried forward (owner note in TR-01/working memory, **not changed here**):
  `hasKidEnrollment` filters only `deletedAt`, so a `waiting`/`cancelled` enrollment is reportable.
  Changing it would alter monthly behavior too; needs an explicit decision.
- Human verification handoff: run `generateTermlyReport` via the future workspace or a temporary
  action call in dev; confirm tier message/behavior.
- Working-memory update: generation built; TR-09A/TR-12A/TR-13A executable.
- Next action: TR-09A.
