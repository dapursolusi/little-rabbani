# Task Packet — TR-12A Term report overview read model

## Classification

- Project: Little Rabbani
- Type: `feature_slice`
- Mode: `autonomous`
- Priority: 9
- Size: M
- Cost ceiling: one implementation pass, one correction cycle
- Branch / worktree: `feat/term-report`

## Outcome

A service that returns, for one term (optionally one class), every enrolled child with their
termly report situation: tier, generation availability, report lifecycle, and the send-blocking
reason. One read feeds the class list UI (TR-12B) and its summary counts.

## Scope

### In scope

- `src/features/report/termly/overview.ts` (or `src/features/report/kid/termly/overview.ts` —
  choose the existing convention: report-level read models live in `report/<scope>/services.ts`,
  e.g. `report/month/services.ts`; use `src/features/report/term/services.ts`):
  `getTermlyReportOverview({termId, classSessionId?})`:
  1. Term exists → else `AppError` with "Batch tidak ditemukan".
  2. Enrollments for the term (and class) via `kidEnrollmentService.getKidsEnrollments`.
  3. DCR counts per class via `dcrService.getObservationCountsByKidForMonth` (term window
     `term.startDate → min(term.endDate, today)`; the helper is window-generic despite its name).
  4. Reports in bulk — **add** `findManyByTerm({termId, kidIds})` to
     `src/features/report/kid/termly/repositories.ts` (mirror `findManyByTermMonth`), returning
     `kidId, reportStatus, isEdited, aggregation` (aggregation is needed for tier + snapshot
     completeness).
  5. Per child derive: `tier` (from the persisted snapshot when a report exists; otherwise a
     projected tier from observation counts — see below), `ready` (generation would be allowed),
     `generationOpensOn`, `snapshotComplete` (`aggregation.period.end === term.endDate`),
     `sendBlockedReason` for existing reports.
  - Projected tier for report-less children cannot reuse the exact aggregation (co-occurrence and
    patterns need observations). Use the eligibility gates on the data we have:
    `capturePercent = observationDays / dcrDays` and `presentDays`. `getObservationCountsByKidForMonth`
    returns observation row counts, not present-day counts — **extend it** only if the read model
    truly needs present days; otherwise mark report-less children with `ready = dcrDays > 0` and
    defer the precise tier to the workspace/generation guard. Prefer the smallest read that keeps
    the list honest: show "Belum ada laporan" plus a ready flag, not a fabricated tier.
- Types in `src/features/report/termly/types.ts` (new, alongside `report/types.ts` precedent):
  `TermlyOverviewKid`, `TermlyOverviewSummary`, `TermlyOverview`.
- Tests: summary counts consistency (kids derived once), class filter, kids with no enrollment
  excluded, `sendBlockedReason` precedence (not reviewed → term not ended → stale snapshot),
  empty term returns empty lists.

### Explicitly out of scope

- Any UI (TR-12B).
- Batch generation (TR-13A).
- New aggregate SQL beyond the one `findManyByTerm` query.
- Persisting a tier for report-less children.

## Existing evidence and context

- Monthly read-model precedent: `getClassMonthlyReportOverview` (`src/features/report/month/services.ts:79`)
  — same shape, same summary derivation, one bulk report query.
- Report statuses/tiers: `TERMLY_REPORT_STATUS`, `TermlyEligibilityTier`.
- Send guard rules to mirror (TR-09C).
- Generation availability: `generationOpensOn(term)` (TR-08).

## Acceptance criteria

- [ ] Returns every enrolled child of the term (and class filter when given), with report status
      or null, `isEdited`, `snapshotComplete`, `generationOpensOn`, `isTermEnded`.
- [ ] Summary: total, withReport, eligibleWithoutReport, insufficientWithoutReport — derived from
      the same rows the list uses (cannot disagree).
- [ ] Bulk reads only: one counts query per class session + one report query; no per-child query.
- [ ] `sendBlockedReason` matches the TR-09C guard order for existing non-sent reports.
- [ ] Tests, typecheck, lint pass.

## Domain and data

- The overview is authorization-scoped by the enrollment query (term/class), like monthly.
- It never writes; it never triggers generation.

## Project constraints

- Validation at the boundary via `parseInput` (mirror monthly's schema with `'all'`/`''` class).
- No `any`; no `console.*`; follow repository conventions (`repositories.ts` flat file).

## Required approvals and gates

| Gate | Required? | Owner | Evidence | Status |
| --- | --- | --- | --- | --- |
| Intent and scope | Yes | Human | This packet | approved (TR-00) |
| Domain/data | N/A | — | No contract change | not_applicable |
| UX | N/A | — | No UI | not_applicable |
| Execution authorization | Yes | Agent | Plan | pending |
| Quality evidence | Yes | Agent | Tests | pending |
| Human acceptance | No | — | Exercised via TR-12B | not_applicable |

## Execution plan and stop conditions

- Dependencies: TR-08 (tier helper, generation availability).
- Verification: `bunx vitest run tests/unit/features/report`, typecheck, lint.
- Stop and ask if: an honest overview requires present-day counts (a new aggregate query) — the
  packet deliberately avoids inventing a tier for report-less children.

## Completion

- Status:
- Delivery evidence:
- Human verification handoff: none beyond TR-12B.
- Working-memory update: overview read model built; TR-12B executable.
- Next action: TR-12B.
