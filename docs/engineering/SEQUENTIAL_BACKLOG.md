# Little Rabbani — Termly Report V1 Sequential Backlog

Campaign: **Termly Report V1** (end-of-term progress summary)
Planning task: TR-00 (reconciliation + campaign preparation, 2026-11-20)
Corrections task: TR-00A (owner-review corrections, 2026-11-20)
Canonical specification: [`docs/specs/009-termly-report-v1.md`](../specs/009-termly-report-v1.md) (rev. 2, amended by the recorded deltas below)
Reconciliation evidence: [`TR-00-reconciliation.md`](TR-00-reconciliation.md) (§8 records the TR-00A corrections)
Execution branch: `feat/term-report` (parent `main`)

## Campaign definition

**Outcome:** teachers can generate, edit, review and send a per-child termly report, and see a
class-level term overview with batch generation. The guardian-facing report is narrative
(four sections) plus a deterministic quantitative block rendered from a persisted aggregation
snapshot, with a copy/share output the teacher can hand to guardians.

**Included capabilities:**

- Owner-approved volume gate applied to eligibility.
- Termly AI narrative (four sections), formatting, and single-child generation/regeneration.
- Lifecycle: manual creation, review, send, post-term evidence refresh.
- Individual report workspace (loader + read-only workspace, editor, lifecycle controls).
- Guardian-facing quantitative snapshot block + share output.
- Class term overview read model and list UI.
- Batch generation orchestration and UI.
- Campaign integration, single branch migration, smoke-test preparation.

**Explicit exclusions:** formal developmental assessment (extension seam only), inferential
statistics, new daily-observation fields, prompt optimization, guardian portal, notification/
delivery channels beyond the existing "sent" state and clipboard copy, schema changes beyond the
approved §7 shape.

**Phase acceptance conditions:**

- All in-scope slices accepted; cross-slice integration verified (TR-14).
- Single branch migration generated once at PR time; applied only per project database rules.
- Human end-to-end smoke test completed (generate in final month → edit → undo unsaved edits →
  review → blocked send → term end → refresh/regenerate → send → sent is terminal).
- `graphify` / `codegraph` reindexed after the campaign.

**Last reconciled against repository:** 2026-11-20, commit `f496887` plus the TR-00A planning-doc
corrections (uncommitted at planning time).

## Recorded owner decisions (contract deltas vs spec rev. 2)

D1–D4 are the TR-00 owner decisions of 2026-11-20. D5–D10 are the TR-00A corrections of
2026-11-20. They override the committed spec text where they differ; the spec carries a matching
"Rev. 3 decisions" note for D1–D4.

| Delta | Decision                                                                                                                                                                                                                                                                                                        | Supersedes / clarifies                                                                |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| D1    | Generation opens on the **later of** `term.startDate` and the first day of the calendar month containing `term.endDate`. Applies to generation and regeneration; no upper bound (post-term regeneration stays allowed).                                                                                         | Spec §3.1 "Generate: term started", which allowed generation from the first term day. |
| D2    | Sending requires a **full-term snapshot**: persisted `aggregation.period.end === term.endDate`, in addition to reviewed status and term end (`today > term.endDate`). A preliminary final-month snapshot must be refreshed (manual reports) or regenerated (AI reports) before sending.                         | Clarifies "sending requires a completed term, full-term snapshot, reviewed report".   |
| D3    | Replacing the snapshot — by regeneration or by the explicit evidence refresh — invalidates a previous review (back to draft). Manual evidence refresh preserves the teacher-authored narrative.                                                                                                                 | Operationalizes spec §7.1 write rules.                                                |
| D4    | Review eligibility reads the **persisted snapshot** tier, never a live recomputation. Assisted-tier reports refuse review until `is_edited`. Manual-tier reports may be reviewed/sent; manual tier blocks AI generation only.                                                                                   | Clarifies spec §3 / §3.1.                                                             |
| D5    | **Manual first save is allowed from term start** (TR-00 assumption A1 approved). Only AI generation/regeneration is D1-gated.                                                                                                                                                                                   | Closes TR-00 A1; spec §3.2 gate order preserved.                                      |
| D6    | **The guardian block shows all nonzero mood × appetite pairs** (TR-00 assumption A2 approved). No top-N.                                                                                                                                                                                                        | Closes TR-00 A2; spec §8 question 4 resolved.                                         |
| D7    | **Undo follows the actual monthly lifecycle.** Source inspection (TR-00A) found no sent→draft transition anywhere; monthly's undo is a single-level editor content restore before send. Termly mirrors that and adds no undo-send. Assistant working memory's "send/undo lifecycle" refers to that editor undo. | Resolves TR-00A correction 1; see reconciliation §5.1.                                |
| D8    | Persisted `aggregation` JSONB is runtime-validated by one shared parser (TR-05A). Invalid snapshots never crash a consumer: review/send refuse, reads degrade to an explicit unavailable state, guardian share is disabled.                                                                                     | Operationalizes the TR-00 §3 discrepancy 6.                                           |
| D9    | Batch generation distinguishes four outcomes: generated, skipped (already exists), manual creation required (insufficient data), failed (real error). The client never renders "manual required" as a failure.                                                                                                  | TR-00A correction 6.                                                                  |
| D10   | The guardian-facing share output is the narrative + the persisted quantitative block + as-of date + coverage numerator/denominator with caveat. Reuses the established clipboard-copy pattern (daily report); no new portal or channel.                                                                         | TR-00A correction 7; see reconciliation §5.7.                                         |

