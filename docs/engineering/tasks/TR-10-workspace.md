# Task Packet — TR-10 Kid termly report workspace (loader + lifecycle editor)

## Classification

- Project: Little Rabbani
- Type: `feature_slice`
- Mode: `gated` (requires TR-04 UX approval)
- Priority: 10
- Size: L — **recommended split if review shows two cohesive operations**; the loader and the
  panel cannot ship separately (a loader with no consumer is unverifiable), so the split, if
  needed, is "loader + read-only panel" then "mutations wiring".
- Cost ceiling: one implementation pass, one correction cycle
- Branch / worktree: `feat/term-report`

## Outcome

Opening `/dashboard/report/kid/[id]/termly?termId=…` shows a working termly report workspace for
one child: enrollment/term selector, live aggregation summary (coverage, attendance, mood,
appetite, co-occurrence, runs, themes), tier and generation availability, narrative
editor/preview, and the full lifecycle (generate/regenerate, save, review, send, evidence refresh)
with correct disabled states and confirmations.

## Scope

### In scope

- `src/features/report/kid/termly/services.ts` — `getKidTermlyReportPage({kidId, termId})`:
  - enrolled terms (`getKidEnrolledTerms`); requested term validated against them, fallback to the
    term containing today, else the latest ended/ongoing enrolled term.
  - term row (`termService.getTermById`), kid basic info, existing report row
    (`findTermlyReportRow`).
  - live aggregation via `dcrService.getDcrsWithObservationsByKidAndMonth` over
    `term.startDate → min(term.endDate, today)` + `aggregateTermlyReport`.
  - generation availability: `today >= generationOpensOn(term)` (TR-08 helper), term ended,
    `term.endDate`.
  - returns `{ enrolledTerms, selectedTerm, kid, aggregation, report, generationOpensOn,
    isTermEnded }`.
- `src/app/(auth)/dashboard/report/kid/[id]/termly/page.tsx` — real page: `metadata`
  (`baseMetadata`, title "Laporan Triwulanan Anak"), `maxDuration = 120`, canonicalizing redirect
  when `termId` is missing/invalid, `EmptyState` for no enrollments, renders the client component.
- `src/features/report/kid/termly/components/client.tsx` — replace the placeholder
  (`This is Termly Kid Report Page`); term selector over enrolled terms, live aggregation summary,
  `TermlyReportPanel`.
- `src/features/report/kid/termly/components/report-panel.tsx` — new; mirrors
  `kid/monthly/components/report-panel.tsx` (status badges, editor/preview tabs, dirty check,
  single-level undo for regeneration, confirmation dialogs) plus:
  - tier badge (full/assisted/manual) with the assisted message "edit before review";
  - generate button disabled until `generationOpensOn` with the D1 explanation, and disabled in
    manual tier;
  - send disabled with distinguishable reasons (not reviewed / term not ended / snapshot stale /
    unsaved edits);
  - refresh-evidence button for edited reports after term end (TR-09D), with confirmation;
  - post-term prompt banner: "Batch sudah selesai — perbarui atau buat ulang laporan agar
    mencakup seluruh periode batch."
- Wire the final-month link in `src/features/report/kid/monthly/components/client.tsx:186-199`:
  replace the disabled "Laporan triwulanan belum tersedia" button with a link to the kid termly
  page for the current term.
- Tests: unit tests for the loader's fallback logic (mocked services); component tests for
  disabled-state rules (can generate / cannot generate / cannot send reasons) with mocked actions.

### Explicitly out of scope

- Guardian snapshot block (TR-11B) — TR-10 renders the teacher-facing live summary only.
- Class list and batch (TR-12/13).
- Changing service/action contracts built in TR-08/09.

## Existing evidence and context

- Monthly workspace to mirror: `kid/monthly/components/{client,report-panel,narrative-preview}.tsx`,
  page `src/app/(auth)/dashboard/report/kid/[id]/monthly/page.tsx`.
- Scaffolds to replace: termly page (placeholder text) and termly `client.tsx` (unused
  placeholder component).
- Page context helper is for the class-level routes; this page resolves its own term from the
  kid's enrollments (monthly precedent).
- Live vs snapshot distinction: spec §5 — teacher UI shows live aggregation; the guardian block
  shows the snapshot (TR-11B).
- Pending UX artifact: `docs/specs/termly-report-ux.md` (TR-04).

## Acceptance criteria

- [ ] Page exports `metadata`; no dead placeholder text remains; malformed/missing `termId`
      redirects to a resolved term.
- [ ] Workspace shows live aggregation: coverage as numerator/denominator + percent with the
      recorded-opportunities caveat; attendance/mood/appetite counts; co-occurrence pairs; runs;
      themes.
- [ ] Generate is disabled before `generationOpensOn` with the explanation; enabled after; manual
      tier disables AI generation but the editor and save remain usable.
- [ ] Save/review/send/refresh call the TR-08/09 actions and reflect returned state; sonner
      toasts on success and failure.
- [ ] Send button's disabled reason matches the failing guard (reviewed / term ended / snapshot
      stale) — the same message the server would return.
- [ ] Assisted-tier unedited report shows the edit-before-review state and review is disabled.
- [ ] Regeneration confirmation and single-level undo behave as in monthly.
- [ ] Monthly final-month link navigates to this page instead of showing a disabled button.
- [ ] Responsive: mobile and desktop layouts verified.
- [ ] Tests, typecheck, lint pass; manual dev verification recorded.

## Domain and data

- No new tables or columns.
- The loader is a read: it must not write or refresh anything.
- Disabled states are UX only; the server guards remain authoritative (assert in tests where the
  action layer is mocked).

## Project constraints

- Every page exports `metadata` via `baseMetadata`.
- Do not edit `src/components/ui/`; reuse existing components (`getStatusBadge`,
  `ConfirmationDialog`, `EmptyState`, `Tabs`, `Textarea`).
- Server Components call services; the client calls actions.
- Responsive behavior required; sonner toasts for mutations; no `any`; no `console.*`.

## Required approvals and gates

| Gate | Required? | Owner | Evidence | Status |
| --- | --- | --- | --- | --- |
| Intent and scope | Yes | Human | This packet | approved (TR-00) |
| UX | Yes | Human | `termly-report-ux.md` (TR-04) | pending |
| Domain/data | N/A | — | No contract change | not_applicable |
| Execution authorization | Yes | Agent | Plan | pending |
| Implementation | Yes | Agent | Diff | pending |
| Quality evidence | Yes | Agent | Tests, typecheck, manual dev run | pending |
| Human acceptance | Yes | Human | Smoke test scenario below | pending |

## Execution plan and stop conditions

- Dependencies: TR-08, TR-09C, TR-09D, TR-04 approval.
- Verification:
  `bunx vitest run tests/unit/features/report/termly tests/unit/app/report`,
  `bun run typecheck`, `bun run lint`, then `bun run dev` and walk the page.
- Human smoke test: open a kid's termly page in a term before the final month (generation
  disabled with explanation), in the final month (generate → edit → save → review), after term
  end (refresh/regenerate → review → send).
- Stop and ask if: the UX artifact conflicts with what the services support; a disabled reason
  requires a new server error shape; the page needs a contract not covered here.

## Completion

- Status:
- Delivery evidence:
- Human verification handoff: the smoke-test steps above with expected results.
- Working-memory update: workspace built; TR-11B/TR-14 executable.
- Next action: TR-11B (after UX approval).
