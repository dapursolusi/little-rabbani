# Task Packet — TR-01 Read-only observation-volume analysis

## Classification

- Project: Little Rabbani
- Type: `investigation`
- Mode: `investigation_only`
- Priority: 1 (first, unblocks TR-08)
- Size: S
- Cost ceiling: small; one read-only measurement pass, no retries
- Branch / worktree: `feat/term-report` (no source changes)

## Outcome

A measured distribution of per-child observation volume across dev-database terms, and a concrete
proposed value for `MIN_PRESENT_OBSERVATIONS` in `src/features/report/kid/termly/constants.ts:37`
(currently `null`). The owner approves or rejects the proposed value; approval unblocks TR-08.

## Scope

### In scope

- Read-only SQL/drizzle `SELECT`s against the **development** Neon database (no writes).
- Per kid-term: present observation days, observation days, recorded DCR days (opportunity days),
  term window `term.startDate → min(term.endDate, today)` in Asia/Jakarta.
- Distribution statistics (min / median / p75 / p90 / max), per-term breakdown.
- A written recommendation with rationale and the exact owner question.
- Output file: `docs/specs/termly-volume-analysis.md` (new, committed).

### Explicitly out of scope

- Any code change, including the constant itself (TR-08 applies the approved value).
- Any database write, migration, or `db:push`.
- Any query against a shared/preview/production database.
- Prompt or eligibility-policy changes.

## Existing evidence and context

- Metric definition and measurement method: `docs/specs/009-termly-report-v1.md` §3, §10
  (the 2026-11-18 measurement is historical evidence only; re-measure).
- Aggregation the floor must protect: `src/features/report/kid/termly/aggregation.ts:212`
  (`aggregateTermlyReport`), `eligibilityTier` at `:53`.
- Existing constants and rationale: `src/features/report/kid/termly/constants.ts:22-37`.
- Data sources: `dcr_observation` and `daily_class_report` (`src/db/schema/daily.ts`), live
  enrollment class via `kid_enrollment` (`src/db/schema/enrollment.ts`).
- Reusable window/date helpers: `src/utils/date.ts` (`getLocalDateString`, Asia/Jakarta).

## Acceptance criteria

- [ ] The analysis document states the exact query (or a faithful description) and the exact
      window definition used, so the number is reproducible.
- [ ] Per-kid-term rows are listed (term, kid label or anonymized id, present days, observation
      days, DCR days).
- [ ] Distribution statistics are present; terms with too few recorded DCR days to represent a
      real term are called out and excluded from the recommendation reasoning.
- [ ] A single proposed `MIN_PRESENT_OBSERVATIONS` value is stated, or an explicit
      "cannot calibrate yet — keep `null`" recommendation with the reason.
- [ ] The owner question is stated verbatim for approval.
- [ ] No database writes occurred and no source file changed (`git status` shows docs only).

## Domain and data

- The floor gates only AI generation eligibility; the percentage gates (75/50) stay unchanged.
- `MIN_PRESENT_OBSERVATIONS = null` disables the volume gate — a known, visible gap, never a
  silent omission.
- Do not invent a value. If the data cannot support one, say so.

## Project constraints

- Bun only: `bun --env-file=.env.local <script>` or `bun run`. Never npm/npx.
- Credentials: read `.env.local` via `--env-file`; never print or log secret values.
- The measurement script is temporary. Run it from the repository root (so `@/` path aliases
  resolve), then delete it before finishing. Do not commit it.
- If database credentials are unavailable or the target is ambiguous, stop and ask.

## Required approvals and gates

| Gate                          | Required? | Owner | Evidence                                                                            | Status           |
| ----------------------------- | --------- | ----- | ----------------------------------------------------------------------------------- | ---------------- |
| Intent and scope              | Yes       | Human | This packet                                                                         | approved (TR-00) |
| Investigation                 | Yes       | Agent | Analysis doc                                                                        | passed           |
| Domain decision (floor value) | Yes       | Human | `MIN_PRESENT_OBSERVATIONS = 10` approved 2026-11-20 (provisional; revisit Jan 2027) | approved         |
| Implementation                | N/A       | —     | No code in this slice                                                               | not_applicable   |
| Human acceptance              | Yes       | Human | Recorded approval 2026-11-20                                                        | approved         |

## Execution plan and stop conditions

- Verification plan: reproduce one kid-term by hand from the listed query; confirm totals.
- Stop and ask if: credentials are absent; the only reachable database is shared/production; the
  data is so thin that any value would be a guess (then recommend keeping `null`).

## Completion

- Status: `accepted` — owner approved `MIN_PRESENT_OBSERVATIONS = 10` on 2026-11-20,
  treating it as a provisional operational minimum (not statistically calibrated, not
  proof of full-term evidence completeness), with a revisit in January 2027 after
  Batch II 2026 completes.
- Delivery evidence: `docs/specs/termly-volume-analysis.md` (measured distribution,
  reproduction, approved value, caveats). Read-only access to the `.env.local`
  development database; no writes; no source changes; no temporary script created
  (queries ran inline). Changed files: `docs/specs/termly-volume-analysis.md` (new),
  this packet, `docs/engineering/SEQUENTIAL_BACKLOG.md`, `docs/specs/009-termly-report-v1.md`,
  `docs/engineering/tasks/TR-08-generation.md`, `temp/working-memory.md`.
- Human verification handoff: approval recorded 2026-11-20 (value + provisional framing
  - revisit trigger). `constants.ts` intentionally unchanged — TR-08 applies it.
- Working-memory update: done — decision recorded; TR-08 unblocked.
- Next action: TR-04 (UX proposal, G3 gate) in a fresh session; TR-08 applies the
  approved constant.
