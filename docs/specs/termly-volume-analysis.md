# TR-01 — Termly observation-volume analysis (read-only)

Status: **owner approved 2026-11-20 — `MIN_PRESENT_OBSERVATIONS = 10`, provisional**.
Applied in TR-08; `src/features/report/kid/termly/constants.ts` was not changed here.
Produced 2026-11-20 on branch `feat/term-report`.
Revisit trigger: re-evaluate after Batch II 2026 completes (term end 2026-12-31) in
January 2027, against a complete-term distribution.
Source task packet: [`docs/engineering/tasks/TR-01-observation-volume.md`](../engineering/tasks/TR-01-observation-volume.md).
Contract: [`docs/specs/009-termly-report-v1.md`](009-termly-report-v1.md) §3, §10.

This document measures **recorded** volume in the development database. It does not
claim to measure a real school term: no term in the database has a complete,
consistently recorded observation history (see §5).

## 1. Measurement target

- Database reached through `.env.local` (`DIRECT_DATABASE_URL`), measured read-only on
  2026-11-20; `today` = `2026-11-20` (Asia/Jakarta), computed by
  `(now() at time zone 'Asia/Jakarta')::date`.
- Target-identification evidence: `.env.local` is the project's development configuration —
  `NEXT_PUBLIC_APP_URL`/`BETTER_AUTH_URL` are `http://localhost:3000`, `DEV_AUTH_BYPASS=1`
  and `NEXT_PUBLIC_DEMO_MODE=1` (the env template marks both "never in production"), and
  `db:push`/`db:migrate` run against it. The database also contains `termly_kid_report`,
  which exists only via `db:push` and is absent from the migration chain (production's
  schema source of truth; TR-14 generates the migration). Data scale is demo-scale
  (3 users, 1 demo; 5 kids; 2 class sessions).
- Residual uncertainty: the Vercel production environment could not be inspected (CLI
  unauthenticated). If the owner's production Neon endpoint is this same database, this
  measurement reflects production data — but it is read-only, the data is demo-scale, and
  no writes of any kind occurred. See §9.
- No inserts, updates, deletes, migrations, `db:push`, or source changes. Every statement
  executed was a `SELECT`. No credentials are reproduced here.

### Identity of the measured dataset

| Item                | Value                                                                                                                         |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Live terms          | 3 — Batch I 2026 (2026-07-01 → 2026-09-30), Batch II 2026 (2026-10-01 → 2026-12-31), Batch III 2027 (2027-01-01 → 2027-04-02) |
| Live enrollments    | 9 (Batch I: 4 rows — 3 `enrolled`, 1 `waiting`; Batch II: 5 `enrolled`)                                                       |
| Live kids           | 5                                                                                                                             |
| Live class sessions | 2 (all enrollments are in **Sesi Pagi**)                                                                                      |
| Live DCRs           | 16; dates span 2026-09-25 → 2026-11-12                                                                                        |
| Live observations   | 55                                                                                                                            |
| Soft-deleted rows   | 0 in every table involved                                                                                                     |

## 2. Method (exact window and query)

Window follows spec §2.1 exactly:

```
start = term.start_date
end   = min(term.end_date, today)      // today = 2026-11-20, Asia/Jakarta
```

Terms where `today < start` (Batch III) aggregate to zeros and are excluded from the
distribution (recorded, not silently dropped).

This is the same metric `aggregateTermlyReport` computes from
`getDcrsWithObservationsByKidAndMonth`: the kid's live-enrollment class session, live
DCRs in the window, the kid's own live observations.