## Slice status summary

| Slice  | Title                                                  | Status                                                                                                                                                                  | Packet                                |
| ------ | ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| TR-01  | Read-only observation-volume analysis                  | accepted (2026-11-20) — owner approved `MIN_PRESENT_OBSERVATIONS = 10`, provisional; revisit Jan 2027 after Batch II completes (`docs/specs/termly-volume-analysis.md`) | `tasks/TR-01-observation-volume.md`   |
| TR-02  | Schema and migration                                   | accepted (schema); migration deferred to TR-14                                                                                                                          | —                                     |
| TR-03  | Aggregation engine and tests                           | accepted                                                                                                                                                                | —                                     |
| TR-04  | Report workspace and class-overview UX proposal        | accepted 2026-11-20 — artifact `docs/specs/termly-report-ux.md` approved (R-1…R-7; R-4 overridden: refresh available for any unsent post-term report)                   | `tasks/TR-04-ux-proposal.md`          |
| TR-05  | Snapshot serialization and repository behavior         | accepted                                                                                                                                                                | —                                     |
| TR-05A | Snapshot runtime validation parser                     | packet_ready                                                                                                                                                            | `tasks/TR-05A-snapshot-validation.md` |
| TR-06  | Eligibility classifier and policy                      | merged into TR-08 (classifier exists; approved volume floor applied there)                                                                                              | —                                     |
| TR-07  | AI narrative schema, prompt, adapter, formatting       | **complete** 2026-11-20 (AI layer + formatting; 67 tests green)                                                                                                         | `tasks/TR-07-ai-layer.md`             |
| TR-08  | Single-child generation and regeneration               | **complete** 2026-11-23 (floor `MIN_PRESENT_OBSERVATIONS = 10` applied; D1 window helper; service + action; 85 tests green)                                             | `tasks/TR-08-generation.md`           |
| TR-09A | Manual report creation and narrative persistence       | **complete** 2026-11-23 (service + action; 10 tests)                                                                                                                    | `tasks/TR-09A-manual-save.md`         |
| TR-09B | Review operation                                       | **complete** 2026-11-23 (lifecycle + action; 11 tests)                                                                                                                  | `tasks/TR-09B-review.md`              |
| TR-09C | Send operation                                         | **complete** 2026-11-23 (guard order + compare-and-set; 13 tests)                                                                                                       | `tasks/TR-09C-send.md`                |
| TR-09D | Post-term evidence refresh                             | **complete** 2026-11-23 (refresh service; 8 tests)                                                                                                                      | `tasks/TR-09D-evidence-refresh.md`    |
| TR-10A | Individual report page, loader and read-only workspace | **complete** 2026-11-23 (loader + workspace + report-panel shell; 28 new tests; dev walk recorded; human acceptance via TR-14)                                          | `tasks/TR-10A-page-loader.md`         |
| TR-10B | Narrative editor and manual save UI                    | **complete** 2026-11-23 (editor + save; 7 tests)                                                                                                                        | `tasks/TR-10B-editor-save.md`         |
| TR-10C | AI generation and regeneration UI                      | **complete** 2026-12-02 (generate/regenerate + D1/tier reasons + confirm + busy-race guard; 11 new tests)                                                               | `tasks/TR-10C-generation-ui.md`       |
| TR-10D | Review and send UI                                     | packet_ready                                                                                                                                                            | `tasks/TR-10D-review-send-ui.md`      |
| TR-10E | Post-term evidence refresh UI                          | packet_ready                                                                                                                                                            | `tasks/TR-10E-refresh-ui.md`          |
| TR-10F | Undo behavior and sent-report immutability UI          | packet_ready                                                                                                                                                            | `tasks/TR-10F-undo-immutability.md`   |
| TR-11A | Narrative editor and report workspace                  | merged into TR-10A/TR-10B (loader-only split rejected)                                                                                                                  | —                                     |
| TR-11B | Guardian-facing quantitative block and share output    | packet_ready                                                                                                                                                            | `tasks/TR-11B-guardian-block.md`      |
| TR-12A | Term report overview read model                        | packet_ready                                                                                                                                                            | `tasks/TR-12A-overview-read-model.md` |
| TR-12B | Term report class list UI                              | packet_ready                                                                                                                                                            | `tasks/TR-12B-class-list-ui.md`       |
| TR-13A | Batch generation orchestration                         | packet_ready                                                                                                                                                            | `tasks/TR-13A-batch-service.md`       |
| TR-13B | Batch generation UI integration                        | packet_ready                                                                                                                                                            | `tasks/TR-13B-batch-ui.md`            |
| TR-14  | Cross-feature integration and campaign acceptance      | packet_ready                                                                                                                                                            | `tasks/TR-14-integration.md`          |

