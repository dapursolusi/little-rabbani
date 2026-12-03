# Task Packet — TR-10B Narrative editor and manual save UI

## Classification

- Project: Little Rabbani
- Type: `feature_slice`
- Mode: `gated` (requires TR-04 UX approval)
- Priority: 12
- Size: S
- Cost ceiling: one implementation pass, one correction cycle
- Branch / worktree: `feat/term-report`

## Outcome

In the termly workspace (TR-10A), a teacher can write or edit the narrative and save it — the
first save creating the report from term start (D5), later saves returning a reviewed report to
draft. The dirty state, tabs and toasts behave like the monthly panel.

## Scope

### In scope

- `src/features/report/kid/termly/components/report-panel.tsx` — add editor/preview tabs
  (`NarrativePreview` reusable), `Textarea` editor, dirty check (`narrative !== savedNarrative`),
  save button shown only while dirty, disabled while a save is in flight or the narrative is
  empty.
- Wire `saveTermlyReportNarrative` (TR-09A action) with sonner toasts; apply the returned row
  state (`hasReport`, `reportStatus`, `isEdited`, `savedNarrative`); `router.refresh()`.
- First save on a child with no row creates it with a zeroed snapshot (TR-09A); no generation
  availability gate on save (D5) — but a not-started term still refuses server-side; the panel
  shows the save error message rather than hiding the action.
- Sent reports: editor hidden/read-only (terminal state, D7/TR-10F owns the copy).
- Note under the editor when dirty: changes must be saved before review/send (monthly copy
  pattern).
- Tests: dirty→save→clean; save failure toast/message; first save flips `hasReport`; reviewed
  report returns to draft after a changed save; empty narrative disables save.

### Explicitly out of scope

- Undo (TR-10F), generation (TR-10C), review/send (TR-10D), refresh (TR-10E).
- Service/action changes (TR-09A is the backend authority).
- Snapshot refresh on save (never — as-of honesty).

## Existing evidence and context

- Monthly panel editor/save mechanics: `kid/monthly/components/report-panel.tsx`
  (`handleSave`, `savedNarrative` baseline, `isDirty`, save-visible-while-dirty).
- Service: `saveTermlyReportNarrative` (TR-09A) — no-op save, review invalidation, sent refusal.
- Saved-identical-content is a no-op server-side; the panel must not claim a save happened
  (use the returned message like monthly does).
- Approved UX artifact: `docs/specs/termly-report-ux.md` (TR-04).

## Acceptance criteria

- [ ] Save appears only while dirty; disabled while saving or with an empty narrative.
- [ ] Successful save adopts the returned state and toast; failure shows the server message.
- [ ] First save creates the report (snapshot persisted by the backend) and the panel reflects it.
- [ ] Editing a reviewed report returns it to draft in the UI after save.
- [ ] Identical-content save shows the no-op message, not a success claim.
- [ ] Sent report shows no editor.
- [ ] Responsive; tests, typecheck, lint pass.

## Domain and data

- No contract change; the action result contract already carries the row.
- The editor never posts the snapshot; the backend owns it.

## Project constraints

- Sonner toasts; no `any`; do not edit `src/components/ui/`.

## Required approvals and gates

| Gate                    | Required? | Owner | Evidence                      | Status                                        |
| ----------------------- | --------- | ----- | ----------------------------- | --------------------------------------------- |
| Intent and scope        | Yes       | Human | This packet                   | approved (TR-00A D5)                          |
| UX                      | Yes       | Human | `termly-report-ux.md` (TR-04) | approved 2026-11-20 (R-1…R-7; R-4 overridden) |
| Domain/data             | N/A       | —     | Approved (TR-09A)             | not_applicable                                |
| Execution authorization | Yes       | Agent | Plan                          | pending                                       |
| Quality evidence        | Yes       | Agent | Tests                         | pending                                       |
| Human acceptance        | Yes       | Human | TR-14 smoke step 1            | pending                                       |

## Execution plan and stop conditions

- Dependencies: TR-10A, TR-09A.
- Verification: `bunx vitest run tests/unit/features/report/termly tests/unit/app/report`,
  typecheck, lint, dev walk-through.
- Stop and ask if: the approved UX wants save behavior that contradicts the TR-09A contract
  (e.g. save-before-term-start), or the no-op save needs a different message.

## Completion

- Status: implementation complete — human validation pending
- Delivery evidence: `TermlyReportPanel` is now a client component with Editor/Pratinjau tabs,
  `Textarea` editor, `isDirty = narrative !== savedNarrative`, save visible only while dirty,
  disabled while saving or empty, `saveTermlyReportNarrative` wired with sonner toasts and
  returned row adoption (`hasReport`, `reportStatus`, `isEdited`, `sentAt`, `savedNarrative`),
  `router.refresh()`; sent reports render the preview only. `TermlyKidReportClient` passes
  `kidId`/`termId`. New `tests/unit/features/report/termly/report-panel.test.tsx` (7 tests:
  dirty→save→clean, failure stays dirty + server message, empty disables save, first save flips
  `hasReport`, reviewed→draft, no-op message, sent hides editor). Full suite 512/512,
  typecheck clean, lint 0 errors.
- Human verification handoff: edit narrative → save → reload; confirm persistence and status.
- Working-memory update: editor/save built; TR-10C/TR-10D/TR-10F executable.
- Next action: TR-10C.