```sql
with today as (select (now() at time zone 'Asia/Jakarta')::date::text as d),
kids as (select id, row_number() over (order by id) as rn from kid where deleted_at is null),
base as (
  select kk.rn as kid_label, t.name as term,
         t.start_date, t.end_date,
         least(t.end_date, (select d from today)) as win_end,
         e.class_session_id, e.kid_id
  from kid_enrollment e
  join term t on t.id = e.term_id and t.deleted_at is null
  join kids kk on kk.id = e.kid_id
  where e.deleted_at is null
)
select 'K-'||lpad(b.kid_label::text,2,'0') as kid, b.term, b.start_date, b.end_date, b.win_end,
  (select count(*) from daily_class_report d
    where d.class_session_id = b.class_session_id and d.deleted_at is null
      and d.date between b.start_date and b.win_end) as dcr_days,
  (select count(*) from daily_class_report d
    join dcr_observation o
      on o.daily_class_report_id = d.id and o.deleted_at is null and o.kid_id = b.kid_id
    where d.class_session_id = b.class_session_id and d.deleted_at is null
      and d.date between b.start_date and b.win_end) as obs_days,
  (select count(*) from daily_class_report d
    join dcr_observation o
      on o.daily_class_report_id = d.id and o.deleted_at is null and o.kid_id = b.kid_id
    where d.class_session_id = b.class_session_id and d.deleted_at is null
      and o.attendance = 'present'
      and d.date between b.start_date and b.win_end) as present_days
from base b
order by b.start_date, b.kid_label;
```

Column meanings (spec §2.2–2.3): `dcr_days` = recorded class-report days in the term
window (opportunity days, shared per class); `obs_days` = days the kid has an
observation row; `present_days` = days the kid's attendance is `present`
(`dcr_observation` is unique per `(dcr, kid)`, so rows = days).

Anonymization: kid labels are `K-01`…`K-05`, derived from
`row_number() over (order by kid.id)`. They are stable only while the kid set is
unchanged. No names, nicknames, or notes are included anywhere in this document.

## 3. Per-kid-term rows (measured 2026-11-20)

| Kid  | Term          | Window                  | DCR opportunity days | Kid observation days | Present days | Capture % | Present / obs days |
| ---- | ------------- | ----------------------- | -------------------: | -------------------: | -----------: | --------: | -----------------: |
| K-02 | Batch I 2026  | 2026-07-01 → 2026-09-30 |                    4 |                    3 |            2 |        75 |                67% |
| K-03 | Batch I 2026  | 2026-07-01 → 2026-09-30 |                    4 |                    3 |            2 |        75 |                67% |
| K-04 | Batch I 2026  | 2026-07-01 → 2026-09-30 |                    4 |                    3 |            1 |        75 |                33% |
| K-05 | Batch I 2026  | 2026-07-01 → 2026-09-30 |                    4 |                    4 |            4 |       100 |               100% |
| K-01 | Batch II 2026 | 2026-10-01 → 2026-11-20 |                   11 |                    8 |            7 |        73 |                88% |
| K-02 | Batch II 2026 | 2026-10-01 → 2026-11-20 |                   11 |                    8 |            8 |        73 |               100% |
| K-03 | Batch II 2026 | 2026-10-01 → 2026-11-20 |                   11 |                    8 |            7 |        73 |                88% |
| K-04 | Batch II 2026 | 2026-10-01 → 2026-11-20 |                   11 |                    9 |            6 |        82 |                67% |
| K-05 | Batch II 2026 | 2026-10-01 → 2026-11-20 |                   11 |                    9 |            9 |        82 |               100% |

(9 kid-terms; K-01 has no Batch I enrollment; Batch III has no eligible kid-terms.)

## 4. Distribution statistics

Percentiles are nearest-rank (`ceil(p/100 × n)` over ascending values), matching the
2026-11-18 measurement's convention.

### All 9 kid-terms

| Metric                          |               min | median | p75 | p90 | max |                        mean |
| ------------------------------- | ----------------: | -----: | --: | --: | --: | --------------------------: |
| Present days                    |                 1 |      6 |   7 |   9 |   9 |                         5.1 |
| Observation days                |                 3 |      8 |   8 |   9 |   9 |                           — |
| DCR opportunity days (per term) |                 — |      — |   — |   — |   — | 4 (Batch I) / 11 (Batch II) |
| Total recorded opportunity days | 71 (= 4×4 + 11×5) |        |     |     |     |                             |

Sorted present-day volumes: `1, 2, 2, 4, 6, 7, 7, 8, 9`.

### Per-term breakdown

| Term          | Kid-terms | Present days min / median / p75 / p90 / max | Observation days min / median / p75 / p90 / max | Capture % (per kid-term) |
| ------------- | --------: | ------------------------------------------- | ----------------------------------------------- | ------------------------ |
| Batch I 2026  |         4 | 1 / 2 / 2 / 4 / 4                           | 3 / 3 / 3 / 4 / 4                               | 75, 75, 75, 100          |
| Batch II 2026 |         5 | 6 / 7 / 8 / 9 / 9                           | 8 / 8 / 9 / 9 / 9                               | 73, 73, 73, 82, 82       |

