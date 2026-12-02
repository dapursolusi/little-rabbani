# Task Packet — TR-11B Guardian-facing quantitative block and share output

## Classification

- Project: Little Rabbani
- Type: `feature_slice`
- Mode: `gated` (requires TR-04 UX approval)
- Priority: 17
- Size: M
- Cost ceiling: one implementation pass, one correction cycle
- Branch / worktree: `feat/term-report`

## Outcome

The termly workspace renders a deterministic "Ringkasan Data Perkembangan" block built from the
**persisted snapshot** — visually separate from the AI narrative — with its as-of date, and offers
a **copy/share output** the teacher hands to guardians: the four-section narrative plus the
quantitative block, the as-of date, and the capture-coverage numerator/denominator with its
caveat. What the guardian receives can never drift from the evidence behind it.

## Scope

### In scope

- `src/features/report/kid/termly/components/guardian-summary.tsx` — new component rendering the
  approved `TermlyReportSnapshot` (already parsed by TR-05A; the component receives the parsed
  object, never parses JSON itself):
  1. Period: term name, start–end, "Data per {formatDate(aggregatedAt)}".
  2. Capture coverage: `kidObservationDays / dcrOpportunityDays` + percent with the caveat
     "dihitung dari hari laporan kelas yang tercatat".
  3. Attendance counts + present share of observation days.
  4. Mood counts (+ share of present days).
  5. Appetite counts (+ share of present days).
  6. Mood × appetite pairs over `total` — **all nonzero pairs** (D6); no top-N.
  7. Long runs, only when present.
  8. Neutral "belum ada data" line for empty groups.
- `src/features/report/kid/termly/components/share-report.ts` (or a `handleShare` inside the panel
  — follow the approved UX) — builds the guardian-facing text and copies it with
  `navigator.clipboard.writeText` + sonner toast, exactly the mechanism used by
  `src/features/daily-class-report/components/report.tsx:157`. Text layout:
  ```
  Laporan Triwulanan · {kid name}
  {term name} · {start} – {end}
  Data per {aggregatedAt}

  {narrative (four sections)}

  Ringkasan Data Perkembangan
  Kehadiran: …
  Perasaan: …
  Nafsu makan: …
  Kombinasi perasaan & nafsu makan: …
  Cakupan observasi: {n}/{d} hari laporan kelas tercatat ({pct}%)
  Catatan: dihitung dari hari laporan kelas yang tercatat, bukan seluruh hari batch.
  ```
  Rendering the quantitative part reuses the same formatter used by the block so the on-screen and
  copied numbers cannot diverge (one pure `buildGuardianSummaryText` / section formatter).
- Mount the block and the share control in the TR-10A workspace (per the approved UX; only when a
  report exists and the snapshot parses). Share is **disabled** with an explanation when the
  snapshot is invalid or no report exists.
- Tests: block with a fixed snapshot (pairs, shares, caveat text, as-of date, empty-group lines,
  all-pairs rendering — assert a second pair is present, not truncated); invalid snapshot →
  unavailable state + disabled share; share text contains the narrative, each section, the as-of
  date, the numerator/denominator and the caveat; clipboard failure surfaces an error toast.

### Explicitly out of scope

- Any AI text inside the block (it is never AI-generated).
- Notes and individual observation dates (not shown to guardians).
- Guardian portal, notifications, email/WhatsApp delivery — the clipboard copy is the channel
  (D10: reuse the established mechanism).
- Modifying the snapshot contract or writing new snapshots.

## Existing evidence and context

- Snapshot shape: `TermlyReportSnapshot` (`src/features/report/kid/termly/types.ts:115`); written by
  `buildTermlyReportSnapshot`; stored in `termly_kid_report.aggregation`; runtime-parsed by
  `parseTermlyReportSnapshot` (TR-05A).
- Block contents: spec §5 (items 1–7).
- Share precedent (the established sharing mechanism): `daily-class-report/components/report.tsx`
  — per-kid "salin ke clipboard" + toast. No monthly copy/share exists; this is the pattern to
  reuse, not a new channel (reconciliation §5.7).
