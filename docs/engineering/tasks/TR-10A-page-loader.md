# Task Packet — TR-10A Individual report page, loader and read-only workspace

## Classification

- Project: Little Rabbani
- Type: `feature_slice`
- Mode: `gated` (requires TR-04 UX approval)
- Priority: 11
- Size: M
- Cost ceiling: one implementation pass, one correction cycle
- Branch / worktree: `feat/term-report`

## Outcome

Opening `/dashboard/report/kid/[id]/termly?termId=…` shows the real termly report workspace for
one child: term selector, live aggregation summary, tier and generation availability, report
status, and a read-only view of the narrative and snapshot block. No mutations in this slice.

## Scope

### In scope

- `src/features/report/kid/termly/services.ts` — `getKidTermlyReportPage({kidId, termId})`:
  - enrolled terms (`getKidEnrolledTerms`); requested term validated, fallback to the term
    containing today, else the latest ended/ongoing enrolled term.
  - term row, kid basic info, existing report row (`findTermlyReportRow`), snapshot through
    `parseTermlyReportSnapshot` (TR-05A).
  - live aggregation via `dcrService.getDcrsWithObservationsByKidAndMonth` over
    `term.startDate → min(term.endDate, today)` + `aggregateTermlyReport`.
  - `generationOpensOn` (TR-08 helper), `isTermEnded`, `snapshotInvalid` flag.
  - returns `{ enrolledTerms, selectedTerm, kid, aggregation, report, parsedSnapshot,
generationOpensOn, isTermEnded }`.
- `src/app/(auth)/dashboard/report/kid/[id]/termly/page.tsx` — real page: `metadata`
  (`baseMetadata`, "Laporan Triwulanan Anak"), `maxDuration = 120`, canonicalizing redirect when
  `termId` is missing/invalid, `EmptyState` for no enrollments, renders the client.
- `src/features/report/kid/termly/components/client.tsx` — replace the placeholder; term selector
  over enrolled terms, live aggregation summary, and `TermlyReportPanel` in read-only mode:
  - status badge (`getStatusBadge`), edited badge, sent date;
  - live aggregation: coverage numerator/denominator + percent with the recorded-opportunities
    caveat; attendance/mood/appetite counts; co-occurrence pairs (all nonzero, D6); runs; themes;
  - tier badge (full/assisted/manual) with the assisted message;
  - generation availability text (disabled-state copy lives in TR-10C);
  - narrative preview via the monthly `NarrativePreview` renderer;
  - snapshot-invalid state ("data ringkasan tidak tersedia") when the parser refuses.
- `src/features/report/kid/termly/components/report-panel.tsx` — new shell that later slices
  extend with controls (editor, generation, review/send, refresh, undo).
- Wire the final-month link in `src/features/report/kid/monthly/components/client.tsx:186-199`:
  replace the disabled button with a link to this page for the current term.
- Tests: loader fallback logic (mocked services); component test with fixed data (summary values,
  tier message, status badges, snapshot-invalid state).

### Explicitly out of scope

- Any mutation control (TR-10B–TR-10F).
- Guardian block/share component internals (TR-11B renders inside this workspace).
- Class list and batch (TR-12/13).

## Existing evidence and context

- Monthly workspace to mirror: `kid/monthly/components/{client,report-panel,narrative-preview}.tsx`,
  page `src/app/(auth)/dashboard/report/kid/[id]/monthly/page.tsx`.
- Scaffolds to replace: termly page placeholder and unused termly `client.tsx`.
- Monthly page context helper is class-level; this page resolves its own term from the kid's
  enrollments (monthly precedent).
- Live vs snapshot distinction: spec §5 — teacher UI shows live aggregation; guardian block shows
  the snapshot (TR-11B).
- Approved UX artifact: `docs/specs/termly-report-ux.md` (TR-04) — required before implementation.

## Acceptance criteria