The whole measurable distribution sits between 1 and 9 present days. **No kid-term
anywhere in the database reaches 10 present days.**

## 5. Data completeness — what is genuinely informative

- **Batch I (ended): artifact, not a term's rhythm.** The 92-day term has 4 recorded DCR
  days total, all in its final 6 calendar days (2026-09-25, 09-28, 09-29, 09-30) — 4.3% of
  the term. It is a backfill of the term's tail. Its low volumes say nothing about how
  sparsely those children were present during July–September.
- **Batch II (in progress): sparse and currently stalled.** 51 of 92 calendar days
  elapsed on the measurement date; 11 recorded DCR days (2026-10-05 → 2026-11-12) =
  21.6% of elapsed days (≈1.5 recorded class days per week). No report has been
  recorded for the 8 days since 2026-11-12. Its volumes are a **lower bound** on what
  the term will contain if recording resumes.
- **Batch III (not started):** starts 2027-01-01. Zero rows. Not informative.
- **Neither term has been recorded start-to-finish.** Any threshold reasoning below is
  therefore anchored on (a) recorded-data facts, (b) the demonstrated failure mode, and
  (c) term-length arithmetic — never on a claim that a complete term was measured.

Sanity bound, not a forecast: at the observed ~1.5 recorded days/week, a fully recorded
13-week term yields roughly 19 opportunity days; at the observed kid present-rates
(67–100% of observation days), that is roughly 13–19 present days. A floor of 10 is
satisfiable at that rhythm, but with a small margin — recording fewer than ~1.5 days/week
would push an otherwise normally attended child toward the manual tier.

## 6. Manual reproduction (sample calculations)

Reproduced directly from `dcr_observation` joined to its DCR (read-only):

**K-04, Batch II** — observation rows (date, attendance):

```
2026-10-05 present   2026-10-09 present   2026-10-13 present
2026-10-06 sick      2026-10-12 present   2026-10-14 present
2026-10-08 absent    2026-10-20 excused    2026-11-12 present
```

- Observation days = 9. Present days = 6 (10-05, 10-09, 10-12, 10-13, 10-14, 11-12).
- Non-present = 3 (sick 10-06, absent 10-08, excused 10-20).
- Opportunity days for Sesi Pagi in 2026-10-01 → 2026-11-20 = 11
  (10-05, 10-06, 10-08, 10-09, 10-12, 10-13, 10-14, 10-15, 10-16, 10-20, 11-12).
- Capture = round(9 / 11 × 100) = **82%**; present / obs = 6/9 = 67%. Matches the table.

**K-05, Batch II** — 9 observation rows, all `present`, dates 10-05 through 10-20 (nine
distinct days); capture = round(9 / 11 × 100) = **82%**; present days = **9**. Matches.

Opportunity-day cross-check: 16 live DCRs exist; one (2026-10-20, **Sesi Sore**) belongs
to the session with no enrollments and is excluded by the class-session scope; one
(2026-10-16) is a DCR with zero observations. 16 − 1 = 15; Batch I window holds 4,
Batch II window holds 11 → 15. Consistent.

## 7. What the volume gate protects (demonstrated)

With `MIN_PRESENT_OBSERVATIONS = null`, eligibility is percentage-only. Batch I
K-02 and K-03 have capture 75% (3 recorded days of 4) and **2 present days** → tier
`full`, i.e. AI generation enabled on two days of evidence for a 92-day term. That is
the concrete artifact the absolute floor exists to close (spec §3).

Applying a floor of **10** to the measured data: all 9 kid-terms classify `manual`.
Batch II kids sit 1–4 present days short of the floor while their term is still open
until 2026-12-31. Applying a floor of **6** would admit all five Batch II kid-terms now
and still exclude the Batch I artifacts (max 4 present days).

## 8. Recommendation and owner decision

**Owner decision (2026-11-20): approved `MIN_PRESENT_OBSERVATIONS = 10`** for Termly
Report V1, applied in TR-08. The owner's framing is binding on its interpretation:
**10 is a provisional operational minimum — not a statistically calibrated threshold
and not proof of full-term evidence completeness.** The data below cannot support a
calibrated threshold (no complete term exists, §5); 10 is the value that closes the
demonstrated false positive while remaining reachable at the observed recording rhythm.

