# Task Packet — TR-04 Report workspace and class-overview UX proposal

## Classification

- Project: Little Rabbani
- Type: `ui_change` (design proposal only — no application code)
- Mode: `gated`
- Priority: 2 (approval gates TR-10A–TR-10F, TR-11B, TR-12B, TR-13B)
- Size: M
- Cost ceiling: one design pass, one revision cycle
- Branch / worktree: `feat/term-report`

## Outcome

An owner-approved visual/interaction proposal for the termly surfaces:

1. **Kid termly report workspace** — status, tiers, generation availability, editor/preview,
   review, send, evidence refresh, undo, sent terminal state.
2. **Guardian-facing share output** — the narrative + the deterministic quantitative block +
   as-of date + coverage caveat, produced through the existing clipboard-copy pattern.
3. **Term report class overview** — per-child readiness/tier/status rows and batch generation.

Approval of this artifact is the G3 gate for TR-10A–TR-10F, TR-11B, TR-12B and TR-13B.

## Scope

### In scope

- Wireframe-level proposal (markdown with ASCII layout blocks, or an HTML artifact for review)
  saved as `docs/specs/termly-report-ux.md`.
- All workspace states: empty (no enrollment / no observations), loading, generation not yet
  available (before the final month, D1), generation available, assisted tier (edit-before-review
  message), manual tier (no AI generation), draft / reviewed / sent, send blocked (each TR-10D
  reason: not reviewed, term not ended, stale snapshot, invalid snapshot, unsaved edits), unsaved
  edits with undo, evidence refresh confirmation, regeneration confirmation, provider failure,
  snapshot-invalid unavailable state, post-term regenerate-required banner.
- Guardian share states: available / disabled (no report, invalid snapshot); the copy output
  layout (sections, as-of date, coverage numerator/denominator + caveat, attendance/mood/appetite/
  co-occurrence summaries) and the success toast.
- Batch states: candidates available, running with per-child outcomes (generated / skipped /
  manual creation required / failed), completion summary, retry.
- Mobile and desktop layouts (responsive behavior is a project rule).
- Where the teacher sees live aggregation vs the guardian-facing snapshot block (spec §5):
  visually distinct blocks; the snapshot block carries the "data per {aggregatedAt}" label.
- Navigation: kid page ↔ class list; term selector on the kid page over the kid's enrolled terms.

### Explicitly out of scope

- Implementation code, contracts, schema.
- Redesigning monthly or daily report surfaces.
- Guardian portal (does not exist; the share output is what the teacher hands over).
- Any undo-send action (none exists — D7; the undo is the editor-content restore).

## Existing evidence and context

- Reference implementation to mirror: `src/features/report/kid/monthly/components/report-panel.tsx`
  (status badges, tab editor/preview, confirm dialogs, single-level editor undo — the undo restores
  unsaved content, it does not un-send) and `src/features/report/month/components/client.tsx`
  (summary stats, child list, batch runner with skipped/failed outcomes).
- Established share mechanism: `src/features/daily-class-report/components/report.tsx:157` —
  `navigator.clipboard.writeText` + sonner toast. Reuse this pattern; do not invent a channel.
- Shared utilities to reuse: `src/components/get-status-badge.tsx`,
  `src/components/confirmation-dialog.tsx`, `src/components/empty-state.tsx`,
  `src/features/report/components/term-class-selector.tsx`, `NarrativePreview`.
- Visual system: `DESIGN.md` (cream canvas, greens, pill buttons, 12px card radius).
- Existing scaffold pages to replace: `src/app/(auth)/dashboard/report/kid/[id]/termly/page.tsx`,
  `src/features/report/term/components/client.tsx`.
- Product contract: spec §1 (four sections), §3 (tiers + timing), §5 (guardian block), §7.1
  (snapshot write rules), deltas D1–D10 in the backlog.

## Acceptance criteria

- [ ] All three surfaces have desktop and mobile layouts.
- [ ] Every state listed above is shown with its message copy (Indonesian) and control state.
- [ ] The send-blocked reasons are distinguishable to a teacher (not one generic disabled button)
      and match TR-10D's precedence.
- [ ] The assisted-tier rule (must edit before review) is visible and explained.
- [ ] The "generation opens in the final month" rule (D1) is explained where the button is absent
      or disabled.
- [ ] Undo is presented as an unsaved-edit restore; sent is presented as terminal.
- [ ] The guardian share output includes narrative, quantitative block, as-of date, coverage
      numerator/denominator and caveat, and the four summaries.
- [ ] Batch per-child outcomes distinguish generated / skipped / manual required / failed.
- [ ] Owner approves the artifact; the approved revision is recorded in this packet's completion
      section (file path + date).

## UX approval record

- Artifact path/version: `docs/specs/termly-report-ux.md` (first revision, 2026-11-20)
- Approved by / date: **Sena / 2026-11-20** — G3 approved
- Conditions: R-1…R-7 ratified, **except R-4**: refresh (**Perbarui bukti**) stays available for
  any unsent report after term end, including a complete snapshot; sent reports remain immutable.
  Artifact body, §7 R-4, and TR-10E were updated to the override.

## Project constraints

- No application source changes in this slice. Only the proposal document is committed.
- Copy is Indonesian, warm register, consistent with existing report screens.
- Do not introduce new UI primitives; propose using existing shadcn/base-nova components.

## Required approvals and gates

| Gate             | Required? | Owner | Evidence                         | Status                  |
| ---------------- | --------- | ----- | -------------------------------- | ----------------------- |
| Intent and scope | Yes       | Human | This packet                      | approved (TR-00/TR-00A) |
| UX proposal      | Yes       | Human | `docs/specs/termly-report-ux.md` | approved 2026-11-20     |
| Domain/data      | N/A       | —     | No contract change               | not_applicable          |
| Implementation   | N/A       | —     | Proposal only                    | not_applicable          |
| Human acceptance | Yes       | Human | Recorded approval                | pending                 |

## Execution plan and stop conditions

- Verification: walk each state against spec §3 / §3.1 / §5 / §7.1 and D1–D10; no state may imply
  an unimplemented capability (in particular: no undo-send control, no top-N co-occurrence).
- Stop and ask if: the proposal would require a product behavior not covered by the approved
  contract (surface it as a decision, do not design around it silently).

## Completion

- Status: `accepted`
- Delivery evidence: `docs/specs/termly-report-ux.md` — all three surfaces, desktop + mobile,
  A1–A18 workspace states, five send-blocked reasons in server-guard order, guardian block/share
  layout and copy, four batch outcomes, plus §7 resolutions R-1…R-7 for owner ratification.
  No application code changed.
- Human verification handoff: read the artifact end to end; ratify or override R-1…R-7; record
  approval in the artifact §8 and the UX approval record above.
- Working-memory update: done — TR-04 `awaiting_human`; UI packets still blocked on G3.
- Next action: owner approves the UX; then TR-07 (no UX dependency). TR-10A–F / TR-11B / TR-12B /
  TR-13B may start only after G3.
