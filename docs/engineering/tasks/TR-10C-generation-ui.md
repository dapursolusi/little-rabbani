# Task Packet — TR-10C AI generation and regeneration UI

## Classification

- Project: Little Rabbani
- Type: `feature_slice`
- Mode: `gated` (requires TR-04 UX approval)
- Priority: 13
- Size: M
- Cost ceiling: one implementation pass, one correction cycle
- Branch / worktree: `feat/term-report`

## Outcome

In the termly workspace, a teacher can generate the first AI draft or regenerate an existing one
when generation is open (D1). Regeneration confirmation matches monthly; the button is absent or
disabled with the D1 explanation before the window opens and in the manual tier.

## Scope

### In scope

- `src/features/report/kid/termly/components/report-panel.tsx` — add the generate/regenerate
  control:
  - disabled before `generationOpensOn(term)` with the D1 explanation ("Laporan triwulanan dapat
    dibuat AI mulai …"), and in manual tier with the insufficient-coverage message;
  - "Buat Draft dengan AI" when no report, "Regenerate" when one exists;
  - regeneration confirmation dialog when dirty, edited, or reviewed (monthly precedence)
    explaining that the narrative and review are replaced and the report returns to draft (D3);
  - adopt the returned narrative, status and edited flag; `router.refresh()`; sonner toasts for
    success and provider failure.
- Regeneration discards the single-level editor undo baseline (TR-10F owns undo wiring; this
  slice only clears/preserves what the panel's existing state does).
- Tests: disabled reason precedence (pre-open, manual tier, busy/sent); regeneration confirm
  required when dirty/edited/reviewed; success/failure toast and state adoption; sent report shows
  no generate control.

### Explicitly out of scope

- The AI pipeline itself (TR-07) and the service guards (TR-08).
- Batch generation (TR-13).
- Undo semantics (TR-10F).

## Existing evidence and context

- Monthly generation control and confirmation copy: `kid/monthly/components/report-panel.tsx`
  (`regenNeedsConfirm`, confirm dialog).
- Service: `generateTermlyReport` (TR-08) — D1 guard, manual-tier refusal, sent refusal,
  provider-failure safety.
- Availability data arrives from the TR-10A loader (`generationOpensOn`, live tier).
- Approved UX artifact: `docs/specs/termly-report-ux.md` (TR-04) must define the disabled copy.

## Acceptance criteria

- [x] Before the generation window: control disabled with the D1 explanation; after: enabled.
- [x] Manual tier: AI generation disabled with the insufficient-coverage message; save remains.
- [x] Regeneration over dirty/edited/reviewed content requires confirmation; cancel changes
      nothing.
- [x] Success adopts the AI narrative and draft status; failure shows the server message and
      leaves the editor untouched.
- [x] Sent report shows no generation control.
- [x] Responsive; tests, typecheck, lint pass.

## Domain and data

- No contract change; the action result contract is authoritative.
- Providers can fail; the service guarantees the existing report is untouched — the UI must not
  optimistically replace content before success.

## Project constraints

- Sonner toasts; no `any`; reuse `ConfirmationDialog`; no edits to `src/components/ui/`.

## Required approvals and gates

| Gate                    | Required? | Owner | Evidence                                                   | Status                                                               |
| ----------------------- | --------- | ----- | ---------------------------------------------------------- | -------------------------------------------------------------------- |
| Intent and scope        | Yes       | Human | This packet                                                | approved (TR-00/TR-00A)                                              |
| UX                      | Yes       | Human | `termly-report-ux.md` (TR-04)                              | approved 2026-11-20 (R-1…R-7; R-4 overridden)                        |
| Volume floor            | Yes       | Human | TR-01 approval reaches the UI via `generationOpensOn`/tier | ready_for_review (TR-01 approved 2026-11-20; wired by TR-08/10A/10C) |
| Domain/data             | N/A       | —     | Approved (TR-08)                                           | not_applicable                                                       |
| Execution authorization | Yes       | Agent | Plan                                                       | passed                                                               |
| Quality evidence        | Yes       | Agent | Tests                                                      | passed                                                               |
| Human acceptance        | Yes       | Human | TR-14 smoke step 2                                         | pending                                                              |

## Execution plan and stop conditions

- Dependencies: TR-10A, TR-10B, TR-08.
- Verification: component tests; `bun run dev` with a term in the final month; force a provider
  failure to verify the error path.
- Stop and ask if: the approval gates create a gap between "generation available" and the tier
  message (they must agree with TR-08's guard order); the UX demands optimistic UI.

## Completion

- Status: implementation complete — human validation pending (G8 via TR-14).
- Delivery evidence: `TermlyReportPanel` gained `tier`/`generationOpen`/`generationOpensOn` props;
  one derived disabled reason in TR-08 guard order (D1 before manual tier), outline
  "Buat Draft dengan AI"/"Regenerate" button with the reason line beneath, monthly-precedence
  `ConfirmationDialog` (dirty/edited/reviewed), success adopts `narrative`/`reportStatus`/`isEdited`
  and refreshes; failure toasts the server message and leaves the editor untouched; sent renders
  no control. The D1 helper moved from the client's tier line into the panel next to the disabled
  button (single copy, R-2 string). Save and the editor are blocked while a generation is in
  flight (the generation upsert has no compare-and-set, so a save racing it would be silently
  overwritten). No undo baseline (TR-10F).
  Tests: `tests/unit/features/report/termly/report-panel.test.tsx` now 19 tests (11 new —
  D1-disabled, manual-tier disabled, D1-before-tier precedence, generate-no-confirm + adoption,
  dirty/edit/reviewed confirm, cancel-no-op, confirm-then-adopt asserts status/edited adoption,
  save-disabled-during-generate, failure-toast, sent-no-control); client test split into a true
  assisted-band case (73% capture, generation enabled) and the manual floor case.
  Termly suite 117/117; full suite 525/525; `bun run typecheck` clean; `bun run lint` 0 errors
  (panel complexity warning matches the monthly reference); prettier clean. Independent review
  (cavecrew-reviewer): 1 blocker (save racing an in-flight generate) fixed, 3 warnings addressed.
- Human verification handoff: generate in the final month, regenerate an edited report, confirm
  the confirmation and resulting draft state.
- Working-memory update: generation UI built; TR-10F executable with TR-10D.
- Next action: TR-10D.
