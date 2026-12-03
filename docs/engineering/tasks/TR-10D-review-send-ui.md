# Task Packet — TR-10D Review and send UI

## Classification

- Project: Little Rabbani
- Type: `feature_slice`
- Mode: `gated` (requires TR-04 UX approval)
- Priority: 14
- Size: M
- Cost ceiling: one implementation pass, one correction cycle
- Branch / worktree: `feat/term-report`

## Outcome

In the termly workspace, a teacher can mark a draft reviewed and send a reviewed, full-term,
fully-valid report after the term ends. The send button's disabled reason matches the server
guard precedence exactly, so the UI never says "term not ended" when the real blocker is a stale
snapshot or an invalid snapshot.

## Scope

### In scope

- `src/features/report/kid/termly/components/report-panel.tsx` — add:
  - **Review** button (`reviewTermlyReport`, TR-09B) shown for a saved, non-sent draft that is not
    dirty; assisted-tier unedited reports show the edit-before-review explanation and the button
    is disabled; server refusal messages are surfaced verbatim.
  - **Send** button (`sendTermlyReport`, TR-09C) with a confirmation dialog; enabled only when
    every guard passes; otherwise disabled with the **first failing guard's** message, evaluated
    client-side in the same order as the server (TR-09C; corrected 2026-11-20 by TR-04 R-1):
    1. term not ended → `TermNotEndedError` message
    2. not reviewed → "Tandai laporan sudah direview terlebih dahulu…"
    3. invalid persisted snapshot → `TermlySnapshotInvalidError` message
    4. snapshot not full-term → `TermlySnapshotStaleError` message
    5. unsaved edits → save-first note (UI-only guard; never sent to the server)
  - After a successful send: status/sentAt adopt the returned row; the panel renders the sent
    state (TR-10F owns the terminal-state presentation details).
  - The review/send reason is a single derived value in the panel — no duplicated conditionals
    per button.
- Tests: review disabled for assisted-unedited; review success adopts status; send disabled
  reason for each guard in precedence order (four fixture states + unsaved edits); send success
  adopts sent state; send refusal message surfaced.

### Explicitly out of scope

- Server guards (TR-09B/TR-09C own them; the UI mirrors, never replaces).
- Undo/terminal-state copy (TR-10F), refresh (TR-10E), batch send (not in scope of the campaign).

## Existing evidence and context

- Monthly review/send controls: `kid/monthly/components/report-panel.tsx`
  (`handleReview`, `handleSend`, send disabled while dirty/not reviewed).
- Server guard order: TR-09C steps 2–5. The UI reason function must be a pure helper so a test can
  assert the order without rendering four button variants.
- Snapshot validity flag from the TR-10A loader (`snapshotInvalid`); the full-term check uses the
  parsed snapshot's `period.end` against `term.endDate` — never a live aggregation.
- Approved UX artifact: `docs/specs/termly-report-ux.md` (TR-04) must define all five messages.

## Acceptance criteria

- [ ] Review disabled (with explanation) for assisted-unedited; enabled otherwise; sent never
      shows review.
- [ ] Send disabled reason follows the exact precedence above (server order correction from
      TR-04 R-1); each fixture state produces its own message.
- [ ] Unsaved edits block send with the save-first note and never call the action.
- [ ] Review success and send success adopt the returned lifecycle state; failures show the
      server message.
- [ ] Sent report shows no review/send controls.
- [ ] Responsive; tests, typecheck, lint pass.

## Domain and data

- No contract change. The UI reasons are advisory; server guards remain authoritative (tests mock
  actions and still assert the client does not send when blocked).
- The stale-snapshot reason must name the remedy ("perbarui atau buat ulang"), matching TR-09C's
  message.

## Project constraints

- Sonner toasts; `ConfirmationDialog`; no `any`; no `src/components/ui/` edits.

## Required approvals and gates

| Gate                    | Required? | Owner | Evidence                      | Status                                        |
| ----------------------- | --------- | ----- | ----------------------------- | --------------------------------------------- |
| Intent and scope        | Yes       | Human | This packet                   | approved (TR-00)                              |
| UX                      | Yes       | Human | `termly-report-ux.md` (TR-04) | approved 2026-11-20 (R-1…R-7; R-4 overridden) |
| Domain/data             | N/A       | —     | Approved (D2, D4)             | not_applicable                                |
| Execution authorization | Yes       | Agent | Plan                          | passed                                        |
| Quality evidence        | Yes       | Agent | Tests                         | passed                                        |
| Human acceptance        | Yes       | Human | TR-14 smoke steps 3–4         | pending                                       |

## Execution plan and stop conditions

- Dependencies: TR-10A, TR-10B, TR-09B, TR-09C.
- Verification: component tests with the five fixture states; dev run: review → blocked send before
  term end → after term end send succeeds.
- Stop and ask if: the precedence helper and the server guards cannot be kept in one documented
  order (they must; do not reorder silently); the approved UX message differs from the server
  error text in a way that confuses teachers.

## Completion

- Status: implementation complete — human validation pending (G8 via TR-14).
- Delivery evidence: `TermlyReportPanel` gained `persistedTier`/`snapshotFullTerm`/`termEnded`;
  `reviewBlockedReason` (empty saved narrative → invalid snapshot → assisted+unedited) and
  `sendBlockedReason` (term ended → not reviewed → invalid snapshot → not full-term → empty
  narrative → dirty) are pure helpers in exact TR-09B/TR-09C order (R-1); the empty-narrative
  guard mirrors `ReportEmptyError` (reachable when `formatTermlyDraft` persists `''` from an
  all-empty AI output); review shown only on a saved, clean, unsent draft and replaced by the
  A9 muted "Laporan sudah direview."; send is a right-pinned `ConfirmationDialog` with the
  monthly copy; each control renders only its first failing guard's message (dirty last, so the
  save-first note appears only when every earlier guard passes); send success adopts the
  returned narrative/status/flags so the terminal preview never shows text typed during the
  in-flight send; failures toast the server message verbatim; sent hides every lifecycle
  control (R-6 for no report). `TermlyKidReportClient` now receives `parsedSnapshot` from the
  loader and derives the three panel props (D2/D4/R-7 — no live aggregation in the gates).
  Tests: `report-panel.test.tsx` 37 (18 new — review assisted-disabled, edited-enabled,
  persisted-vs-live tier, review success + control swap, review refusal; send reason per guard
  (four fixtures), precedence cases, empty-narrative review/send, dirty-blocks-and-does-not-send,
  earlier-guard-wins-while-dirty, confirm→send→terminal adoption of the sent text, refusal stays
  reviewed, hidden without a report); client/page fixtures updated for the new prop.
  Termly suite 135/135, full suite 543/543, typecheck clean, lint 0 errors; prettier clean.
  Independent review (cavecrew-reviewer): 2 warnings + 1 minor — missing empty-narrative guard,
  send not adopting the returned narrative, dirty branch masking earlier guards — all fixed.
- Human verification handoff: review a draft, attempt send before term end, finish the term and
  send, confirm the message distinguishes the blocker.
- Working-memory update: review/send UI built; TR-10E/TR-10F executable.
- Next action: TR-10E.
