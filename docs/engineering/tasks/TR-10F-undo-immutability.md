# Task Packet — TR-10F Undo behavior and sent-report terminal state

## Classification

- Project: Little Rabbani
- Type: `feature_slice`
- Mode: `gated` (requires TR-04 UX approval)
- Priority: 16
- Size: S
- Cost ceiling: one implementation pass, one correction cycle
- Branch / worktree: `feat/term-report`

## Outcome

The termly workspace reproduces the **actual** monthly undo semantics — a single-level restore of
unsaved editor content — and presents the sent state as terminal. No undo-send operation exists,
because the monthly reference implementation has none (see discrepancy below).

## Source evidence (recorded, not assumed)

TR-00A inspection of the monthly implementation (2026-11-20):

- `src/features/report/kid/monthly/components/report-panel.tsx:81-99` — `undoNarrative` is client
  state holding the pre-regeneration content; `undoRestores = isDirty ? savedNarrative :
undoNarrative`; `canUndo = !isSent && undoRestores !== null`.
- `:145-155` — `handleUndo` restores the baseline **into the editor** ("Perubahan dibatalkan.
  Simpan untuk menyimpan.") — it does not write to the server.
- `src/features/report/kid/monthly/services.ts` and `repositories.ts` — every update refuses
  `reportStatus = sent` (`ne(reportStatus, SENT)` in SQL). No service or action transitions
  sent → draft; no such class or route exists anywhere in `src/`.
- Working-memory phrase "save/review/send/undo lifecycle" therefore refers to this editor undo;
  there is no undo-send path to mirror.

**Discrepancy report:** TR-00A correction 1 proposed TR-09E (undo sent report) _if_ monthly had a
distinct undo-send operation. It does not. Per the correction's own instruction ("do not assume
monthly lacks an undo path without source evidence" — evidence obtained), no TR-09E is created and
sent-report immutability is preserved. Recorded in `TR-00-reconciliation.md` §5.1.

## Scope

### In scope

- `src/features/report/kid/termly/components/report-panel.tsx` — add:
  - `undoNarrative` baseline set by TR-10C's regeneration (previous content, including a typed
    first draft with no row);
  - header Undo control, visible only when `!isSent` and a baseline exists, with the destructive
    confirmation dialog and monthly copy;
  - undo restores into the editor as an unsaved edit (tab switches to editor), clears the
    baseline, toasts "Perubahan dibatalkan. Simpan untuk menyimpan.";
  - a successful save clears the baseline (a stale undo must not discard saved content).
  - Sent terminal state: editor tab absent/read-only, no generate/review/send/refresh/undo
    controls, sent date shown, terminal copy "Laporan sudah dikirim dan tidak dapat diubah lagi."
- Tests: undo hidden when clean and when sent; visible when dirty (restores `savedNarrative`) and
  after regeneration (restores pre-regeneration content); save clears undo; undo never calls a
  server action.

### Explicitly out of scope

- Any sent → draft transition, delete, or amend operation (does not exist in the reference
  implementation; introducing one is a product/domain decision, not a UI slice).
- Multi-level history.

## Existing evidence and context

- Monthly panel: `kid/monthly/components/report-panel.tsx` (undo state machine, dialogs) and
  `tests/unit/features/report/kid/client.test.tsx:372-432` (undo behavior tests) — mirror the
  tested semantics.
- Termly repository already refuses sent writes at SQL level (TR-05 accepted); the UI copy must
  agree with that invariant.
- Approved UX artifact: `docs/specs/termly-report-ux.md` (TR-04) must show the undo control and the
  sent state.

## Acceptance criteria

- [ ] Undo appears only for unsaved changes or after regeneration, never on sent reports.
- [ ] Undo restores the correct baseline (saved content when dirty; pre-regeneration content
      otherwise) as an unsaved edit; no server call is made.
- [ ] Save clears the undo baseline.
- [ ] Sent report: no editing, generation, review, send, refresh or undo controls; terminal copy
      and sent date visible.
- [ ] Confirmation dialog copy matches monthly intent.
- [ ] Responsive; tests, typecheck, lint pass.

## Domain and data

- No schema, service or action change. This slice is client-state and presentation only.
- Sent immutability is enforced server-side; this UI is the visible form of that invariant.

## Project constraints

- Sonner toasts; `ConfirmationDialog`; no `any`; no edits to `src/components/ui/`.

## Required approvals and gates

| Gate                    | Required? | Owner | Evidence                                         | Status                                        |
| ----------------------- | --------- | ----- | ------------------------------------------------ | --------------------------------------------- |
| Intent and scope        | Yes       | Human | This packet + §5.1 evidence                      | approved (TR-00A D7)                          |
| UX                      | Yes       | Human | `termly-report-ux.md` (TR-04)                    | approved 2026-11-20 (R-1…R-7; R-4 overridden) |
| Domain/data             | N/A       | —     | No transition added                              | not_applicable                                |
| Execution authorization | Yes       | Agent | Plan                                             | passed (2026-12-02)                           |
| Quality evidence        | Yes       | Agent | Tests                                            | passed (159 termly / 567 full; lint 0 errors) |
| Human acceptance        | Yes       | Human | TR-14 smoke (undo before send; sent is terminal) | pending                                       |

## Execution plan and stop conditions

- Dependencies: TR-10B, TR-10C, TR-10D.
- Verification: mirror `client.test.tsx:372-432` undo tests for the termly panel; dev run
  regenerate → undo → save; send → confirm terminal state.
- Stop and ask if: the owner wants an actual undo-send operation despite the monthly reference —
  that is a new lifecycle decision requiring backend contract, repository rules and error design,
  not a UI change.

## Completion

- Status: implementation complete — human validation pending (G8 via TR-14)
- Delivery evidence (2026-12-02): `TermlyReportPanel` gained the monthly undo state machine —
  `undoNarrative` baseline captured by `handleGenerate` (previous editor content, including a
  typed first draft with no row), `undoRestores = isDirty ? savedNarrative : undoNarrative`,
  header Undo visible only when `!isSent` and a baseline exists; confirmation dialog with the
  monthly copy ("Batalkan perubahan?" / "Ya, Batalkan Perubahan"); undo restores into the editor
  as an unsaved edit, switches to the Editor tab, clears the baseline and toasts "Perubahan
  dibatalkan. Simpan untuk menyimpan."; a successful save clears the baseline; no server call.
  Sent terminal state (A10) verified by test: no Editor tab, no generate/review/send/refresh/undo
  controls, sent date and terminal copy visible. 11 new tests; termly suite 159/159, full suite
  567/567, typecheck clean, prettier clean, lint 0 errors (pre-existing max-statements/complexity
  warnings only).
- Human verification handoff: dirty editor → undo → save; regenerate → undo; sent report shows no
  actions.
- Working-memory update: undo/terminal UI built; TR-14 executable.
- Next action: TR-11B or TR-12B (whichever dependency order reaches first).