- Labels: `KID_ATTENDANCE_LABELS`, `KID_MOOD_LABELS`, `KID_APPETITE_LABELS`
  (`src/features/daily-class-report/constants.ts`).
- As-of honesty rule: snapshot is the authority; teacher UI shows live data (TR-10A); the as-of
  date keeps the difference visible.
- Approved UX artifact: `docs/specs/termly-report-ux.md` (TR-04) must define the block layout and
  share copy.

## Acceptance criteria

- [ ] Block renders only from the parsed persisted snapshot, not from live aggregation.
- [ ] Coverage shows numerator/denominator and the caveat; never a bare percentage.
- [ ] All seven content groups render when data exists; empty groups render "belum ada data".
- [ ] All nonzero mood × appetite pairs render; no top-N truncation (D6).
- [ ] Mood/appetite shares use `presentDays` as denominator; co-occurrence counts sum to `total`.
- [ ] As-of date uses `aggregatedAt`.
- [ ] Invalid persisted snapshot → unavailable state and disabled share; no page crash (TR-05A).
- [ ] Share copies narrative + block + as-of date + coverage numerator/denominator and caveat, and
      confirms with a toast; clipboard failure shows an error toast.
- [ ] Visually distinct from the narrative; responsive on mobile.
- [ ] Tests, typecheck, lint pass.

## Domain and data

- Deterministic app-code rendering; no AI, no inference, sparse cells stay sparse.
- `tier` inside `coverage` is not shown to guardians.
- The copied text is a projection of stored data; it never recomputes anything.

## Project constraints

- Do not edit `src/components/ui/`; reuse Card/Badge primitives.
- No `any`; no `console.*`; the component receives validated data.

## Required approvals and gates

| Gate                    | Required? | Owner | Evidence                                                   | Status                                        |
| ----------------------- | --------- | ----- | ---------------------------------------------------------- | --------------------------------------------- |
| Intent and scope        | Yes       | Human | This packet                                                | approved (TR-00A D6, D10)                     |
| UX                      | Yes       | Human | `termly-report-ux.md` (TR-04)                              | approved 2026-11-20 (R-1…R-7; R-4 overridden) |
| Co-occurrence display   | —         | —     | All nonzero pairs approved (D6); no owner override pending | not_applicable                                |
| Domain/data             | N/A       | —     | No contract change                                         | not_applicable                                |
| Execution authorization | Yes       | Agent | Plan                                                       | passed                                        |
| Quality evidence        | Yes       | Agent | Tests                                                      | passed 2026-12-02                             |
| Human acceptance        | Yes       | Human | Visual check + TR-14 smoke step 5                          | pending                                       |

## Execution plan and stop conditions

- Dependencies: TR-10A, TR-05A, TR-04 approval.
- Verification: `bunx vitest run tests/unit/features/report/termly`, typecheck, lint, dev render
  with a real snapshot; copy and compare the clipboard text to the screen.
- Stop and ask if: the snapshot schema must change to support rendering (it should not); the
  approved UX proposes a delivery channel other than clipboard copy (that would be a new product
  capability, not this slice).

## Completion

- Status: implementation complete — human validation pending (G8)
- Delivery evidence: `guardian-summary.tsx` (block + `guardianSummarySections` + pure
  `buildGuardianSummaryText` + A15 unavailable card); mounted in the TR-10A workspace aside only
  when a report exists and the snapshot parses; `tests/unit/features/report/termly/guardian-summary.test.tsx`
  (8 tests) + 3 mount tests in `client.test.tsx`. Termly suite 170/170, full suite 578/578,
  typecheck clean, prettier clean, lint 0 errors.
- Human verification handoff: open a reviewed/sent report, compare block numbers to the live
  summary, confirm the as-of label, copy the share text and read it.
- Working-memory update: guardian block + share built; TR-14 executable when everything else lands.
- Next action: TR-12B (per execution order).
