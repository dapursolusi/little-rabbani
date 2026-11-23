# Task Packet — TR-09D Post-term evidence refresh

## Classification

- Project: Little Rabbani
- Type: `feature_slice`
- Mode: `autonomous`
- Priority: 9
- Size: S
- Cost ceiling: one implementation pass, one correction cycle
- Branch / worktree: `feat/term-report`

## Outcome

After the term has ended, a teacher can refresh the supporting evidence of a report whose
narrative is **teacher-authored or teacher-edited** (`isEdited = true`): the snapshot is recomputed
over the complete term window while the exact narrative is preserved. Refreshing invalidates a
previous review. Unedited AI-generated reports are sent to regeneration instead, because their
narrative was derived from the earlier evidence and must be regenerated with it.

## Scope

### In scope

- `src/features/report/kid/termly/repositories.ts` — extend `updateTermlyReport`'s `values` type
  with `aggregation: TermlyReportSnapshot`. Only the refresh path passes it; the narrative edit
  path continues not to. The sent-row refusal stays. Update the write-contract test comments if
  needed; no behavior change for existing paths.
- `src/lib/errors/business-error.ts` — add `TermlyRegenerateRequiredError`
  ("Laporan hasil AI perlu dibuat ulang, bukan diperbarui, agar narasi sesuai data terbaru.").
- `src/features/report/kid/termly/services.ts` — `refreshTermlyReportEvidence({kidId, termId})`:
  1. Term exists and has ended (`today > term.endDate`) → else `TermNotEndedError`.
  2. Row exists → else `ReportNotFoundError`; sent → `ReportAlreadySentError`.
  3. `row.isEdited === true` → else `TermlyRegenerateRequiredError`. **Terminology (TR-00A):**
     `isEdited = true` means the narrative is teacher-authored (manual first save) **or**
     teacher-edited (saved over an AI draft) — both qualify for refresh, because in both cases the
     narrative is the teacher's text and no longer depends on the old evidence. Unedited AI drafts
     do not qualify.
  4. Aggregate over `term.startDate → min(term.endDate, today)` (equals the full term post-end)
     via `dcrService.getDcrsWithObservationsByKidAndMonth`; zero DCRs is allowed (zero-safe).
  5. `buildTermlyReportSnapshot` with a fresh `aggregatedAt`.
  6. `updateTermlyReport` with `aggregation`, `reportStatus: draft`, `reviewedAt: null`
     (D3: refresh invalidates review). Narrative untouched.
- `src/features/report/kid/termly/actions.ts` — `refreshTermlyReportEvidence` action (owner gate,
  `parseInput`, discriminated union).
- Tests: refreshes snapshot and preserves narrative; invalidates review; refuses unedited reports;
  refuses before term end; refuses sent; refreshed `period.end === term.endDate`; `isEdited`
  remains true.

### Explicitly out of scope

- Regeneration for AI reports (TR-08 covers it; the error points the teacher to regenerate).
- UI (TR-10E renders the control and confirmation).
- Batch refresh.

## Existing evidence and context

- "After term completion, AI-generated reports must be regenerated to capture the closing
  observation period." and "Manually created reports need an explicit supporting-evidence refresh
  operation that preserves the teacher-authored narrative." — owner decisions (TR-00 §3).- Snapshot construction: `buildTermlyReportSnapshot` (`src/features/report/kid/termly/aggregation.ts:318`).
- Write rules: spec §7.1 — editing the narrative does not replace the snapshot; refresh is the
  deliberate exception, invalidates review (D3).
- Repo: `updateTermlyReport` (`src/features/report/kid/termly/repositories.ts:157`).

## Acceptance criteria

- [ ] Refresh replaces only `aggregation` (plus lifecycle reset); narrative text is byte-identical
      before and after.
- [ ] A reviewed report returns to draft with `reviewedAt = null`.
- [ ] Refreshed snapshot has `period.end === term.endDate` and a new `aggregatedAt`.
- [ ] `isEdited = true` preserved (the narrative is still teacher-authored).
- [ ] Refused before term end, for sent rows, and for unedited AI drafts (specific messages).
- [ ] An AI draft that the teacher edited (`isEdited = true`) qualifies for refresh and keeps its
      edited narrative (terminology per TR-00A correction 8).
- [ ] Existing repository tests still pass; new service tests pass; typecheck, lint pass.

## Domain and data

- Refresh exists so a manual draft written before term end does not ship a preliminary snapshot.
- It never touches the narrative — the teacher's text remains the authority; the numbers catch up.
- It is not available post-send (sent is immutable).

## Project constraints

- Actions parse-only; discriminated union; no `any`; no `console.*`.
- Do not broaden `updateTermlyReport` beyond the one added value key.

## Required approvals and gates

| Gate                    | Required? | Owner | Evidence                       | Status           |
| ----------------------- | --------- | ----- | ------------------------------ | ---------------- |
| Intent and scope        | Yes       | Human | This packet                    | approved (TR-00) |
| Domain/data             | N/A       | —     | Approved (D3, spec §7.1)       | not_applicable   |
| UX                      | N/A       | —     | No UI                          | not_applicable   |
| Execution authorization | Yes       | Agent | Plan                           | pending          |
| Quality evidence        | Yes       | Agent | Tests                          | pending          |
| Human acceptance        | No        | —     | Exercised via TR-10A–F / TR-14 | not_applicable   |

## Execution plan and stop conditions

- Dependencies: TR-09A (manual path exists).
- Verification: `bunx vitest run tests/unit/features/report/termly`, typecheck, lint.
- Stop and ask if: extending `updateTermlyReport` is considered a contract change requiring
  re-approval (the owner approved the refresh in TR-00 §3 / D3).

## Completion

- Status: complete (2026-11-23)
- Delivery evidence: `refreshTermlyReportEvidence` service + owner-gated action; `TermlyRegenerateRequiredError`; `updateTermlyReport` accepts `aggregation`; `tests/integration/report/termly/refresh-lifecycle.test.ts` (8 tests). Termly suite 128/128 green, typecheck clean, lint 0 errors. Full suite 477/477 — also fixed 4 branch-introduced red tests from the report-route move (stale mock export in `tests/unit/app/report/kid/page.test.tsx`, stale `/monthly` href/redirect assertions).
- Human verification handoff: none beyond TR-10.
- Working-memory update: refresh built; TR-10E executable.
- Next action: TR-10A (after TR-04 UX approval).
