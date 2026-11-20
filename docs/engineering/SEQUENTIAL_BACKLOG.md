# Little Rabbani — Termly Report V1 Sequential Backlog

Campaign: **Termly Report V1** (end-of-term progress summary)
Planning task: TR-00 (reconciliation + campaign preparation, 2026-11-20)
Canonical specification: [`docs/specs/009-termly-report-v1.md`](../specs/009-termly-report-v1.md) (rev. 2, amended by the recorded deltas below)
Reconciliation evidence: [`TR-00-reconciliation.md`](TR-00-reconciliation.md)
Execution branch: `feat/term-report` (parent `main`)

## Campaign definition

**Outcome:** teachers can generate, edit, review and send a per-child termly report, and see a
class-level term overview with batch generation. The guardian-facing report is narrative
(four sections) plus a deterministic quantitative block rendered from a persisted aggregation
snapshot.

**Included capabilities:**

- Owner-approved volume gate applied to eligibility.
- Termly AI narrative (four sections), formatting, and single-child generation/regeneration.
- Lifecycle: manual creation, review, send, post-term evidence refresh.
- Individual report workspace (loader + editor + lifecycle UI).
- Guardian-facing quantitative snapshot block.
- Class term overview read model and list UI.
- Batch generation orchestration and UI.
- Campaign integration, single branch migration, smoke-test preparation.

**Explicit exclusions:** formal developmental assessment (extension seam only), inferential
statistics, new daily-observation fields, prompt optimization, guardian portal, notification/
delivery channels beyond the existing "sent" state, schema changes beyond the approved §7 shape.

**Phase acceptance conditions:**

- All in-scope slices accepted; cross-slice integration verified (TR-14).
- Single branch migration generated once at PR time; applied only per project database rules.
- Human end-to-end smoke test completed (generate in final month → edit → review → blocked send →
  term end → refresh/regenerate → send).
- `graphify` / `codegraph` reindexed after the campaign.

**Last reconciled against repository:** 2026-11-20, commit `8abfc6d` plus the uncommitted
planning-doc changes of TR-00.

## Recorded owner decisions (contract deltas vs spec rev. 2)

These are TR-00 owner decisions of 2026-11-20. They override the committed spec text where they
differ; the spec carries a matching "Rev. 3 decisions" note.

| Delta | Decision | Supersedes / clarifies |
| --- | --- | --- |
| D1 | Generation opens on the **later of** `term.startDate` and the first day of the calendar month containing `term.endDate`. Applies to generation and regeneration; no upper bound (post-term regeneration stays allowed). | Spec §3.1 "Generate: term started", which allowed generation from the first term day. |
| D2 | Sending requires a **full-term snapshot**: persisted `aggregation.period.end === term.endDate`, in addition to reviewed status and term end (`today > term.endDate`). A preliminary final-month snapshot must be refreshed (manual reports) or regenerated (AI reports) before sending. | Clarifies "sending requires a completed term, full-term snapshot, reviewed report". |
| D3 | Replacing the snapshot — by regeneration or by the explicit evidence refresh — invalidates a previous review (back to draft). Manual evidence refresh preserves the teacher-authored narrative. | Operationalizes spec §7.1 write rules. |
| D4 | Review eligibility reads the **persisted snapshot** tier, never a live recomputation. Assisted-tier reports refuse review until `is_edited`. Manual-tier reports may be reviewed/sent; manual tier blocks AI generation only. | Clarifies spec §3 / §3.1. |

Assumptions recorded for owner override (not blocking):

- A1: manual first save is allowed from term start (spec §3.2 gate order is preserved); only AI
  generation is gated by D1. The workspace UI will lead teachers to the final month anyway.
- A2: the guardian block shows **all** nonzero mood × appetite pairs (sparse data, ≤ 24 cells);
  no top-N. Snapshot counts stay complete either way.

## Slice status summary

