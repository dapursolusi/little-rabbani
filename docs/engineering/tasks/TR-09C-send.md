# Task Packet — TR-09C Send operation

## Classification

- Project: Little Rabbani
- Type: `feature_slice`
- Mode: `autonomous`
- Priority: 8
- Size: S
- Cost ceiling: one implementation pass, one correction cycle
- Branch / worktree: `feat/term-report`

## Outcome

A teacher can mark a reviewed termly report as sent, but only after the term has ended **and** the
persisted snapshot covers the complete term. A preliminary final-month snapshot cannot be sent
unrefreshed.

## Scope

### In scope

- `src/lib/errors/business-error.ts` — add `TermNotEndedError`
  ("Batch belum berakhir. Laporan dapat dikirim setelah batch selesai.") and
  `TermlySnapshotStaleError`
  ("Data laporan belum mencakup seluruh periode batch. Perbarui atau buat ulang laporan sebelum mengirim.").
- `src/features/report/kid/termly/services.ts` — `markTermlyReportSent({kidId, termId, sentBy})`:
  1. Term exists → else `ReportNotFoundError` (unknown term is a missing context, message may say
     "Batch tidak ditemukan" using a dedicated class if the existing one's wording is wrong —
     do not change shared wording; add `TermlyTermNotFoundError` only if needed).
  2. `today > term.endDate` (Asia/Jakarta local date) → else `TermNotEndedError`.
  3. Row exists → else `ReportNotFoundError`; sent → `ReportAlreadySentError`.
  4. `reportStatus === reviewed` → else `ReportNotReviewedError`.
  5. Parse the persisted snapshot with `parseTermlyReportSnapshot` (TR-05A) → invalid →
     `TermlySnapshotInvalidError` (no write).
  6. `snapshot.period.end === term.endDate` → else `TermlySnapshotStaleError` (D2).
  7. Narrative non-empty (defense in depth; review already enforced it).
  8. `updateTermlyReport` with `reportStatus: sent`, `sentAt: new Date()`, `sentBy`.
- `src/features/report/kid/termly/actions.ts` — `sendTermlyReport` action (owner gate; `sentBy`
  from the session id, never client input).
- Tests: sends reviewed + complete snapshot after term end; refuses before term end; refuses
  preliminary snapshot (`period.end < term.endDate`); refuses invalid snapshot; refuses unreviewed;
  refuses already sent; records the session user as `sentBy`.

### Explicitly out of scope

- Undo/reopen after send — **no undo-send exists** in the reference implementation (TR-00A D7,
  reconciliation §5.1): monthly has no sent→draft transition and the repository refuses sent
  writes. Sent remains terminal.
- Refresh/regenerate (TR-09D / TR-08 — the error message points the teacher there).
- UI (TR-10D shows the buttons and disabled reasons).

## Existing evidence and context

- Snapshot period: `TermlyReportSnapshot['period']` `{termName, start, end}` —
  `src/features/report/kid/termly/types.ts:119`. `end` is the clipped window end at generation
  time; a complete-term snapshot has `end === term.endDate`.
- Term end comparison precedent: `isTermFinalMonth` and date helpers in
  `src/features/report/utils/eligibility.ts`; `getLocalDateString()` for "today" in Asia/Jakarta.
- Monthly guard set: `ReportNotReviewedError`, `ReportAlreadySentError` in
  `src/lib/errors/business-error.ts`.
- Spec: §3.1 send guard (`TermNotEndedError`), D2 in the backlog.

## Acceptance criteria

- [ ] A reviewed report whose `period.end === term.endDate` sends after the term ends; row becomes
      sent with `sentAt`, `sentBy`.
- [ ] Before term end: `TermNotEndedError`, no write.
- [ ] Reviewed but preliminary snapshot (`period.end < term.endDate`): `TermlySnapshotStaleError`,
      no write.
- [ ] Invalid persisted snapshot: `TermlySnapshotInvalidError`, no write (invalid is checked
      before the period comparison).
- [ ] Unreviewed: `ReportNotReviewedError`; already sent: `ReportAlreadySentError`.
- [ ] `sentBy` always comes from the session, never from the action input (test asserts a spoofed
      input is ignored).
- [ ] Tests, typecheck, lint pass.

## Domain and data

- State transition: `reviewed → sent`. Sent rows refuse every write at the SQL level (already
  enforced by the repository).
- "Full-term snapshot" means the aggregation window covered `term.startDate → term.endDate`; it
  does not imply 100% observation capture.

## Project constraints

- Actions parse-only; discriminated union; no `any`; no `console.*`.
- Do not add a delete/undo path for sent reports.

## Required approvals and gates

| Gate                    | Required? | Owner | Evidence                       | Status           |
| ----------------------- | --------- | ----- | ------------------------------ | ---------------- |
| Intent and scope        | Yes       | Human | This packet                    | approved (TR-00) |
| Domain/data             | N/A       | —     | Approved (spec §3.1, D2)       | not_applicable   |
| UX                      | N/A       | —     | No UI                          | not_applicable   |
| Execution authorization | Yes       | Agent | Plan                           | pending          |
| Quality evidence        | Yes       | Agent | Tests                          | pending          |
| Human acceptance        | No        | —     | Exercised via TR-10A–F / TR-14 | not_applicable   |

## Execution plan and stop conditions

- Dependencies: TR-09B (same service/action files; review must exist for the guard to mean
  anything), TR-05A (snapshot parser).
- Verification: `bunx vitest run tests/unit/features/report/termly`, typecheck, lint.
- Stop and ask if: the guard order between `TermNotEndedError`, `TermlySnapshotInvalidError` and
  `TermlySnapshotStaleError` must differ from the order above (all can apply; order determines the
  message a teacher sees, and TR-10D mirrors this exact order).

## Completion

- Status: complete — implementation and agent verification done; human acceptance via TR-10/TR-14.
- Delivery evidence: `markTermlyReportSent` (`termly/services.ts`) enforces the packet's guard
  order; `sendTermlyReport` action derives `sentBy` from the session id (never input);
  `TermNotEndedError` + `TermlySnapshotStaleError` added; `updateTermlyReport` gained an optional
  `expectedStatus` compare-and-set so a concurrent narrative save (D3 revert to draft) cannot be
  overtaken by a stale-reviewed send (review finding, applied). Tests:
  `tests/integration/report/termly/send-lifecycle.test.ts` (13) + repository SQL test +
  in-memory store contract. Verified: 120 termly tests green, `tsc --noEmit` clean, prettier
  clean, eslint 0 errors (send carries the same pre-existing complexity warning shape as its two
  siblings). Full suite 465 passed / 4 pre-existing failures (out of campaign scope).
- Human verification handoff: none beyond TR-10.
- Working-memory update: send built; TR-10D executable after TR-09D.
- Next action: TR-09D.
