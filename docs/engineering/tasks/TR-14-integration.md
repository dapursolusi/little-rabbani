# Task Packet — TR-14 Cross-feature integration and campaign acceptance

## Classification

- Project: Little Rabbani
- Type: `feature_slice` (integration + release preparation)
- Mode: `gated` (human smoke test and migration authorization)
- Priority: 21
- Size: M
- Cost ceiling: one integration pass, one correction cycle
- Branch / worktree: `feat/term-report`

## Outcome

The termly campaign is integrated, verified end-to-end, and ready to ship: the single branch
migration exists, the full lifecycle works in the dev app, indexes are refreshed, and the human
smoke test is prepared and executed.

## Scope

### In scope

- Full test suite run; fix only regressions introduced by termly work (pre-existing failures listed
  in the reconciliation doc are out of scope unless the owner asks).
- **Generate the branch migration once**: `bun run db:generate` (per
  `docs/patterns/database.md`). Confirm the generated SQL matches the approved §7 shape — enum,
  table, four indexes, cascade FKs. Folding rules apply if the schema moved since.
- Migration application is **not** run here against any shared database without explicit owner
  authorization.
- Cross-feature checks:
  - monthly final-month link points to the workspace; monthly generation still defers on final
    month;
  - `getStatusBadge` covers termly statuses (already generic — verify);
  - no dead placeholder components remain (`TermlyKidReportClient` placeholder removed);
  - `metadata` exported on both termly pages;
  - env vars unchanged;
  - `bun run lint`, `bun run typecheck`, `bun run test:run`, `bun run build`.
- Verify the D7 invariant across the campaign: no code path anywhere performs sent → draft (grep
  for status writes on `termlyKidReport`; the repository refuses sent rows in SQL — re-confirm
  the TR-10F UI never calls a write on a sent report).
- Verify the TR-05A parser is the only snapshot read path (no component parses `aggregation`
  directly), and the TR-13A four-outcome mapping is the only place batch results are classified.
- Reindex: `graphify update . --force`, `codegraph index` (both snapshot indexes).
- Prepare and document the human smoke test (below) and record the result.
- Update `temp/working-memory.md` (status, deferred items, next action).

### Explicitly out of scope

- New features or fixes to unrelated areas.
- Applying the migration to shared/preview/production (owner action).
- Prompt tuning.

## Human smoke test (G8 — mandatory)

Preconditions: dev app running, a term with at least two enrolled children with daily reports,
one child with sparse data.

1. **Before final month:** open a kid termly page → generation disabled with the D1 explanation;
   manual narrative save works.
2. **Final month:** generate → formatted four-section narrative; live summary shows coverage with
   numerator/denominator; tier badge correct; assisted report requires edit before review.
3. **Review and blocked send:** review → send is blocked with "term not ended"; verify the message
   distinguishes the reason.
4. **After term end:** for a manual/edited report, refresh evidence → review reset to draft,
   narrative preserved byte-for-byte, snapshot `end` = term end; for an AI unedited report,
   regenerate → review → send succeeds.
5. **Undo and terminal sent state:** with unsaved edits, Undo restores the saved content as an
   unsaved edit; after regeneration, Undo restores the previous content; save clears Undo. After
   sending, no editor/generate/review/refresh/undo controls remain and the report shows the
   terminal "tidak dapat diubah" state — there is **no undo-send** (D7).
6. **Guardian block and share:** the persisted-snapshot block matches the sent report, shows the
   as-of date, and differs from live data only with the as-of label; "Salin"/share copies the
   narrative + block + as-of date + coverage n/d + caveat, and the clipboard text matches the
   screen (all nonzero co-occurrence pairs present).
7. **Class list + batch:** open `/dashboard/report/term` → summary matches rows (Total / Laporan
   ada / Berdata tanpa laporan / Tanpa data); batch generates only candidates; re-running skips
   existing ones; a manual-tier child shows "Perlu dibuat manual" with a workspace link (not a
   failure, no retry); one simulated genuine failure is retryable.
8. **Monthly page:** final month shows a working link to the termly workspace.

## Acceptance criteria

- [ ] One migration file generated for the branch; SQL reviewed against spec §7; not applied to
      any shared database.
- [ ] `bun run lint`, `bun run typecheck`, `bun run test:run`, `bun run build` pass (or failures
      explicitly attributed to pre-existing issues and accepted).
- [ ] Both termly pages export `metadata`; no placeholder components remain.
- [ ] Reindexing completed and noted.
- [ ] Human smoke test executed and recorded (or explicitly pending with the reason).
- [ ] `temp/working-memory.md` updated.

## Required approvals and gates

| Gate                           | Required? | Owner                                        | Evidence               | Status           |
| ------------------------------ | --------- | -------------------------------------------- | ---------------------- | ---------------- |
| Intent and scope               | Yes       | Human                                        | This packet            | approved (TR-00) |
| Migration content              | Yes       | Agent verifies; Human authorizes application | Generated SQL          | pending          |
| Quality evidence               | Yes       | Agent                                        | Commands above         | pending          |
| Human acceptance (G8)          | Yes       | Human                                        | Smoke-test result      | pending          |
| Production/migration execution | Yes       | Human                                        | Explicit authorization | pending          |

## Execution plan and stop conditions

- Dependencies: all previous slices accepted.
- Stop and ask if: the generated migration differs from the approved schema; a pre-existing
  failure blocks the build and its fix is out of scope; the smoke test reveals a contract
  violation (do not patch product behavior silently).

## Completion

- Status:
- Delivery evidence:
- Human verification handoff: the smoke-test checklist with results.
- Working-memory update: campaign status → shipped/pending-smoke.
- Next action: PR via the project ship flow (`/ship-it` per user preference), then merge and
  cleanup.