| Slice | Title | Status | Packet |
| --- | --- | --- | --- |
| TR-01 | Read-only observation-volume analysis | packet_ready | `tasks/TR-01-observation-volume.md` |
| TR-02 | Schema and migration | accepted (schema); migration deferred to TR-14 | — |
| TR-03 | Aggregation engine and tests | accepted | — |
| TR-04 | Report workspace and class-overview UX proposal | packet_ready | `tasks/TR-04-ux-proposal.md` |
| TR-05 | Snapshot serialization and repository behavior | accepted (read-validation folded into TR-10) | — |
| TR-06 | Eligibility classifier and policy | merged into TR-08 (classifier exists; approved volume floor applied there) | — |
| TR-07 | AI narrative schema, prompt, adapter, formatting | packet_ready | `tasks/TR-07-ai-layer.md` |
| TR-08 | Single-child generation and regeneration | packet_ready (blocked on TR-01 approval for the volume floor) | `tasks/TR-08-generation.md` |
| TR-09A | Manual report creation and narrative persistence | packet_ready | `tasks/TR-09A-manual-save.md` |
| TR-09B | Review operation | packet_ready | `tasks/TR-09B-review.md` |
| TR-09C | Send operation | packet_ready | `tasks/TR-09C-send.md` |
| TR-09D | Post-term evidence refresh | packet_ready | `tasks/TR-09D-evidence-refresh.md` |
| TR-10 | Kid termly report workspace (loader + lifecycle editor) | packet_ready | `tasks/TR-10-workspace.md` |
| TR-11A | Narrative editor and report workspace | merged into TR-10 (loader alone has no verifiable behavior; layer split rejected) | — |
| TR-11B | Guardian-facing quantitative snapshot component | packet_ready | `tasks/TR-11B-guardian-block.md` |
| TR-12A | Term report overview read model | packet_ready | `tasks/TR-12A-overview-read-model.md` |
| TR-12B | Term report class list UI | packet_ready | `tasks/TR-12B-class-list-ui.md` |
| TR-13A | Batch generation orchestration | packet_ready | `tasks/TR-13A-batch-service.md` |
| TR-13B | Batch generation UI integration | packet_ready | `tasks/TR-13B-batch-ui.md` |
| TR-14 | Cross-feature integration and campaign acceptance | packet_ready | `tasks/TR-14-integration.md` |

Allowed statuses: `planned`, `packet_ready`, `in_progress`, `awaiting_human`, `accepted`, `blocked`, `cancelled`.

## Execution order

Execute strictly in this order. One slice per fresh coding session.

| Order | Slice | Depends on | Human gates |
| ---: | --- | --- | --- |
| 1 | TR-01 | — | Owner approves measured floor value |
| 2 | TR-04 | — | UX approval (G3) |
| 3 | TR-07 | — | — |
| 4 | TR-08 | TR-07, TR-01 approval | — |
| 5 | TR-09A | TR-08 (same service/action files) | — |
| 6 | TR-09B | TR-09A | — |
| 7 | TR-09C | TR-09B | — |
| 8 | TR-09D | TR-09A | — |
| 9 | TR-12A | TR-08 (tier helper) | — |
| 10 | TR-10 | TR-08, TR-09C, TR-09D, TR-04 | — |
| 11 | TR-11B | TR-10, TR-04 | Owner may override A2 |
| 12 | TR-12B | TR-12A, TR-04 | — |
| 13 | TR-13A | TR-08 | — |
| 14 | TR-13B | TR-13A, TR-12B | — |
| 15 | TR-14 | all above | Human smoke test (G8) |

Dependency graph (text):

```text
TR-01 ──(approval)──► TR-08 ──► TR-09A ──► TR-09B ──► TR-09C ──┐
TR-07 ───────────────► TR-08                    │               │
TR-04 ──► TR-10 / TR-11B / TR-12B               ▼               ▼
TR-09A ──► TR-09D ───────────────────────────► TR-10 ──► TR-11B
TR-08 ──► TR-12A ──► TR-12B ──────────────────────────────► TR-13B
TR-08 ──► TR-13A ─────────────────────────────────────────► TR-13B
all ──────────────────────────────────────────────────────► TR-14
```

**Next dependency-ready slice: TR-01** (`tasks/TR-01-observation-volume.md`).

## Pending human decisions

| # | Decision | Owner input needed at | Default if unanswered |
| - | --- | --- | --- |
| 1 | Absolute present-day floor (`MIN_PRESENT_OBSERVATIONS`) | TR-01 completion | Gate stays disabled; TR-08 is blocked from completion |
| 2 | Guardian co-occurrence display: all nonzero pairs vs top-N | TR-11B | A2 — all pairs |
| 3 | Manual save before the final month (A1) | any time | Allowed, per spec §3.2 |

No other owner decisions are pending. Schema, timing, lifecycle and narrative contracts are
approved (TR-00 §3 / spec rev. 2 + deltas D1–D4).

## Execution rules

1. Execute only the first dependency-ready slice with a complete, approved task packet.
2. One slice per fresh agent session by default.
3. A slice must pass its required agent-owned verification and human acceptance before the next
   dependent slice begins.
4. Never infer approval from silence.
5. If the next slice has no complete packet, stale assumptions, or invalidated dependencies,
   prepare a proposed packet/update and stop. Do not invent requirements or authorization.
6. If a completed slice changes a shared contract or upstream decision, identify and update
   affected downstream packets before continuing.
7. Do not create migration files during slices — `db:push` only. The single branch migration is
   generated in TR-14.
8. Do not re-implement accepted work (TR-02, TR-03, TR-05). Extend it only as a slice's packet
   explicitly states.

## Phase acceptance

- [ ] All in-scope slices accepted.
- [ ] Cross-slice integration verified.
- [ ] Critical defects resolved or explicitly accepted as blockers/deferred risks.
- [ ] Applicable project quality controls reviewed.
- [ ] Single branch migration generated and its application authorized per project rules.
- [ ] Human end-to-end smoke test completed.
- [ ] `graphify update . --force` and `codegraph index` reindexed.
