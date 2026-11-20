# Task Packet — TR-10E Post-term evidence refresh UI

## Classification

- Project: Little Rabbani
- Type: `feature_slice`
- Mode: `gated` (requires TR-04 UX approval)
- Priority: 15
- Size: S
- Cost ceiling: one implementation pass, one correction cycle
- Branch / worktree: `feat/term-report`

## Outcome

After the term ends, a teacher with a teacher-authored termly report sees a refresh action; running
it updates the quantitative block to the full term while keeping the narrative, and returns the
report to draft. AI-generated unedited reports show the regenerate path instead.

## Scope

### In scope

- `src/features/report/kid/termly/components/report-panel.tsx` — add:
  - refresh button visible only when: term ended, report exists, not sent, `isEdited = true`
    (teacher-authored or teacher-edited), snapshot not already full-term **or** always available
    for deliberate refresh (per approved UX);
  - for `isEdited = false` and not sent after term end: a banner pointing to regeneration
    ("Laporan hasil AI perlu dibuat ulang agar mencakup seluruh periode batch") instead of the
    refresh button;
  - confirmation dialog explaining that the narrative is kept, the review is reset to draft, and
    the supporting data is refreshed to the full term (D3);
  - call `refreshTermlyReportEvidence` (TR-09D), adopt the returned state, `router.refresh()`,
    sonner toasts; refusal messages surfaced.
- Tests: visibility matrix (edited/unedited × term ended/not × sent); confirmation required;
  success toast and status reset to draft; refusal for unedited surfaced as the regenerate banner
  path.

### Explicitly out of scope

- Server behavior (TR-09D).
- Regeneration (TR-10C) — this slice only links the teacher to it.
- Batch refresh (not in campaign scope).

## Existing evidence and context

- Service: `refreshTermlyReportEvidence` (TR-09D) — refuses before term end, sent, and unedited
  reports (`TermlyRegenerateRequiredError`).
- D3/D10: refresh preserves the exact narrative and invalidates review; snapshot gains a new
  `aggregatedAt` and `period.end = term.endDate`.
- `isEdited` definition (backlog D10): true means teacher-authored **or** teacher-
  edited narrative. Refresh applies to it; generation remains the path for unedited AI drafts.
- Approved UX artifact: `docs/specs/termly-report-ux.md` (TR-04).

## Acceptance criteria

- [ ] Refresh shown only for edited, unsent reports in an ended term; confirmation explains the
      review reset and narrative preservation.
- [ ] Unedited AI reports after term end show the regenerate banner, never the refresh button.
- [ ] Success adopts draft status and the refreshed as-of date in the live/snapshot display.
- [ ] Sent reports show neither control.
- [ ] Server refusals are surfaced, not pre-empted silently.
- [ ] Responsive; tests, typecheck, lint pass.

## Domain and data

- No contract change. The UI never edits the narrative on this path.
- The refreshed snapshot is the source for the guardian block/share; its new as-of date must be
  visible after refresh.

## Project constraints

- Sonner toasts; `ConfirmationDialog`; no `any`; no `src/components/ui/` edits.

## Required approvals and gates

| Gate | Required? | Owner | Evidence | Status |
| --- | --- | --- | --- | --- |
| Intent and scope | Yes | Human | This packet | approved (TR-00/TR-00A) |
| UX | Yes | Human | `termly-report-ux.md` (TR-04) | pending |
| Domain/data | N/A | — | Approved (D3) | not_applicable |
| Execution authorization | Yes | Agent | Plan | pending |
| Quality evidence | Yes | Agent | Tests | pending |
| Human acceptance | Yes | Human | TR-14 smoke step 4 | pending |

## Execution plan and stop conditions

- Dependencies: TR-10A, TR-10D, TR-09D.
- Verification: component tests for the visibility matrix; dev run: manual report before term end →
  term ends → refresh → narrative unchanged, review reset.
- Stop and ask if: the approved UX wants refresh available at any time after term end even when
  the snapshot is already full-term (product choice — follow the approved artifact; do not guess).

## Completion

- Status:
- Delivery evidence:
- Human verification handoff: refresh a manual report after term end; confirm narrative survives
  and review is reset.
- Working-memory update: refresh UI built; TR-10F and TR-14 executable.
- Next action: TR-10F.
