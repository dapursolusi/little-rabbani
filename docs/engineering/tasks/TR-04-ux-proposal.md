# Task Packet — TR-04 Report workspace and class-overview UX proposal

## Classification

- Project: Little Rabbani
- Type: `ui_change` (design proposal only — no application code)
- Mode: `gated`
- Priority: 2 (approval gates TR-10, TR-11B, TR-12B)
- Size: M
- Cost ceiling: one design pass, one revision cycle
- Branch / worktree: `feat/term-report`

## Outcome

An owner-approved visual/interaction proposal for the two termly surfaces:

1. **Kid termly report workspace** — status, tiers, generation availability, editor/preview,
   review, send, evidence refresh.
2. **Term report class overview** — per-child readiness/tier/status rows and batch generation.

Approval of this artifact is the G3 gate for TR-10, TR-11B and TR-12B.

## Scope

### In scope

- Wireframe-level proposal (markdown with ASCII layout blocks, or an HTML artifact for review)
  saved as `docs/specs/termly-report-ux.md`.
- All states: empty (no enrollment / no observations), loading, generation not yet available
  (before the final month, D1), generation available, assisted tier (edit-before-review message),
  manual tier (no AI generation), draft / reviewed / sent, send blocked (term not ended, stale
  snapshot, not reviewed, unsaved edits), evidence refresh confirmation, regeneration
  confirmation, provider failure.
- Mobile and desktop layouts (responsive behavior is a project rule).
- Where the teacher sees live aggregation vs the guardian-facing snapshot block (spec §5):
  visually distinct blocks; the snapshot block carries the "data per {aggregatedAt}" label.
- Navigation: kid page ↔ class list; term selector on the kid page over the kid's enrolled terms.

### Explicitly out of scope

- Implementation code, contracts, schema.
- Redesigning monthly or daily report surfaces.
- Guardian portal (does not exist; the block is shown to the teacher as the guardian preview).

## Existing evidence and context

- Reference implementation to mirror: `src/features/report/kid/monthly/components/report-panel.tsx`
  (status badges, tab editor/preview, confirm dialogs, single-level undo) and
  `src/features/report/month/components/client.tsx` (summary stats, child list, batch confirm).
- Shared utilities to reuse: `src/components/get-status-badge.tsx`, `src/components/confirmation-dialog.tsx`,
  `src/components/empty-state.tsx`, `src/features/report/components/term-class-selector.tsx`.
- Visual system: `DESIGN.md` (cream canvas, greens, pill buttons, 12px card radius).
- Existing scaffold pages to replace: `src/app/(auth)/dashboard/report/kid/[id]/termly/page.tsx`,
  `src/features/report/term/components/client.tsx`.
- Product contract: spec §1 (four sections), §3 (tiers + timing), §5 (guardian block), D1–D4 in
  the backlog.

## Acceptance criteria

- [ ] Both surfaces have desktop and mobile layouts.
- [ ] Every state listed above is shown with its message copy (Indonesian) and control state.
- [ ] The send-blocked reasons are distinguishable to a teacher (not one generic disabled button).
- [ ] The assisted-tier rule (must edit before review) is visible and explained.
- [ ] The "generation opens in the final month" rule (D1) is explained where the button is absent
      or disabled.
- [ ] Owner approves the artifact; the approved revision is recorded in this packet's completion
      section (file path + date).

## UX approval record

- Artifact path/version:
- Approved by / date:
- Conditions:

## Project constraints

- No application source changes in this slice. Only the proposal document is committed.
- Copy is Indonesian, warm register, consistent with existing report screens.
- Do not introduce new UI primitives; propose using existing shadcn/base-nova components.

## Required approvals and gates

| Gate | Required? | Owner | Evidence | Status |
| --- | --- | --- | --- | --- |
| Intent and scope | Yes | Human | This packet | approved (TR-00) |
| UX proposal | Yes | Human | `docs/specs/termly-report-ux.md` | pending |
| Domain/data | N/A | — | No contract change | not_applicable |
| Implementation | N/A | — | Proposal only | not_applicable |
| Human acceptance | Yes | Human | Recorded approval | pending |

## Execution plan and stop conditions

- Verification: walk each state against spec §3 / §3.1 / §5 / D1–D4; no state may imply an
  unimplemented capability.
- Stop and ask if: the proposal would require a product behavior not covered by the approved
  contract (surface it as a decision, do not design around it silently).

## Completion

- Status:
- Delivery evidence:
- Human verification handoff: review the artifact, approve or request changes.
- Working-memory update: record approval; TR-10/TR-11B/TR-12B become executable after their
  other dependencies.
- Next action: owner approves the UX; then TR-07.
