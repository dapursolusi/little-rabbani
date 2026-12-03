# Project Working Memory

Last updated: 2026-12-03 (TR-14 shipped to main via PR #103)

## 1. Project Status

### LMS

#### 1. Kid

- **MVP:** CRUD page implemented.
- **Built:** List (search/limit/count), create (new guardian OR existing guardian), edit (dual guardian modes), hard delete, guardian search, table + row actions.
- **Deferred:** Kid media management, detail page, bulk ops, soft delete (schema has `deletedAt` but `remove()` is hard delete), restore, activeStatus filter on list.
- **Won't Have:** Kid portal.

#### 2. Guardian

- **MVP:** No standalone module — lives inside `kid` (1 guardian : N kids via FK, ADR-0002).
- **Built:** `resolveGuardian` upsert in tx, phone/email collision checks (live-only partial unique indexes), search by name/phone, shown in kid list + `GuardianPicker`.
- **Deferred:** Guardian portal, standalone guardian pages (list/create/edit/delete), multi-guardian per kid.
- **Won't Have:** Guardian media management.

#### 3. Daily Class Report

- **MVP:** Implemented (largest vertical: 23 files, ~2650 LOC).
- **Built:** 4-layer vertical; per-kid observations (attendance/mood/appetite/notes); template narrative with `{{placeholder}}`/`{{#if}}` rendering; `draft/edited/sent` status; 7-day edit lock (`EDIT_WINDOW_DAYS`); send + copy-to-clipboard; history calendar.
- **Deferred:** Dedicated `/dashboard/report/daily` route (nav link 404s), backfill/edit past-day UI, `draft` status persistence (currently client overlay only).
- **Won't Have:** [Explicit exclusions]

#### 4. Monthly Report

- **MVP:** Shipped to `main` (PR #102, squash `7b22295`).
- **Built:** Generation (single + batch), editor, preview, save/review/send/undo lifecycle, regeneration guards, class overview, kid page single-read, enrollment-aware month picker, kid client split into `client.tsx` / `report-panel.tsx` / `narrative-preview.tsx`. 15 test files — best-covered area in repo.
- **Deferred:** Human smoke test (generate → edit → undo → review → send) still pending — "undo"
  restores unsaved editor content; it does not undo a sent report. Persistence edge cases, rate
  limiting (see NEXT).
- **Won't Have:** [Explicit exclusions]

#### 5. Termly Report

- **MVP:** Shipped to `main` (PR #103, squash `9116b0c`, 2026-12-03). Contract: `docs/specs/009-termly-report-v1.md`; campaign planned 2026-11-20 (TR-00) and corrected (TR-00A); migration `drizzle/0011_known_blade.sql` generated once at PR time per `docs/patterns/database.md` — **not yet applied to any environment** (dev DB was synced via `db:push` in Chunk B); apply via `bun run db:migrate` before deploying.
- **Built:** `/dashboard/report/term` page resolves term + class scope via `resolveReportPageContext` (shared with the monthly page); `TermAndClassSessionSelector`; `SelectTermMessage` empty state. `ClassSessionSelector` defaults to `all`.
  - Chunk B: `termly_report_status` enum + `termly_kid_report` table with `aggregation jsonb NOT NULL` and the 4 spec indexes (schema in `src/db/schema/report.ts`; **synced via `db:push`, no migration file — per `docs/patterns/database.md`, `db:generate` runs once at PR time**); `termly/constants.ts`, `termly/types.ts` (`TermlyReportEvidence`, `TermlyReportSnapshot`, tier/co-occurrence/patterns/runs), pure `termly/aggregation.ts` (`termWindow`, `eligibilityTier`, `aggregateTermlyReport`, `buildTermlyReportSnapshot`), `termly/repositories.ts` (find, insert-if-missing revive-only, upsert-that-refuses-sent, narrative-only update), 38 unit tests + `tests/helpers/termly-report-store.ts`.
  - TR-00 reconciliation (2026-11-20): TR-02/03/05 **accepted** (schema, aggregation engine, repositories); TR-06 merged into TR-08; the current campaign is **21 slices**, all with packets. Actual status: the data layer, AI layer and TR-07–TR-10C are implemented; the remaining UI slices are `packet_ready`. Campaign plan: `docs/engineering/SEQUENTIAL_BACKLOG.md`; report: `docs/engineering/TR-00-reconciliation.md`.
  - TR-00A corrections (2026-11-20, docs only): TR-05A added (shared snapshot parser); TR-10 split into TR-10A–TR-10F; TR-12A/B truthful metrics (no projected eligibility, bulk reads only); TR-13A/B four batch outcomes (+`'insufficient'` ActionError literal, approved); TR-11B now includes guardian clipboard share; TR-09D `isEdited` = teacher-authored OR teacher-edited. **No undo-send exists** in the monthly reference (its "undo" is a single-level editor restore) — none added; sent stays terminal. Also: monthly has no copy/share; the established share is the daily report's clipboard copy.
- **Contract decided (rev. 2):** 4 top-level narrative sections (school/home recommendations are subsections); guardian-facing deterministic quantitative block rendered from snapshot, separate from AI text; deterministic mood×appetite co-occurrence counts (no inference); **observation capture coverage** (kid observation days / recorded DCR days — not term coverage); eligibility = percentage gate (75/50) **and** absolute present-day floor; `aggregation jsonb` snapshot persisted at generation and replaced on regeneration; generation allowed during final month, sending blocked until term ends.
- **Rev. 3 decisions (2026-11-20):** D1 generation opens the month containing `term.endDate` (not term start); D2 send requires `period.end === term.endDate` (full-term snapshot); D3 snapshot replacement invalidates review, evidence refresh preserves narrative; D4 review tier read from persisted snapshot. **Rev. 4 (TR-00A):** D5 manual save from term start approved; D6 all nonzero co-occurrence pairs approved; D7 no undo-send (sent terminal); D8 shared runtime snapshot parser (TR-05A); D9 four batch outcomes; D10 guardian clipboard share output. Spec appendix has the full text.
- **Open decisions:** none (G3 approved 2026-11-20). `MIN_PRESENT_OBSERVATIONS = 10` is **applied** (TR-08, 2026-11-23) as a provisional operational minimum — not statistically calibrated, not proof of full-term evidence completeness. **Scheduled revisit: January 2027**, after Batch II 2026 completes, against a complete-term distribution (`docs/specs/termly-volume-analysis.md` §8). A1/A2 are closed (D5/D6).
- **Done, not planned:** the campaign is **fully implemented and shipped** as of TR-14 + PR #103 (all 21 slices). Remaining follow-ups: none blocking — `MIN_PRESENT_OBSERVATIONS` recalibration Jan 2027; dev DB smoke data cleanup (`temp/smoke-termly.ts cleanup`). Campaign plan: `docs/engineering/SEQUENTIAL_BACKLOG.md` (packets in `docs/engineering/tasks/`). **TR-01 accepted 2026-11-20** (owner approved the floor): dev DB measured read-only — 9 kid-terms, present days `1,2,2,4,6,7,7,8,9` (min/median/p75/p90/max = 1/6/7/9/9), opportunity days 4 (Batch I, a 4-day tail backfill) and 11 (Batch II, mid-term); approved `MIN_PRESENT_OBSERVATIONS = 10` (provisional; revisit Jan 2027); analysis in `docs/specs/termly-volume-analysis.md`. Note for TR-08: `hasKidEnrollment` does not filter enrollment status, so a `waiting` enrollment (1 exists in Batch I) would be reportable. **TR-04 accepted (G3 2026-11-20, owner Sena):** UX artifact `docs/specs/termly-report-ux.md` delivered — kid workspace (A1–A18 states, desktop+mobile), guardian block/share copy (clipboard+toast, D10), class overview + four batch outcomes (D9). §7 records R-1…R-7 for owner ratification: R-1 send-reason precedence follows TR-09C server order (TR-10D's list was out of order); R-2 single D1 copy "Laporan AI dapat dibuat mulai {date}"; R-3 no tier on the class list (TR-12A truthful metrics); R-4 refresh shown only when `snapshotComplete === false`; R-5 run dates as prose for guardians; R-6 review/send hidden (not disabled) without a report; R-7 live tier badge vs persisted review gate. No backend contract change. All UI slices unblocked and landed. The AI layer (prompt/output schema/format, `generateReportModel` move to `report/ai/model.ts`) is **implemented (TR-07)**; lifecycle services/actions, editor, pages, list and batch generation are implemented in their packets. Migration generation was TR-14.
- **Won't Have:** Developmental assessment (DTO leaves an optional extension seam only), co-occurrence/correlation statistics.

#### 6. Term

- **Built:** CRUD, overlap check, auto-create current term + chained next term (no gaps), `OngoingTermProvider`/`TermSelector`, 20 tests.
- **Deferred:** School-year/sequence columns (name parsed at create time only).
- **Won't Have:** [Explicit exclusions]

#### 7. Class Session

- **Built:** CRUD, overlap validation, last-session-delete guard, owner gating.
- **Deferred:** Tests (zero), teacher assignment.
- **Won't Have:** [Explicit exclusions]

#### 8. Teacher

- **MVP:** Role only — `roleEnum` owner|teacher + proxy route gate + dev preview bypass.
- **Built:** Role enum, proxy read-gate, demo session.
- **Deferred:** Teacher module, teacher routes, class-assignment model (no user↔classSession FK), teacher-scoped data filtering, `TeacherTabs` (zero call sites, links to nonexistent routes).
- **Won't Have:** [Explicit exclusions]

### Cross-cutting gaps (audited 2026-11-10)

- **5 dead nav links** (all 404, verified): `/dashboard/activity`, `/dashboard/curriculum`, `/dashboard/calendar`, `/dashboard/report/daily`, `/dashboard/report/quarterly`.
- **Dashboard page is a stub** (`<div>Dashboard</div>`); 5 pages missing `metadata` (dashboard, term, daily, class-session, registration).
- **Auth gating in 4 places, no single policy:** proxy route gate (`src/proxy.ts:81`), `requireOwner` inside services, action-level inline (`report/kid/actions.ts:34`), page-level inline (settings pages).
- **Duplicate confirmation components:** `src/components/confirmation-dialog.tsx` (new, kid client only) vs `src/components/sections/confirm-dialog.tsx:25` (older, month client).
- **Test coverage uneven:** 46 unit/integration files; full suite green (477/477 as of TR-09D). Zero tests for class-session, kid-enrollment services, theme; 1 e2e spec (placeholder homepage).
- **`console.error` in server services** violating logger rule: kid ×4, kid-enrollment ×3, term, class-session.
- **`src/lib/action/` is singular** — AGENTS.md documents `src/lib/actions/`.
- **`[id]` route params are not UUID-validated** on any dynamic route; a non-uuid reaches Postgres and 500s on the uuid compare.

---

## 2. Current Priorities

### NOW — Termly report

**Why are we doing this?**

Monthly reports are live. Termly report is scaffolded (route + shared page context); the actual list, generation and editor are next.

**Next action:** none for termly — campaign shipped. PR #103 squash-merged to `main` on 2026-12-03 as `9116b0c`; branch `feat/term-report` deleted locally and remotely; all CI checks green (quality-gate, quality-tools, e2e, CodeQL, Vercel). Dev DB still holds the 4 TR-14 smoke kids + 4 termly reports — run `bun --env-file=.env.local temp/smoke-termly.ts cleanup` to remove them. `temp/smoke-termly.ts` is untracked and was deliberately not shipped. Termly campaign is complete and human-accepted (G8 passed 2026-12-03).
**TR-14 human smoke test passed 2026-12-03 (commit `3cfde78`):** all 8 packet steps confirmed by the owner against 4 seeded Sesi Sore smoke kids (full/assisted/manual/no-data tiers, 18 in-term DCR days): D1 pre-window block, AI generation, assisted edit-before-review gate, blocked send before term end, post-term evidence refresh (narrative preserved, review reset), successful send after term end, terminal sent state, guardian block + share, and the batch four outcomes. Term date temporarily shifted (2027-03-31 → 2026-12-31 → 2026-12-02 → restored). One product gap found and fixed during smoke: the monthly overview's final-month notice had no link — now links to `/dashboard/report/term` carrying term + class session (commit `3148dc2`; month client tests updated, full suite 639/639, lint clean). Dev DB currently still holds the 4 smoke kids + 4 termly reports; `temp/smoke-termly.ts cleanup` removes them.
**TR-14 integration complete 2026-12-02 (agent-side; human smoke pending):** branch migration generated once — `drizzle/0011_known_blade.sql` (+ snapshot + journal entry); SQL reviewed against spec §7: enum `termly_report_status`, `termly_kid_report` 13 columns incl. `aggregation jsonb NOT NULL`, 3 FKs (kid/term cascade, sent_by set-null), 4 indexes incl. unique `kid_id,term_id`. **Not applied to any database** (dev DB was synced via `db:push` in Chunk B). Full gate green: typecheck 0, lint 0 errors (426 pre-existing warnings), test 639/639, build OK. Cross-feature checks: monthly final-month CTA links to termly workspace and monthly generation still defers on the final month; `getStatusBadge` generic; `metadata` on both termly pages; env unchanged since main; no placeholder terminology remains. Invariants: the only direct `termlyKidReport` table writes are in `termly/repositories.ts` (SQL refuses sent rows via `ne(reportStatus, 'sent')` + `expectedStatus` CAS; all lifecycle services route through them); `parseTermlyReportSnapshot` is used only by services/overview (components receive parsed snapshots or live aggregation from the loader); the four batch outcomes are classified in `generateTermlyReportForBatch` and mapped only in `report/term/components/client.tsx`. Reindexed: `graphify update . --force` (3848 nodes), `codegraph index` (5384 nodes).
**TR-13B batch UI complete 2026-12-02 (commit `3a49673`):** the term class list gained the batch generation card below the tiles — button only when `generationWindowOpen` and candidates exist (`!reportStatus && hasEvidence && not produced this run`; no eligibility promise), muted skipped/manual line, confirmation naming count + scope-change consequence. Sequential runner maps the four outcomes: `success` → Dibuat; `conflict` → Dilewati ("Laporan sudah ada."); `insufficient` → **Perlu dibuat manual** (verbatim server message, "Tulis manual" workspace link, never failed, **no retry**); anything else/thrown → Gagal with per-child retry. Scope-keyed reset + stale-run guard on term/class change, progress "Membuat laporan {i} dari {n} · {name}", completion "Selesai: {g} dibuat · {s} dilewati · {m} perlu manual · {f} gagal." + matching toast, `router.refresh()` after every run. 13 new component tests; full suite 639/639, typecheck clean, prettier clean, eslint 0 errors (5 pre-existing-style complexity warnings, same class as monthly). Human verification (TR-14): run the batch on a seeded class — skipped existing, manual child guidance, retry of a genuinely failed child. Next action: TR-14.
**TR-13A batch service complete 2026-12-02 (commit `e651bf4`):** `generateTermlyReportIfMissing` (insert-only, same TR-08 guards, cheap skip before the provider call, `insertTermlyReportIfMissing` with narrative + snapshot, empty insert → `ReportAlreadyExistsError`) and `generateTermlyReportForBatch` action with the four-outcome mapping: existing/lost race → `error.type: 'conflict'`; `TermlyInsufficientCoverageError` / `NoDcrsError` / `TermlyGenerationNotOpenError` → `'insufficient'`; all else → `handleActionError`. `ActionError` union gained the approved additive `'insufficient'` literal (types/index.ts; no consumer changes). 13 new tests in `tests/integration/report/termly/batch-lifecycle.test.ts`; report suites 265/265, typecheck clean, eslint clean. Next action: TR-13B.
**TR-12B class list UI complete 2026-12-02 (commit `496cbce`):** `/dashboard/report/term` now exports `metadata` and renders the real list from `getTermlyReportOverview` — the four truthful tiles (Total anak / Laporan ada / Berdata tanpa laporan / Tanpa data; "siap dibuat" absent), D1 notice before the window / term-ended state after, per-child status + Diedit manual + Data ringkasan tidak valid badges, the verbatim `sendBlockedReason` (never recomputed), evidence-aware action ("Tulis manual" only for report-less evidence-less children, otherwise "Buka laporan"), and links to `/dashboard/report/kid/{kidId}/termly?termId=…`; empty state "Belum ada anak di kelas ini". Batch composition point left as a comment below the tiles for TR-13B. 11 new tests (8 component + 3 page); report suites 406/406, typecheck clean, eslint clean. Human verification (TR-14): compare tiles to rows, follow a link, check the D1/term-ended notice. Next action: TR-13B.
**TR-12A overview read model complete 2026-12-02:** `getTermlyReportOverview` (`src/features/report/term/services.ts`) — one read feeding TR-12B; bulk reads only (`findManyByTerm` + `getObservationCountsByKidSessions`, 2 aggregate SQL statements); per-child `reportStatus/isEdited/snapshotInvalid/snapshotComplete/hasEvidence/sendBlockedReason` (TR-09C guard order via the guard errors' own messages); truthful summary `totalKids/withReport/hasEvidenceWithoutReport/noEvidenceWithoutReport`; no tier/eligibility claim. 18 tests; full suite 600/600.
**TR-11B guardian block + share complete 2026-12-02:** `guardian-summary.tsx` renders
**Ringkasan Data Perkembangan** from the parsed persisted snapshot only (mint card, as-of date,
period, coverage n/d + caveat, attendance/mood/appetite/co-occurrence shares with spec denominators,
all nonzero pairs D6, runs as prose R-5, "Belum ada data." for empty groups except runs). One pure
`guardianSummarySections` feeds both the block and `buildGuardianSummaryText` (clipboard text =
narrative + sections + as-of + caveat, never recomputed); share uses `navigator.clipboard.writeText`

- sonner toasts (success/failure), disabled via `GuardianSummaryUnavailable` (A15) when the snapshot
  is invalid. Mounted in the TR-10A workspace aside; absent without a report. 11 new tests; termly
  suite 170/170, full suite 578/578, typecheck clean, prettier clean, lint 0 errors (pre-existing
  warnings only). Human verification (TR-14): compare block numbers to the live summary, confirm as-of,
  copy and read the share text.
  **TR-10F undo + sent terminal complete 2026-12-02:** `TermlyReportPanel` mirrors the monthly
  undo state machine — regenerate captures the previous editor content (incl. a typed first draft
  with no row) as `undoNarrative`; `undoRestores = isDirty ? savedNarrative : undoNarrative`;
  header Undo shows only when `!isSent` and a baseline exists; §2.6 confirmation; undo restores
  into the editor as an unsaved edit, switches to Editor, clears the baseline, toasts "Perubahan
  dibatalkan. Simpan untuk menyimpan."; a successful save clears the baseline; never a server call.
  Sent state (A10) is terminal: no editor/generate/review/send/refresh/undo, sent date + terminal
  copy. 11 new tests; termly suite 159/159, full suite 567/567, typecheck clean, prettier clean,
  lint 0 errors (pre-existing complexity warnings only). Human verification (TR-14): dirty → undo →
  save; regenerate → undo; sent report shows no actions.
  **TR-10E post-term evidence refresh UI complete 2026-12-02:** `TermlyReportPanel` gained an
  `aggregatedAt` prop (client passes the parsed snapshot's value). **Perbarui bukti** shows for any
  edited, unsent report after term end regardless of snapshot completeness (TR-04 R-4 override) —
  helper line is A17 "Perbarui bukti untuk menghitung ulang…" when incomplete and A18 "Data sudah
  mencakup seluruh periode batch · data per {date}" when complete; §2.6 confirmation; success adopts
  `draft` + the refreshed `aggregatedAt` locally (the loader can lag one render) while leaving the
  local editor text untouched (the server never writes the narrative), toasts, `router.refresh()`;
  refusals toast the server message verbatim. Unedited AI drafts with an incomplete post-term
  snapshot get the A16 regenerate banner, never the refresh button; complete snapshots show neither
  banner nor button for them (R-4/R-6 boundary: refresh is an edited-report control). Sent reports
  show nothing. Self-review caught one bug (refresh overwrote unsaved local editor text — fixed).
  Termly suite 148/148, full suite 556/556, typecheck clean, prettier clean, lint 0 errors. Human
  verification (TR-14): refresh a manual report after term end, narrative survives, review reset.
  **TR-10D review/send UI complete 2026-12-02:** `TermlyReportPanel` gained `persistedTier`,
  `snapshotFullTerm` and `termEnded` (client derives them from the loader's `parsedSnapshot` — D2/D4,
  never a live aggregation). Pure `reviewBlockedReason` (empty narrative → invalid snapshot →
  assisted+unedited, TR-09B order) and `sendBlockedReason` (term ended → not reviewed → invalid
  snapshot → not full-term → empty narrative → dirty, TR-09C order per TR-04 R-1). Review shows only
  on a saved, clean, unsent draft (A9b) and is replaced by "Laporan sudah direview." once reviewed;
  send is a right-pinned `ConfirmationDialog` with the monthly copy; each control renders only its
  first failing guard's message; send success adopts the returned narrative/status/flags (terminal
  preview never shows text typed during the in-flight send); refusal toasts the server message
  verbatim; sent hides every lifecycle control, no report hides review/send (R-6). Termly suite
  135/135, full suite 543/543, typecheck clean, lint 0 errors. Independent review: 3 findings fixed
  (empty-narrative guard, send narrative adoption, dirty masking earlier guards). Human verification
  (TR-14): review → blocked send before term end → send after term end, message distinguishes the
  blocker.
  **TR-10C AI generation UI complete 2026-12-02:** `TermlyReportPanel` gained `tier`,
  `generationOpen` and `generationOpensOn` props; one derived disabled reason in TR-08 guard order
  (D1 window **before** manual tier — a closed window reports the date, not the tier); outline
  "Buat Draft dengan AI" / "Regenerate" button with the reason line beneath; monthly-precedence
  `ConfirmationDialog` when dirty/edited/reviewed; success adopts `narrative`/`reportStatus`/
  `isEdited` + `router.refresh()`; failure toasts the server message and leaves the editor
  untouched; sent shows no control. Save and the editor are blocked while generating — the
  generation upsert has no compare-and-set, so a racing save would be silently overwritten (review
  blocker, fixed). The D1 helper moved from the client's tier line into the panel (single copy, R-2
  string) — it previously appeared even in the manual tier. No undo baseline yet (TR-10F). Termly
  suite 117/117, full suite 525/525, typecheck clean, lint 0 errors. Human verification (TR-14):
  generate in the final month, regenerate an edited report, confirm the confirmation and resulting
  draft state.
  **TR-10B narrative editor + manual save complete 2026-11-23:** `TermlyReportPanel` is now a
  client component — Editor/Pratinjau tabs over a `Textarea` (placeholder "Tulis laporan untuk
  orang tua di sini"), `isDirty = narrative !== savedNarrative`, save appears only while dirty and
  is disabled while saving or when the text is empty. `saveTermlyReportNarrative` (TR-09A) wired
  with sonner toasts + `handleActionError` messages; success adopts the returned row (`hasReport`,
  `reportStatus`, `isEdited`, `sentAt`) as the new baseline, then `router.refresh()`. A no-op save
  keeps the edited text dirty so the panel never claims a save. Sent reports render
  `NarrativePreview` only (no tabs, no save). `TermlyKidReportClient` now passes `kidId`/`termId`;
  kid prop type gained `id`. New `report-panel.test.tsx` (7 tests). Full suite 512/512, typecheck
  clean, lint 0 errors. Not done (later slices): undo (TR-10F), generation (TR-10C), review/send
  (TR-10D), refresh (TR-10E).
  **TR-10A page loader + read-only workspace complete 2026-11-23:** `getKidTermlyReportPage`
  (requested term → term containing today → latest ended/ongoing term, **never a future term by
  default**; returns `parseTermlyReportSnapshot` result plus a loader-owned `snapshotInvalid`); real
  `/dashboard/report/kid/[id]/termly` page (metadata, `maxDuration = 120`, canonicalizing redirect,
  no-enrollment `EmptyState`); `TermlyKidReportClient` (term selector over enrolled terms, live
  summary with coverage + caveat, counts, all nonzero co-occurrence pairs, runs, themes, live tier
  badge + assisted/manual explainer, D1 text, A3/A4b copy) and `TermlyReportPanel` shell (status,
  edited badge, sent date, `NarrativePreview`, snapshot-invalid state). Monthly final-month CTA now
  links here. `NarrativePreview` moved to `features/report/components/` (2 consumers). 28 new tests;
  full suite 505/505, typecheck clean, lint 0 errors. Dev walk recorded (dev-session login): final
  month Batch II (82%, Manual, D1 1 Des 2026), post-term Batch I approved copy, missing/invalid
  `termId` → 307 to resolved term. Deferred: A2 `loading.tsx` skeleton (no `loading.tsx` exists
  anywhere yet — unassigned to any packet), shared kid-header extraction from monthly (working
  code). No mutations in this slice.
  **TR-09D evidence refresh complete 2026-11-23:** `refreshTermlyReportEvidence` (post-term only;
  row exists, not sent, `isEdited === true` else `TermlyRegenerateRequiredError`; aggregates full
  term; replaces `aggregation` + `aggregatedAt`, resets to `draft`/`reviewedAt: null`; narrative
  untouched). `updateTermlyReport` gained `aggregation` in `values` (only the refresh path passes
  it); in-memory store updated. Owner-gated action. 8 lifecycle tests; termly suite 128/128 green,
  typecheck clean, lint 0 errors. Full suite 477/477 (the 4 previously red tests were branch-caused
  by the route move — stale mock export + stale `/monthly` link and redirect — and are fixed on this
  branch; they were mislabeled pre-existing). Known limitation: refresh reads DCRs through
  `getDcrsWithObservationsByKidAndMonth`, so a kid whose enrollment was removed after term end cannot
  refresh (`KidNotEnrolledError`).
  **TR-09C send complete 2026-11-23:** `markTermlyReportSent` enforces the packet guard order
  (unknown term → `ReportNotFoundError`; `today <= term.endDate` → `TermNotEndedError`; missing →
  `ReportNotFoundError`; sent → `ReportAlreadySentError`; not reviewed → `ReportNotReviewedError`;
  invalid snapshot → `TermlySnapshotInvalidError`; `period.end !== term.endDate` →
  `TermlySnapshotStaleError`; empty narrative → `ReportEmptyError`), then writes
  `sent`+`sentAt`+`sentBy`. `updateTermlyReport` gained an optional `expectedStatus`
  compare-and-set (comparison-only callers unchanged) so a concurrent narrative save that reverts
  review (D3) cannot be overtaken; a refused write re-reads and re-classifies the guard. Owner-gated
  `sendTermlyReport` action takes `sentBy` from the session id only. New `TermNotEndedError`,
  `TermlySnapshotStaleError`. 13 lifecycle tests + repo SQL test + in-memory store contract; 120
  termly tests green, typecheck/prettier clean, eslint 0 errors. Full suite 465/469 (4 pre-existing
  failures out of campaign scope). **Open copy question for TR-10D:** unknown term surfaces
  "Laporan tidak ditemukan" (shared class; packet forbids changing shared wording) — the UI should
  decide whether to special-case the batch message. **TR-09B review complete 2026-11-23** (commit `1f3e823`):
  `markTermlyReportReviewed` loads the row (missing → `ReportNotFoundError`, sent →
  `ReportAlreadySentError`), refuses an empty narrative, parses the persisted snapshot
  (`parseTermlyReportSnapshot` → `TermlySnapshotInvalidError`, no write), then gates on
  `snapshot.coverage.tier` (D4 — never a live recomputation): `assisted` + `!isEdited` →
  `TermlyReviewRequiresEditError`; `manual`/`full` allowed. Writes only
  `reportStatus: reviewed` + `reviewedAt`; a null update (concurrent send) → `ReportAlreadySentError`.
  Owner-gated `reviewTermlyReport` action with the shared `{kidId, termId}` schema. New
  `TermlyReviewRequiresEditError`; `ReportNotFoundError` internal message generalized to
  "Report not found" (it is now used by termly too; all call sites only assert `instanceof`).
  11 lifecycle tests (`tests/integration/report/termly/review-lifecycle.test.ts`, incl. the
  aggregation collaborator asserted uncalled); 106 termly tests green, typecheck clean, lint 0
  errors. Full suite 451 passed / 4 pre-existing failures (out of campaign scope). **TR-09A manual save complete 2026-11-23** (commit `f7e3f37`):
  `saveTermlyReportNarrative` service (term-start guard, sent refusal, unchanged-content no-op,
  edit invalidates review D3, first save writes a zero-safe snapshot with `isEdited: true`; skips
  §3.2 steps 3–4 but keeps live enrollment) + owner-gated action with a `min(1)` narrative schema.
  Returns `{ report, changed }` — the no-op message keys off `changed`, not the persisted
  `isEdited`. 10 lifecycle tests (`tests/integration/report/termly/manual-save-lifecycle.test.ts`);
  95 termly tests green, typecheck/prettier clean, lint 0 errors. **TR-08 generation complete 2026-11-23**:
  `MIN_PRESENT_OBSERVATIONS = 10` applied (`constants.ts`, narrowed to `number`; dead `null` branch
  removed); `generationOpensOn(term)` in `termly/aggregation.ts` (D1: later of term start and the
  first of the term-end month); `FutureTermReportError`/`TermlyGenerationNotOpenError`/
  `TermlyInsufficientCoverageError` added; `termly/services.ts` `generateTermlyReport` (guard order
  §3.2 + D1 after term-start, sent checked before the provider call, tier from this call's
  aggregation, evidence + snapshot share one `aggregatedAt`, upsert writes both, empty upsert →
  concurrent send); `termly/actions.ts` owner-gated `generateTermlyReport`. 85 tests green in the
  packet's set (12 new lifecycle tests); typecheck/prettier clean; lint 0 errors. **Open owner
  question carried forward:** `hasKidEnrollment` filters only `deletedAt`, so a `waiting`/`cancelled`
  enrollment is reportable — fixing it changes monthly too, so it needs an explicit decision.
  **TR-05A snapshot parser complete 2026-11-20** (commit `8c86f36`): `src/features/report/kid/termly/validation.ts`
  adds `termlyReportSnapshotSchema` (zod, mirrors `TermlyReportSnapshot` incl. `coverage.tier`,
  `coOccurrence.pairs`, `patterns` runs, `provenance`) and
  `parseTermlyReportSnapshot` — never throws, `{ ok: true; snapshot } | { ok: false }`, logs only the
  failing schema path. `TermlySnapshotInvalidError` added to `business-error.ts`. `TermlyEligibilityTier`
  moved to `termly/constants.ts` as `TERMLY_ELIGIBILITY_TIER`/`_VALUES` (re-exported by `types.ts`).
  69 tests green in `tests/unit/features/report/termly`; typecheck/lint/prettier exit 0. Consumer
  packets (TR-09B/09C/10A/11B/12A) already reference the parser; none wired yet — they own that work.
  **TR-07 AI layer complete 2026-11-20:** `generateReportModel` moved to
  `src/features/report/ai/model.ts` (monthly now imports it there); `termly/ai/{output.schema,prompt,generate}.ts`
  built (`TERMLY_PROVIDER_TIMEOUT_MS = 90_000`, `maxRetries: 1`); `formatTermlyDraft` added to
  `report/utils/format.ts` (four headings, empty-section/subsection omission, blank-bullet filtering).
  67 tests green in the packet's set; typecheck exit 0. Prompt forbids the §1 "Must avoid" items and
  returns empty values instead of dropping keys (all four schema keys required by the provider). TR-04 G3 approved 2026-11-20
  (R-1…R-7; R-4 overridden — refresh available for any unsent post-term report), so the UI slices
  are unblocked once TR-05A → TR-08 land.
  The campaign plan is 21 slices (`docs/engineering/SEQUENTIAL_BACKLOG.md`, D1–D10 deltas; TR-00A
  decomposition: TR-05A added, TR-10 split into TR-10A–TR-10F, TR-06 merged into TR-08).

1. TR-07, TR-05A, TR-08, TR-09A/B/C/D, TR-10A/B/C/D/E/F, TR-11B, TR-12A, TR-12B, TR-13A, TR-13B, TR-14 **complete and human-accepted** (G8 2026-12-03). Ready to ship.
2. Ship: PR via `/ship-it`, then merge and cleanup. Branch migration `0011_known_blade.sql` ships with the PR; the owner applies it to shared/production (agent will not). Optional dev cleanup: `bun --env-file=.env.local temp/smoke-termly.ts cleanup`.
3. Human smoke test the kid monthly report page: generate → edit → undo (restores unsaved editor
   content; it does not undo a sent report) → review → send — still pending from PR #102.
4. Scheduled (January 2027): re-evaluate `MIN_PRESENT_OBSERVATIONS` after Batch II completes.

Pre-existing test failures (the 4 stale-link/stale-mock tests at branch HEAD) are tracked under
cross-cutting gaps and are **not** part of this campaign's priorities.

### NEXT

1. `[id]` route params UUID validation (unvalidated on every `[id]` route; non-uuid 500s at Postgres).
2. Monthly report persistence edge cases / rate limiting.
3. Dead nav links — hide or build (5 entries).
4. Duplicate confirmation dialog components — unify.
5. Missing `metadata` on 5 pages; `console.error` → logger in services.

### LATER

- Other deferred LMS capabilities.
- Additional improvements not required for current MVP.

---

## 3. Active Decisions & Constraints

- Maintain existing feature folder conventions.
- Client composition root: `components/client.tsx`.
- Prefer responsibility-based extraction over line-count-based extraction.
- Every completed feature slice requires automated verification and evidence-based review. Human validation (G8) is required only where the slice has runtime/user-visible impact; backend-only slices may record human acceptance as not applicable and are exercised through a dependent UI slice or TR-14.
- Guardian lives inside `kid` vertical — no standalone guardian module (ADR-0002 identity-only kid, 1 guardian : N kids).
- Daily report editable only within 7 days (`EDIT_WINDOW_DAYS`); monthly reports immutable once sent.
- `src/features/report/` is the single report vertical; per-report-type code lives in `report/{kid/monthly,kid/termly,month,term}` and shared pieces in `report/components/` + `report/loaders/` (page context).
- `resolveReportPageContext` is the shared scope resolver for report routes: validates `classSessionId` against real sessions, redirects to the current term when `termId` is missing. Both month and term report pages use it.
- `docs/patterns/violations.md` is accurate — check it before touching term/class-session/kid services.
- Termly report decisions (2026-11-18, rev. 2 of spec): aggregate from `dcr_observation`, never from monthly narratives; "recorded opportunity days" = DCR days (no calendar table exists); own `termly_kid_report` table + `termly_report_status` enum + `aggregation jsonb` snapshot (replaced on regeneration); mood/appetite denominators exclude absent/excused/sick days (DB CHECK makes present rows always complete); co-occurrence counts allowed, inferential statistics not.
- Eligibility floor (owner, 2026-11-20): `MIN_PRESENT_OBSERVATIONS = 10` is a **provisional operational minimum** on top of the capture gates (75/50) — not a calibrated threshold and not proof of full-term evidence completeness. Applied in TR-08; revisit January 2027 against Batch II's complete-term data. Do not raise/lower it without that review or a new owner decision.
