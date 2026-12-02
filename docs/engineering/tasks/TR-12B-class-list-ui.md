# Task Packet — TR-12B Term report class list UI

## Classification

- Project: Little Rabbani
- Type: `feature_slice`
- Mode: `gated` (requires TR-04 UX approval)
- Priority: 18
- Size: M
- Cost ceiling: one implementation pass, one correction cycle
- Branch / worktree: `feat/term-report`

## Outcome

`/dashboard/report/term?termId=…&classSessionId=…` shows the class term overview: term and class
selectors, truthful summary tiles, and one row per child with their report status, validated
snapshot state, send-blocked reason, and a link to the child's termly workspace. No batch
generation yet (TR-13B adds it).

## Scope

### In scope

- `src/app/(auth)/dashboard/report/term/page.tsx` — add `metadata` (`baseMetadata`, "Laporan
  Triwulanan"); keep `resolveReportPageContext` + `SelectTermMessage`; call
  `getTermlyReportOverview`; render the list client.
- `src/features/report/term/components/client.tsx` — replace the placeholder link with the real
  list:
  - `TermAndClassSessionSelector` (term change drops `classSessionId`);
  - summary tiles from `overview.summary` — labels must match the truthful metrics: **Total
    anak / Laporan ada / Berdata tanpa laporan / Tanpa data** (no "siap dibuat": the overview does
    not claim eligibility);
  - term-level generation-window notice: before `generationWindowOpen`, show "Laporan AI dapat
    dibuat mulai {date}" (D1); after term end, show the term-ended state;
  - per child: name (+ nickname), status badge or "Belum ada laporan", `isEdited` badge,
    snapshot-invalid badge ("Data ringkasan tidak valid") when flagged, `sendBlockedReason` text
    for unsent reports (rendered exactly as the read model provides — never recomputed in the
    client), and a link to `/dashboard/report/kid/{kidId}/termly?termId=…`;
  - empty state "Belum ada anak di kelas ini";
  - leave the batch composition point visible (top area) without implementing batch (TR-13B).
- Tests: component test with a fixed overview (with-report / evidence-without-report /
  no-evidence rows, invalid snapshot row, blocked reasons), summary rendering, link targets, empty
  state, generation-window notice.

### Explicitly out of scope

- Batch generation button/flow (TR-13B).
- Changes to the overview read model (TR-12A contract is fixed).
- Kid workspace internals (TR-10A–F).
- Any eligibility/tier computation in the client.

## Existing evidence and context

- Monthly list to mirror for layout and selectors: `src/features/report/month/components/client.tsx`
  (`SummaryStat`, `ChildItem`, `TermAndClassSessionSelector`) — batch parts omitted here.
- Shared pieces: `TermAndClassSessionSelector`, `getStatusBadge`, `EmptyState`, `Item*` primitives.
- Route already resolves term/class scope (`resolveReportPageContext`).
- Read model fields: TR-12A (`hasEvidence`, `snapshotInvalid`, `snapshotComplete`,
  `sendBlockedReason`, `generationWindowOpen`, `isTermEnded`).
- Approved UX artifact: `docs/specs/termly-report-ux.md` (TR-04).

## Acceptance criteria

- [ ] Page exports `metadata`; no placeholder link remains.
- [ ] Summary tiles equal the overview's summary values exactly; totals sum to `totalKids`.
- [ ] No tile or row claims eligibility for a report-less child; "siap dibuat" wording does not
      appear.
- [ ] Each row links to the correct kid termly URL with the current `termId`.
- [ ] Rows show status, edited badge, invalid-snapshot state, and the exact `sendBlockedReason`
      from the read model.
- [ ] Before `generationWindowOpen` the D1 notice shows; after term end the term-ended state
      shows.
- [ ] Empty state when no children; selectors work (term change drops `classSessionId`).
- [ ] Responsive on mobile and desktop.
- [ ] Tests, typecheck, lint pass.

## Domain and data

- Read-only page; no mutations.
- Generation success for a specific child is unknown until TR-08 runs — the UI must not promise
  it.

## Project constraints

- Every page exports `metadata`; do not edit `src/components/ui/`; no `any`; sonner not needed here
  (no mutations); responsive required.

## Required approvals and gates

| Gate                    | Required? | Owner | Evidence                                       | Status                                        |
| ----------------------- | --------- | ----- | ---------------------------------------------- | --------------------------------------------- |
| Intent and scope        | Yes       | Human | This packet                                    | approved (TR-00/TR-00A)                       |
| UX                      | Yes       | Human | `termly-report-ux.md` (TR-04)                  | approved 2026-11-20 (R-1…R-7; R-4 overridden) |
| Domain/data             | N/A       | —     | Truthful-metric policy approved (correction 5) | not_applicable                                |
| Execution authorization | Yes       | Agent | Plan                                           | pending                                       |
| Quality evidence        | Yes       | Agent | Tests                                          | pending                                       |
| Human acceptance        | Yes       | Human | Visual check + TR-14 smoke step 6              | pending                                       |

## Execution plan and stop conditions

- Dependencies: TR-12A, TR-04 approval.
- Verification: `bunx vitest run tests/unit/features/report`, typecheck, lint, dev render with a
  seeded term.
- Stop and ask if: the approved UX requires a field the read model lacks (update TR-12A, do not
  compute eligibility in the client).

## Completion

- Status: implemented 2026-12-02 (commit `496cbce`); human acceptance pending.
- Delivery evidence: page exports `metadata`, calls `getTermlyReportOverview`; client renders
  selectors, D1 notice / term-ended state, the four truthful tiles, per-child status / edited /
  invalid-snapshot badges, the verbatim `sendBlockedReason`, evidence-aware row action ("Buka
  laporan" / "Tulis manual"), and a link to `/dashboard/report/kid/{kidId}/termly?termId=…`.
  "Siap dibuat" does not appear. 11 new tests (8 component + 3 page); report suites 406/406,
  term suite 200/200, typecheck clean, eslint clean. Batch composition point left as a comment
  below the tiles for TR-13B. Term date range line added above the notice.
- Human verification handoff: open the term report page, compare summary to rows, follow a link.
- Working-memory update: class list built; TR-13B executable.
- Next action: TR-13B.