- [ ] Page exports `metadata`; no placeholder text remains; missing/invalid `termId` redirects.
- [ ] Workspace shows live aggregation with coverage numerator/denominator and caveat.
- [ ] Tier badge reflects live aggregation; assisted message visible.
- [ ] Report status/edited/sent display matches the persisted row.
- [ ] Invalid persisted snapshot renders the unavailable state, not a crash.
- [ ] Monthly final-month link navigates here instead of a disabled button.
- [ ] Responsive: mobile and desktop layouts verified.
- [ ] Tests, typecheck, lint pass; manual dev verification recorded.

## Domain and data

- No new tables or columns. The loader is a read: it must not write or refresh anything.
- `parsedSnapshot` is the only source for persisted-snapshot display; components never parse.

## Project constraints

- Every page exports `metadata` via `baseMetadata`.
- Do not edit `src/components/ui/`; reuse `getStatusBadge`, `EmptyState`, `Tabs`, `Card`, `Badge`.
- Server Components call services; the client calls actions (none yet in this slice).

## Required approvals and gates

| Gate                    | Required? | Owner | Evidence                           | Status                                        |
| ----------------------- | --------- | ----- | ---------------------------------- | --------------------------------------------- |
| Intent and scope        | Yes       | Human | This packet                        | approved (TR-00/TR-00A)                       |
| UX                      | Yes       | Human | `termly-report-ux.md` (TR-04)      | approved 2026-11-20 (R-1…R-7; R-4 overridden) |
| Domain/data             | N/A       | —     | No contract change                 | not_applicable                                |
| Execution authorization | Yes       | Agent | Plan                               | pending                                       |
| Quality evidence        | Yes       | Agent | Tests, typecheck, manual dev run   | pending                                       |
| Human acceptance        | Yes       | Human | Open the page in dev (TR-14 smoke) | pending                                       |

## Execution plan and stop conditions

- Dependencies: TR-08 (generation helper), TR-05A (parser), TR-04 approval.
- Verification: `bunx vitest run tests/unit/features/report/termly tests/unit/app/report`,
  typecheck, lint, then `bun run dev` and walk the page.
- Stop and ask if: the approved UX requires data the loader cannot read with existing services;
  a read would need a new bulk query (surface it, do not fan out per-child).

## Completion

- Status: implementation complete 2026-11-23 — human acceptance pending (TR-14 smoke)
- Delivery evidence: `getKidTermlyReportPage` in `termly/services.ts` (requested → containing today →
  latest ended/ongoing term, never a future one by default; returns `snapshotInvalid` as
  `parsedSnapshot !== null && !ok`); real termly page (metadata, `maxDuration = 120`,
  canonicalizing redirect, no-enrollment `EmptyState`); `TermlyKidReportClient` (live summary with
  coverage numerator/denominator + caveat, counts, all nonzero pairs, runs, themes; live tier badge
  - assisted/manual explainer; D1 availability text; A3/A4b empty/pre-start copy) and
    `TermlyReportPanel` (status/edited/sent, narrative preview, snapshot-invalid state). Monthly
    final-month CTA now links here. `NarrativePreview` moved to `features/report/components/` (second
    consumer). Tests: `page-loader.test.ts` (11), `client.test.tsx` (12), `termly-page.test.tsx` (5),
    monthly final-month link (1). Full suite 505/505, typecheck clean, eslint 0 errors. Dev walk
    (dev-session login, kid `dfe57b3e…`): final-month Batch II renders coverage 82%, Manual tier,
    D1 date 1 Des 2026; Batch I post-term renders the approved post-term copy; missing/invalid
    `termId` 307-redirects to the resolved term. Review: 2-axis (standards + spec) agent review;
    fixed the future-term fallback, A3/A4b copy, loader-owned flag, `TEST` avatar placeholder,
    dead prop, test state leak. Not done: A2 `loading.tsx` skeleton (unassigned; no `loading.tsx`
    exists anywhere in `src/app`), shared kid-header extraction from the monthly client (working
    code, deferred).
- Human verification handoff: open a kid termly page before the final month, in the final month,
  and after term end; confirm summary, tier and status rendering.
- Working-memory update: workspace shell built; TR-10B–TR-10F and TR-11B executable.
- Next action: TR-10B.
