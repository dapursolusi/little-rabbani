# Task Packet — TR-07 AI narrative layer (schema, prompt, adapter, formatting)

## Classification

- Project: Little Rabbani
- Type: `feature_slice`
- Mode: `autonomous`
- Priority: 3
- Size: S
- Cost ceiling: one implementation pass, one correction cycle
- Branch / worktree: `feat/term-report`

## Outcome

A termly AI pipeline that turns `TermlyReportEvidence` (already defined,
`src/features/report/kid/termly/types.ts:100`) into four-section narrative text, without any
lifecycle, persistence or UI. After this slice, `generateTermlyReportDraft(evidence)` and
`formatTermlyDraft(output)` exist and are unit-tested against a mocked provider.

## Scope

### In scope

- `src/features/report/ai/model.ts` — move `generateReportModel` from
  `src/features/report/kid/monthly/ai/model.ts`; update monthly's import (spec §6 prep refactor).
- `src/features/report/kid/termly/ai/output.schema.ts` — `termlyReportOutputSchema`
  (spec §4.2, exactly four top-level keys: `overall`, `progress[]`, `needsAttention[]`,
  `recommendations.school[]`, `recommendations.home[]`).
- `src/features/report/kid/termly/ai/prompt.ts` — instructions per spec §4.3.
- `src/features/report/kid/termly/ai/generate.ts` — `generateTermlyReportDraft(evidence)` with
  bounded provider call (mirror `kid/monthly/ai/generate.ts`: `maxRetries: 1`, `totalMs: 90_000`).
  Export the timeout constant for the page's `maxDuration` reference.
- `src/features/report/utils/format.ts` — add `formatTermlyDraft`; keep existing `formatDraft`.
- Unit tests: output schema shape, prompt contract, generate adapter (mocked `ai` module, same
  seam as `tests/unit/features/report/kid/ai/generate.test.ts`), formatter (all four sections,
  empty section omission, empty recommendations subsection omission).

### Explicitly out of scope

- Services, actions, eligibility guards, persistence (TR-08/09A).
- Pages or components.
- Prompt tuning / evaluation against real model output.
- Regeneration semantics.

## Existing evidence and context

- Evidence DTO: `TermlyReportEvidence` — already produced by `buildTermlyReportSnapshot` /
  `aggregateTermlyReport`. The adapter consumes the evidence object as-is; the service (TR-08)
  composes `child` + `period` + aggregation fields.
- Formatter target text (spec §1):
  `Ringkasan Perkembangan` / `Kemajuan dan Pencapaian` / `Hal yang Perlu Diperhatikan` /
  `Rekomendasi untuk Sekolah dan Rumah` with `Untuk Sekolah:` / `Untuk Rumah:` sublabels.
  Omit an empty section; omit an empty recommendation subsection label; both empty → omit the
  whole recommendations section. Bullets as `- `.
- Monthly precedent: `src/features/report/kid/monthly/ai/{prompt,output.schema,generate,model}.ts`.

## Acceptance criteria

- [ ] `generateReportModel` lives at `src/features/report/ai/model.ts`; monthly imports it from
      there; no duplicate model instance remains.
- [ ] `termlyReportOutputSchema` accepts the §4.2 shape and rejects a missing key (unit test).
- [ ] `generateTermlyReportDraft` passes `JSON.stringify(evidence)` as the prompt, uses
      `Output.object({ schema })`, `maxRetries: 1`, and a total timeout, verified via the mocked
      provider seam.
- [ ] `formatTermlyDraft` emits the four headings only when content exists; both-empty
      recommendations omit the whole section; ordering matches spec §1.
- [ ] Prompt contains the mandatory prohibitions (no scores/percentiles/stages; no diagnosis; no
      causal claims; co-occurrence only as observed repetition; omit unevidenced sections;
      Indonesian for guardians).
- [ ] `bun run typecheck` and the new tests pass; existing monthly AI tests still pass.

## Domain and data

- Evidence-only prompting; the AI never computes numbers — counts arrive pre-computed.
- Quantitative context is never narrated as scores; it is the separate guardian block (TR-11B).
- Indonesian output; warm register.

## Project constraints

- Do not edit `src/components/ui/`.
- No `any`; no `console.log`; server code uses `logger` if logging is needed.
- `OPENROUTER_MODEL` is registered in `env.mjs` — do not add env vars.
- Follow existing AI module layout and the mocked-provider test pattern.

## Required approvals and gates

| Gate                         | Required? | Owner | Evidence                            | Status           |
| ---------------------------- | --------- | ----- | ----------------------------------- | ---------------- |
| Intent and scope             | Yes       | Human | This packet                         | approved (TR-00) |
| Existing-state investigation | Yes       | Agent | Code cited above                    | passed           |
| UX                           | N/A       | —     | No UI                               | not_applicable   |
| Domain/data                  | N/A       | —     | Contract already approved (spec §4) | not_applicable   |
| Execution authorization      | Yes       | Agent | Plan below                          | passed           |
| Implementation               | Yes       | Agent | Diff                                | passed           |
| Quality evidence             | Yes       | Agent | Tests, typecheck, lint              | passed           |
| Human acceptance             | No        | —     | Unit-testable behavior              | not_applicable   |

## Execution plan and stop conditions

- Verification:
  `bunx vitest run tests/unit/features/report/kid/ai tests/unit/features/report/termly tests/unit/lib/format.test.ts`,
  `bun run typecheck`, `bun run lint`.
- Stop and ask if: moving `generateReportModel` would break another consumer (inspect all imports
  first — expected: monthly only); the provider abstraction cannot express the required timeout.

## Completion

- Status: **complete** (2026-11-20).
- Delivery evidence: 67 tests green across the packet's verification set (incl. 9 new termly AI/format
  tests, 4 new formatter cases); `bun run typecheck` exit 0; lint 0 errors (5 pre-existing warnings in
  untouched monthly code). Two-axis review applied: prompt now forbids §1 "Must avoid" items and
  returns empty values instead of dropping keys (schema marks all four required); formatter trims and
  drops blank bullets; dead timeout assertion removed; `model.test.ts` moved to `tests/unit/features/report/ai/`.
  Model tests unchanged in behavior — import path only.
- Human verification handoff: none required (no user-visible behavior yet).
- Working-memory update: mark AI layer built; TR-08 executable.
- Next action: TR-08 (TR-01 floor approved 2026-11-20: `MIN_PRESENT_OBSERVATIONS = 10`).