**Revisit trigger: re-evaluate in January 2027**, after Batch II 2026 completes
(term end 2026-12-31), using a complete-term distribution. Until that review, 10 stands.

**Recommended value (approved): `MIN_PRESENT_OBSERVATIONS = 10`** (applied in TR-08,
never here).

Rationale:

1. It closes the demonstrated false positive: a 4-day backfilled tail cannot reach 10
   present days, so 2-days-of-evidence `full` reports become impossible.
2. It sits above the largest observed volume (9) — no partially recorded term is
   classified as evidence-complete.
3. It is ~1/6 of a ~60-school-day term: a floor, not a target. Below it, a term-long
   narrative would rest on under two weeks of observed days; the spec already requires
   the AI to say when evidence is thin rather than fill (§1, §2.6).
4. It is satisfiable by a normally recorded term (sanity bound ≈13–19 present days) and
   by the current term once recording resumes: current Batch II kids are 1–4 present days
   short, and opportunity days are shared per class.
5. It matches the 2026-11-18 provisional value; this re-measurement reproduced that
   dataset exactly (same 1/6/7/9/9 present-day distribution, same 4/11 opportunity days,
   same 71 total), so the reasoning is unchanged — now with the reproduction evidence
   recorded in this document.

Consequence the owner accepted: **with today's data, every kid-term classifies
`manual`** (no AI generation) until present days reach 10 — for Batch II, expected once
the teacher resumes recording a few more class days this term. Manual narrative
authoring is unaffected.

**Owner question (asked, answered 2026-11-20):**

> Approve `MIN_PRESENT_OBSERVATIONS = 10` for the termly report volume gate (applied in
> TR-08), or keep it `null` until Batch II 2026 completes and is re-measured in January
> 2027?

**Answer: approved `10`**, on the condition that it is treated as a provisional
operational minimum rather than a calibrated threshold, with the January 2027 revisit
above. The alternative (keep `null`, accepting the demonstrated 2-present-day `full`
tier on backfilled terms) was declined.

## 9. Caveats and limitations

- **No complete term exists.** All volumes are recorded-data lower bounds; Batch I is a
  4-day backfill of a finished term, Batch II is mid-term with recording stalled since
  2026-11-12.
- **Environment identity residual risk** (§1): production env not inspectable; the
  reachable database is the project's `db:push`/dev target. If it is also the production
  endpoint, this is demo-scale production data, read-only accessed, no writes.
- **Enrollment status is not filtered** by the termly membership check
  (`hasKidEnrollment` filters only `deletedAt`), so the one `waiting` Batch I enrollment
  is measured — and would be reportable by TR-08. Not changed here; noted for TR-08.
- **Empty DCR (2026-10-16)** counts as an opportunity day and lowers every kid's
  capture. Correct under the spec's "recorded opportunity" definition, but it is a
  recording gap, not a child absence.
- Two DCRs exist for 2026-10-20 (Sesi Pagi and Sesi Sore); only Sesi Pagi is in scope.
- Kid labels are analysis-local (`order by kid.id`), not stable identifiers.
- No names, notes, or other personal data appear in this document.

## 10. Verification evidence

- Window and table existence verified: `to_regclass` for `term`, `kid_enrollment`,
  `daily_class_report`, `dcr_observation`, `termly_kid_report`; live/deleted row counts
  per table (all soft-deleted = 0).
- Term list with dates and today's date (Asia/Jakarta) verified directly.
- Per-class DCR span verified: Batch I = 4 DCR days in-window (09-25 → 09-30), Batch II =
  11 (10-05 → 11-12); 16 live DCRs total, one out-of-scope Sesi Sore.
- Per-kid-term query in §2 executed once; results in §3.
- Manual reproduction of two kid-terms (§6), including date-level attendance rows.
- Cross-check against the 2026-11-18 measurement (spec §10): identical present-day
  distribution (`1,2,2,4,6,7,7,8,9`), identical opportunity days (4 and 11), identical
  total (71); no new DCR rows exist after 2026-11-12.
- One `SELECT`-only connection to the database through `.env.local`; no DDL, DML, or
  migration command was run. No measurement script file was created (queries ran
  inline), so there is nothing to delete.