Allowed statuses: `planned`, `packet_ready`, `in_progress`, `awaiting_human`, `accepted`, `blocked`, `cancelled`.

## Execution order

Execute strictly in this order. One slice per fresh coding session; each slice starts only after
its required backend capability and prior workspace foundation have been accepted.

| Order | Slice  | Depends on                        | Human gates                                                                   |
| ----: | ------ | --------------------------------- | ----------------------------------------------------------------------------- |
|     1 | TR-01  | —                                 | **Accepted 2026-11-20** — floor `10` approved (provisional; revisit Jan 2027) |
|     2 | TR-04  | —                                 | **Approved 2026-11-20 (G3)** — R-1…R-7, R-4 overridden                        |
|     3 | TR-07  | —                                 | —                                                                             |
|     4 | TR-05A | TR-05 (types)                     | — (policy approved, D8)                                                       |
|     5 | TR-08  | TR-07, TR-01 approval             | —                                                                             |
|     6 | TR-09A | TR-08 (same service/action files) | —                                                                             |
|     7 | TR-09B | TR-09A, TR-05A                    | —                                                                             |
|     8 | TR-09C | TR-09B, TR-05A                    | —                                                                             |
|     9 | TR-09D | TR-09A                            | —                                                                             |
|    10 | TR-12A | TR-08, TR-05A                     | —                                                                             |
|    11 | TR-10A | TR-08, TR-05A, TR-04 approval     | —                                                                             |
|    12 | TR-10B | TR-10A, TR-09A                    | —                                                                             |
|    13 | TR-10C | TR-10A, TR-10B, TR-08             | —                                                                             |
|    14 | TR-10D | TR-10A, TR-10B, TR-09B, TR-09C    | —                                                                             |
|    15 | TR-10E | TR-10A, TR-10D, TR-09D            | —                                                                             |
|    16 | TR-10F | TR-10B, TR-10C, TR-10D            | —                                                                             |
|    17 | TR-11B | TR-10A, TR-05A, TR-04 approval    | Visual check (G8)                                                             |
|    18 | TR-12B | TR-12A, TR-04 approval            | Visual check (G8)                                                             |
|    19 | TR-13A | TR-08                             | —                                                                             |
|    20 | TR-13B | TR-13A, TR-12B, TR-04 approval    | Batch smoke via TR-14                                                         |
|    21 | TR-14  | all above                         | Human smoke test (G8)                                                         |

Dependency graph (text):

```text
TR-01 ──(floor approved: 10)──► TR-08
TR-07 ────────────────────► TR-08
TR-05A ───────────────────► TR-09B / TR-09C / TR-12A / TR-10A / TR-11B
TR-04 ──(UX approval)─────► TR-10A / TR-11B / TR-12B / TR-13B
TR-08 ──► TR-09A ──► TR-09B ──► TR-09C
TR-09A ──► TR-09D
TR-08 ──► TR-12A ──► TR-12B
TR-10A ──► TR-10B ──► TR-10C ──► TR-10F
TR-10A ──► TR-10D ──► TR-10E / TR-10F
TR-10A ──► TR-11B
TR-13A (TR-08) ──► TR-13B (TR-12B)
all ──────────────────────────────────────────► TR-14
```

**Next dependency-ready slice:** **TR-07** (`tasks/TR-07-ai-layer.md`). TR-04 G3 was approved
2026-11-20 (`docs/specs/termly-report-ux.md`; R-1…R-7, R-4 overridden), so TR-10A–F, TR-11B,
TR-12B and TR-13B may start once their other dependencies land.

## Pending human decisions

| #   | Decision                                                                                                                                                  | Owner input needed at | Default if unanswered |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | --------------------- |
| —   | None. G3 approved 2026-11-20 — R-1…R-7 ratified, R-4 overridden (refresh available for any unsent post-term report).                                      | —                     | —                     |
| —   | No other decision pending. The absolute present-day floor (`MIN_PRESENT_OBSERVATIONS = 10`) was approved 2026-11-20 as a provisional operational minimum. | —                     | —                     |

**Scheduled revisit (not a pending decision):** re-evaluate `MIN_PRESENT_OBSERVATIONS`
in January 2027 after Batch II 2026 completes, against a complete-term distribution
(TR-01 analysis §8). Until then, `10` stands and TR-08 applies it.

Schema, timing, lifecycle, narrative, guardian-display, undo, snapshot-validation and
batch-outcome contracts are approved (TR-00 deltas D1–D4, TR-00A deltas D5–D10).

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
