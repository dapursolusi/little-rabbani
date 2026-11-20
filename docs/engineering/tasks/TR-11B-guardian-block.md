# Task Packet — TR-11B Guardian-facing quantitative snapshot component

## Classification

- Project: Little Rabbani
- Type: `feature_slice`
- Mode: `gated` (requires TR-04 UX approval; owner may override assumption A2)
- Priority: 11
- Size: M
- Cost ceiling: one implementation pass, one correction cycle
- Branch / worktree: `feat/term-report`

## Outcome

The kid termly workspace renders a deterministic "Ringkasan Data Perkembangan" block built from
the **persisted snapshot** — visually separate from the AI narrative — with the as-of date, so
what the guardian reads can never drift from the evidence behind it.

## Scope

### In scope

- `src/features/report/kid/termly/validation.ts` — new; `termlyReportSnapshotSchema` (zod) mirroring
  `TermlyReportSnapshot`. Drizzle's `$type<>` is compile-time only; a persisted jsonb row must be
  parsed at read time. Invalid → log (server) and render an "data ringkasan tidak tersedia"
  fallback instead of crashing the page.
- `src/features/report/kid/termly/components/guardian-summary.tsx` — new component; renders:
  1. Period: term name, start–end, "Data per {formatDate(aggregatedAt)}".
  2. Capture coverage: `kidObservationDays / dcrOpportunityDays` + percent with the caveat
     "dihitung dari hari laporan kelas yang tercatat".
  3. Attendance counts + present share of observation days.
  4. Mood counts (+ share of present days).
  5. Appetite counts (+ share of present days).
  6. Mood × appetite pairs over `total` (assumption A2: all nonzero pairs; owner may mandate
     top-N — do not implement top-N unless approved).
  7. Long runs, only when present.
- Mount in the TR-10 workspace (preview tab or a dedicated section per the approved UX).
- Tests: component test with a fixed snapshot (pairs, shares, caveat text, as-of date); invalid
  snapshot renders the fallback.

### Explicitly out of scope

- Any AI text inside this block (it is never AI-generated).
- Notes and individual observation dates (not shown to guardians).
- Guardian portal delivery — the block is the guardian preview.
- Modifying the snapshot contract.

## Existing evidence and context

- Snapshot shape: `TermlyReportSnapshot` (`src/features/report/kid/termly/types.ts:115`); written by
  `buildTermlyReportSnapshot`; stored in `termly_kid_report.aggregation`.
- Block contents: spec §5 (items 1–7).
- Labels: `KID_ATTENDANCE_LABELS`, `KID_MOOD_LABELS`, `KID_APPETITE_LABELS`
  (`src/features/daily-class-report/constants.ts`).
- As-of honesty rule: snapshot is the authority; teacher UI shows live data (TR-10); the as-of
  date keeps the difference visible.

## Acceptance criteria

- [ ] Block renders only from the persisted snapshot, not from live aggregation.
- [ ] Coverage shows numerator/denominator and the caveat; never a bare percentage.
- [ ] All seven content groups render when data exists; empty groups render a neutral
      "belum ada data" line rather than an empty shell.
- [ ] Mood/appetite shares use `presentDays` as denominator; co-occurrence counts sum to `total`.
- [ ] As-of date uses `aggregatedAt`.
- [ ] Invalid persisted snapshot → logged and rendered as unavailable, not a page crash.
- [ ] Visually distinct from the narrative; responsive on mobile.
- [ ] Tests, typecheck, lint pass.

## Domain and data

- Deterministic app-code rendering; no AI, no inference, sparse cells stay sparse.
- `tier` inside `coverage` is not shown to guardians.

## Project constraints

- Do not edit `src/components/ui/`; reuse Card/Badge primitives.
- No `any`; server-side validation uses the project logger for the fallback path.

## Required approvals and gates

| Gate | Required? | Owner | Evidence | Status |
| --- | --- | --- | --- | --- |
| Intent and scope | Yes | Human | This packet | approved (TR-00) |
| UX | Yes | Human | `termly-report-ux.md` (TR-04) | pending |
| Co-occurrence display (A2: all pairs) | Conditional | Human | Override only if top-N is wanted | pending |
| Domain/data | N/A | — | No contract change | not_applicable |
| Execution authorization | Yes | Agent | Plan | pending |
| Quality evidence | Yes | Agent | Tests | pending |
| Human acceptance | Yes | Human | Visual check with TR-10 | pending |

## Execution plan and stop conditions

- Dependencies: TR-10, TR-04 approval.
- Verification: `bunx vitest run tests/unit/features/report/termly`, typecheck, lint, dev render
  with a real snapshot.
- Stop and ask if: the owner chooses top-N (needs an approved rule and copy); the snapshot schema
  must change to support rendering (it should not).

## Completion

- Status:
- Delivery evidence:
- Human verification handoff: open a reviewed/sent report, compare block numbers to the live
  summary, confirm the as-of label.
- Working-memory update: guardian block built; TR-14 executable when everything else lands.
- Next action: TR-12B.
