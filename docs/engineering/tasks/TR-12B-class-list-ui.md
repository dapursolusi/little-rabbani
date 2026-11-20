# Task Packet — TR-12B Term report class list UI

## Classification

- Project: Little Rabbani
- Type: `feature_slice`
- Mode: `gated` (requires TR-04 UX approval)
- Priority: 12
- Size: M
- Cost ceiling: one implementation pass, one correction cycle
- Branch / worktree: `feat/term-report`

## Outcome

`/dashboard/report/term?termId=…&classSessionId=…` shows the class term overview: term and class
selectors, summary tiles, and one row per child with their report status, tier state, and a link
to the child's termly workspace. No batch generation yet (TR-13B adds it).

## Scope

### In scope

- `src/app/(auth)/dashboard/report/term/page.tsx` — add `metadata` (`baseMetadata`, title
  "Laporan Triwulanan"); keep `resolveReportPageContext` + `SelectTermMessage`; call
  `getTermlyReportOverview`; render the list client.
- `src/features/report/term/components/client.tsx` — replace the placeholder ("To Kid Term Report
  Page" link) with the real list: `TermAndClassSessionSelector`, summary tiles (total / laporan ada
  / siap dibuat / data kurang, mirroring monthly), empty states ("Belum ada anak di kelas ini"),
  per-child items with status badge, edited badge, tier/availability text (generation opens on
  …, send blocked reason), and a link to `/dashboard/report/kid/{kidId}/termly?termId=…`.
  Batch controls belong to TR-13B — leave the composition point obvious (session state at the top)
  but do not implement batch here.
- Tests: component test with a fixed overview (ready/unready/with-report rows, link targets,
  summary rendering, empty state).

### Explicitly out of scope

- Batch generation button/flow (TR-13B).
- Changes to the overview read model (TR-12A contract is fixed).
- Kid workspace internals (TR-10).

## Existing evidence and context

- Monthly list to mirror: `src/features/report/month/components/client.tsx` (summary stats, child
  items, confirm dialog — batch parts omitted here).
- Shared pieces: `TermAndClassSessionSelector`, `getStatusBadge`, `EmptyState`, `Item*` primitives.
- Route already resolves term/class scope (`resolveReportPageContext`).
- Page currently renders the placeholder client from `src/features/report/term/components/client.tsx`.

## Acceptance criteria

- [ ] Page exports `metadata`; no placeholder link remains.
- [ ] Summary tiles equal the overview's summary values.
- [ ] Each row links to the correct kid termly URL with the current `termId`.
- [ ] Rows show: name (+ nickname), report status badge or "Belum ada laporan", `isEdited` badge,
      and a send-blocked reason for existing un-sent reports (from the read model — not
      recomputed client-side).
- [ ] Empty state when no children; selectors work (term change drops `classSessionId`).
- [ ] Responsive on mobile and desktop.
- [ ] Tests, typecheck, lint pass.

## Domain and data

- Read-only page; no mutations.

## Project constraints

- Every page exports `metadata`; do not edit `src/components/ui/`; no `any`; sonner not needed here
  (no mutations); responsive required.

## Required approvals and gates

| Gate | Required? | Owner | Evidence | Status |
| --- | --- | --- | --- | --- |
| Intent and scope | Yes | Human | This packet | approved (TR-00) |
| UX | Yes | Human | `termly-report-ux.md` (TR-04) | pending |
| Domain/data | N/A | — | No contract change | not_applicable |
| Execution authorization | Yes | Agent | Plan | pending |
| Quality evidence | Yes | Agent | Tests | pending |
| Human acceptance | Yes | Human | Visual check | pending |

## Execution plan and stop conditions

- Dependencies: TR-12A, TR-04 approval.
- Verification: `bunx vitest run tests/unit/features/report`, typecheck, lint, dev render with a
  seeded term.
- Stop and ask if: the read model lacks a field the approved UX requires (update TR-12A, do not
  compute eligibility in the client).

## Completion

- Status:
- Delivery evidence:
- Human verification handoff: open the term report page, compare summary to rows, follow a link.
- Working-memory update: class list built; TR-13B executable.
- Next action: TR-13B.
