# Termly Report — UX proposal

Status: **draft for owner review** — G3 gate for TR-10A–TR-10F, TR-11B, TR-12B, TR-13B.
Approval record: §8 (filled after owner review).
Contract sources: [`009-termly-report-v1.md`](009-termly-report-v1.md) rev. 2 + deltas D1–D10
([`SEQUENTIAL_BACKLOG.md`](../engineering/SEQUENTIAL_BACKLOG.md)); slice packets in
`docs/engineering/tasks/`. Where this proposal chooses UX detail the packets left open, the
choice is recorded in §7 for the owner to ratify.

No application code is part of this slice. The proposal reuses only existing primitives
(`Card`, `Item*`, `Badge`, `Button`, `Tabs`, `Textarea`, `Separator`, `EmptyState`,
`ConfirmationDialog`, `ConfirmDialog`, `NarrativePreview`, `getStatusBadge`) and the established
clipboard+toast share pattern. No new component system, no new delivery channel.

---

## 1. Shared foundations

### 1.1 Surfaces and navigation

| Surface              | Route                                              | Component                                     |
| -------------------- | -------------------------------------------------- | --------------------------------------------- |
| Kid termly workspace | `/dashboard/report/kid/[id]/termly?termId=…`       | `TermlyKidReportClient` + `TermlyReportPanel` |
| Class term overview  | `/dashboard/report/term?termId=…&classSessionId=…` | `TermlyReportListClient`                      |

Navigation:

- Class list row → kid workspace, carrying the current `termId`.
- Kid workspace header → class list `?termId={termId}` (no `classSessionId`; the class selector
  on the list keeps its existing all/empty scope per TR-12A).
- Kid workspace term selector lists **the kid's enrolled terms** (`getKidEnrolledTerms`), not the
  teacher's terms; changing it preserves the route and drops nothing else.

### 1.2 Terminology and labels

| Concept          | Teacher-facing label             | Notes                                                                                                                                                                               |
| ---------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Term             | **Batch**                        | Matches `TermNotEndedError` copy and existing screens                                                                                                                               |
| Report type      | **Laporan Triwulanan**           | Page title: "Laporan Triwulanan Anak"                                                                                                                                               |
| Full tier        | Badge **Data lengkap**           | AI generation available                                                                                                                                                             |
| Assisted tier    | Badge **Berbantuan**             | AI draft available, edit required before review                                                                                                                                     |
| Manual tier      | Badge **Manual**                 | AI generation disabled; teacher writes                                                                                                                                              |
| Capture coverage | **Cakupan pencatatan observasi** | Spec §2.3 name; the teacher UI may shorten to "Cakupan observasi" only where space forces it — the guardian block always uses the full label. Always numerator/denominator + caveat |
| Snapshot block   | **Ringkasan Data Perkembangan**  | Guardian-facing name, used on-screen and in copied text                                                                                                                             |
| Live block       | **Ringkasan Data Terkini**       | Teacher-facing; computed at page load                                                                                                                                               |

Copy register: Indonesian, warm, plain; never scores, percentiles, diagnoses, or certainty
language. Server-owned error messages are surfaced verbatim; this document's copy is the
client-side disabled/explanation text and must not contradict them.

### 1.3 Live vs. snapshot (spec §5)

Two visually distinct cards, never merged:

- **Ringkasan Data Terkini** (live): white card, label "Dihitung saat halaman dibuka ·
  {windowStart}–{windowEnd}", includes tier, themes and the teacher-relevant counts. This is what
  the teacher uses to judge evidence.
- **Ringkasan Data Perkembangan** (snapshot): `bg-brand-mint` tint on the card (existing token,
  `globals.css:14`), label "Data per {formatDate(aggregatedAt)}", plus the notice "Angka dari data
  yang tersimpan saat laporan dibuat." No tier, no themes, no notes, no individual observation
  dates.

The review gate reads the **persisted** tier (`parsedSnapshot.coverage.tier`, D4); the live tier
badge is labeled "Tingkat data saat ini" and is never the basis for enabling Review. When the live
badge and the persisted gate disagree, the review explanation follows the persisted value and the
as-of label explains why.

### 1.4 Responsive rules

- Workspace: two columns at `lg` (content left, summaries right, sticky); one column below `lg`
  with order: header → report panel → live summary → guardian block.
- Class overview: summary tiles 4-across at `lg`, 2×2 below; child rows stack name/badges above
  actions on mobile; selectors full-width.
- All action rows wrap; no horizontal scrolling at 360px.

---

## 2. Surface A — Kid termly report workspace

### 2.1 Desktop layout

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ ← Kembali ke daftar laporan              Aisyah (Aya)        [Batch I 2026 ▾] │
└──────────────────────────────────────────────────────────────────────────────┘

┌─ Laporan Triwulanan · Batch I 2026 ────────────────────┐ ┌─ Ringkasan Data Terkini ─────────┐
│ [Draft] [Diedit manual]                                │ │ [Data lengkap]                    │
│                                                        │ │ Dihitung saat halaman dibuka      │
│ [Editor] [Pratinjau]                            [Undo] │ │ 1 Jul – 20 Des 2026               │
│ ┌────────────────────────────────────────────────────┐ │ │ Cakupan observasi  42/48 (88%)    │
│ │ Narasi laporan …                                   │ │ │ Kehadiran  Hadir 38 · Izin 2 …    │
│ │                                                    │ │ │ Perasaan   Senang 20 · Sedih 4 …  │
│ │                                                    │ │ │ Nafsu makan Banyak 18 · Cukup 12  │
│ │                                                    │ │ │ Kombinasi  Senang+Banyak 12 …     │
│ │                                                    │ │ │ Rentetan   senang 4 hari …        │
│ └────────────────────────────────────────────────────┘ │ │ Tema       Kegiatan Alam …        │
│ Simpan perubahan terlebih dahulu untuk menandai …      │ └───────────────────────────────────┘
│ [Simpan] [Tandai Direview]             [Kirim Laporan] │ ┌─ Ringkasan Data Perkembangan ─────┐
│ [Buat Draft dengan AI]                                 │ │ untuk orang tua · Data per 18 Des │
│                                                        │ │ Kehadiran …                       │
│                                                        │ │ Perasaan …                        │
│                                                        │ │ Nafsu makan …                     │
│                                                        │ │ Kombinasi …                       │
│                                                        │ │ Cakupan observasi 42/48 (88%)     │
│                                                        │ │ [Salin untuk Orang Tua]           │
│                                                        │ └───────────────────────────────────┘
└────────────────────────────────────────────────────────┘
```

The report card is the primary focus; the right column is read-only context plus the share
action. The guardian block is never inside the editor card — the teacher must see which numbers
are persisted and which are current.

### 2.2 Mobile layout (< lg)

```text
← Kembali                     [Batch I 2026 ▾]
Aisyah (Aya)

┌ Laporan Triwulanan ──────────────────────────┐
│ [Draft] [Diedit manual]                      │
│ [Editor] [Pratinjau]                   [Undo] │
│ ┌───────────────────────────────────────────┐ │
│ │ Narasi laporan …                          │ │
│ └───────────────────────────────────────────┘ │
│ Simpan perubahan terlebih dahulu …            │
│ [ Simpan ]                                    │
│ [ Tandai Direview ]                           │
│ [ Kirim Laporan ]                             │
│ [ Buat Draft dengan AI ]                      │
└───────────────────────────────────────────────┘
┌ Ringkasan Data Terkini ───────────────────────┐
│ Dihitung saat halaman dibuka …                │
└───────────────────────────────────────────────┘
┌ Ringkasan Data Perkembangan ──────────────────┐
│ Data per 18 Des 2026                          │
│ …                                             │
│ [ Salin untuk Orang Tua ]                     │
└───────────────────────────────────────────────┘
```

Actions are full-width and ordered: save (when dirty) → review → send in the primary group;
generation sits below that group because it replaces the draft (destructive). Send is the last
lifecycle step, not the last button.

### 2.3 Report card blocks

1. **Header row** — `getStatusBadge(reportStatus)`, `Diedit manual` badge when `isEdited` and not
   sent, sent date when sent ("Dikirim 12 Desember 2026"), then the action cluster.
2. **Tabs** — `Editor` / `Pratinjau` (`NarrativePreview`). Sent: the Editor tab is absent and the
   card is forced to Pratinjau.
3. **Editor** — `Textarea`, placeholder "Tulis laporan untuk orang tua di sini". Save appears only
   while dirty; disabled while saving or when the text is empty.
4. **Dirty note** — "Simpan perubahan terlebih dahulu untuk menandai laporan direview atau
   mengirimnya." (monthly copy). Shown while `isDirty`.
5. **Undo** — header action, visible when `!isSent` and a baseline exists. It restores unsaved
   editor content only (single level), switches to Editor, toasts
   "Perubahan dibatalkan. Simpan untuk menyimpan." A successful save clears the baseline.
6. **Generation control** — outline button, "Buat Draft dengan AI" when no report, "Regenerate"
   when one exists (matches monthly wording). Disabled states in §2.4. Regeneration keeps the
   previous editor content as the undo baseline.
7. **Tier line** — under the header on all non-sent states: badge + one explainer sentence (§1.2).

### 2.4 State matrix

| #   | State                                           | Visible copy                                                                                                                                                                 | Controls                                                                                                                                           |
| --- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1  | No enrollment for the kid                       | `EmptyState` "Anak ini belum terdaftar pada batch mana pun."                                                                                                                 | none; page-level only                                                                                                                              |
| A2  | Loading                                         | Route `loading.tsx`: two skeleton cards matching the two-column shell; no spinner text                                                                                       | none                                                                                                                                               |
| A3  | No observations, no report                      | Live block: "Belum ada observasi pada periode ini." Tier badge **Manual**; editor visible                                                                                    | Generate **disabled**: "Data observasi belum cukup untuk draft AI. Tulis laporan secara manual." Review/send hidden. Save enabled once text exists |
| A4  | Before generation window (D1), term started     | Muted helper under the generate button: "Laporan AI dapat dibuat mulai {formatDate(generationOpensOn)}." Save and manual writing are available (D5)                          | Generate disabled; all manual controls normal                                                                                                      |
| A4b | Term has not started (`today < term.startDate`) | No aggregation: live block shows "Batch belum dimulai." Generate hidden/disabled with the D1 helper; save enabled but a save returns `FutureTermReportError`, shown verbatim | Only the editor is actionable; review/send hidden until a report exists                                                                            |
| A5  | Generation available                            | "Buat Draft dengan AI" / "Regenerate"                                                                                                                                        | Generate enabled (unless busy/sent)                                                                                                                |
| A6  | Assisted tier                                   | Badge **Berbantuan** + "Draft AI tersedia, tetapi wajib disunting guru sebelum direview."                                                                                    | Generate enabled. Review disabled until `isEdited`: "Laporan ini perlu diedit guru terlebih dahulu sebelum direview."                              |
| A7  | Manual tier                                     | Badge **Manual** + "Data observasi belum cukup untuk draft AI. Laporan ditulis manual."                                                                                      | Generate disabled: "Data observasi belum cukup untuk draft AI. Tulis laporan secara manual."; editor/save/review/send follow normal guards         |
| A8  | Draft, saved                                    | Status **Draft**; preview shows the four sections                                                                                                                            | Review enabled when clean; send per §2.5                                                                                                           |
| A9  | Reviewed                                        | Status **Direview**; review control replaced by muted "Laporan sudah direview."                                                                                              | Send per §2.5                                                                                                                                      |
| A9b | Reviewed → edited (unsaved)                     | Dirty note; save is the only lifecycle action                                                                                                                                | After saving the change the panel shows **Draft** again (TR-09A/TR-10B) with toast "Laporan berhasil disimpan"                                     |
| A9c | Identical-content save                          | No visible change                                                                                                                                                            | Toast carries the server's no-op message ("Tidak ada perubahan untuk disimpan"); the panel does not claim a save or a status change                |
| A10 | Sent (terminal)                                 | Sent date; "Laporan sudah dikirim dan tidak dapat diubah lagi." (monthly copy)                                                                                               | No editor tab, no generate/review/send/refresh/undo                                                                                                |
| A11 | Unsaved edits                                   | Dirty note (2.3.4)                                                                                                                                                           | Save visible; review/send blocked with save-first note                                                                                             |
| A12 | Undo available                                  | Undo action in header                                                                                                                                                        | Restores baseline into the editor as an unsaved edit; no server call                                                                               |
| A13 | Regeneration confirmation                       | Dialog §2.6                                                                                                                                                                  | Applies when dirty, edited, or reviewed                                                                                                            |
| A14 | Provider failure                                | Toast with the server message; fallback "Terjadi kesalahan. Silahkan coba lagi."                                                                                             | Editor untouched; no optimistic replacement                                                                                                        |
| A15 | Invalid persisted snapshot                      | Guardian card replaced by: title "Ringkasan data tidak tersedia", body "Data ringkasan laporan tidak valid. Buat ulang laporan untuk memperbaikinya."                        | Share disabled with reason "Ringkasan data tidak tersedia."; review/send disabled per §2.5. Page renders; no crash                                 |
| A16 | Post-term, snapshot incomplete, AI unedited     | Banner above the editor: "Batch sudah berakhir. Data laporan ini belum mencakup seluruh periode batch. Buat ulang laporan sebelum dikirim."                                  | Regenerate action inside the banner; no refresh button                                                                                             |
| A17 | Post-term, edited, unsent                       | Muted helper near refresh: "Perbarui bukti untuk menghitung ulang ringkasan dari seluruh periode batch."                                                                     | Refresh button **Perbarui bukti** (confirmation in §2.6); regenerate also available                                                                |
| A18 | Post-term, snapshot already complete            | Helper: "Data sudah mencakup seluruh periode batch · data per {date}."                                                                                                       | Refresh **still available** (R-4 override) — it recomputes the snapshot and resets review; sent reports are immutable                              |

Refresh visibility rule (owner-ratified R-4 override, §7): the refresh control appears for **any
unsent report after term end**, regardless of snapshot completeness. A refresh recomputes the
snapshot from the full term, replaces the stored evidence and resets the report to draft — that is
the point of the control, not a side effect. The unedited-AI regenerate banner (A16) remains tied
to an incomplete snapshot because regeneration is the only correct path for AI-authored text.

### 2.5 Send-blocked reasons (single derived value)

The panel derives **one** reason string in server-guard order (TR-09C steps 2, 4, 5, 6, then the
UI-only dirty guard). The button is disabled with that text as its helper line — not a bare
disabled button and not a tooltip-only explanation.

| Precedence | Condition                               | Copy                                                                                                    |
| ---------: | --------------------------------------- | ------------------------------------------------------------------------------------------------------- |
|          0 | No report exists                        | Review/send controls are **hidden** (see R-6); the generate/editor path is shown instead                |
|          1 | Term not ended (`today ≤ term.endDate`) | "Batch belum berakhir. Laporan dapat dikirim setelah batch selesai."                                    |
|          2 | Status is not reviewed                  | "Tandai laporan sudah direview terlebih dahulu sebelum mengirim."                                       |
|          3 | Persisted snapshot invalid              | "Data ringkasan laporan tidak valid. Buat ulang laporan untuk memperbaikinya."                          |
|          4 | Snapshot not full-term                  | "Data laporan belum mencakup seluruh periode batch. Perbarui atau buat ulang laporan sebelum mengirim." |
|          5 | Unsaved edits                           | "Simpan perubahan terlebih dahulu sebelum mengirim."                                                    |
|          — | Sent                                    | Send control absent; terminal copy only                                                                 |

Review disabled reasons, in order: persisted snapshot invalid (A15 message; TR-09B checks the
snapshot before the tier) → assisted + `!isEdited` (A6 message) → dirty (save-first note) → not
applicable (no report: hidden; sent: hidden).

The reason line is only text; the server remains authoritative. When the server refuses despite a
passing client check, its message is shown verbatim in an error toast and the panel state is not
optimistically changed.

### 2.6 Dialogs (existing `ConfirmationDialog` / `ConfirmDialog`)

**Regenerate** (dirty / edited / reviewed):

- Title: "Ganti laporan dengan draft AI baru?"
- Description, dirty: "Perubahan yang belum disimpan di editor akan hilang dan diganti sepenuhnya
  oleh draft AI baru. Setelah selesai Anda dapat membatalkannya dengan Undo."
- Description, saved: "Laporan yang tersimpan saat ini — termasuk {hasil review / perubahan
  manual Anda} — akan diganti sepenuhnya oleh draft AI baru dan statusnya kembali menjadi Draft.
  Setelah selesai Anda dapat membatalkannya dengan Undo."
- Confirm: "Ya, Ganti Laporan".

**Undo** (destructive, monthly copy):

- Title: "Batalkan perubahan?"
- Description: "Editor akan kembali ke konten terakhir yang {tersimpan / diganti oleh
  regenerate}. Perubahan yang sedang Anda tulis akan hilang."
- Confirm: "Ya, Batalkan Perubahan".

**Refresh evidence** (owner-ratified R-4 override: available for any unsent report after term end):

- Title: "Perbarui bukti laporan?"
- Description: "Ringkasan data akan dihitung ulang untuk seluruh periode batch. Narasi yang Anda
  tulis tetap dipertahankan, tetapi status laporan kembali menjadi Draft dan perlu direview ulang.
  Tanggal data akan diperbarui menjadi hari ini."
- Confirm: "Ya, Perbarui Bukti".

**Send** (monthly copy, termly scope):

- Title: "Kirim laporan ini?"
- Description: "Setelah ditandai terkirim, laporan tidak dapat diedit, diregenerate, atau dihapus
  lagi. Pastikan isi laporan dan ringkasan data sudah sesuai — laporan yang dikirim tidak dapat
  ditarik kembali."
- Confirm: "Ya, Kirim Laporan".

---

## 3. Surface B — Guardian-facing block and share output

### 3.1 Block layout (snapshot only)

```text
┌─ Ringkasan Data Perkembangan ──────────────────────┐
│ Untuk orang tua · Data per 18 Desember 2026        │
│ Batch I 2026 · 1 Juli – 20 Desember 2026            │
│                                                     │
│ Cakupan observasi                                   │
│ 42 dari 48 hari laporan kelas tercatat (88%)        │
│ Dihitung dari hari laporan kelas yang tercatat,     │
│ bukan seluruh hari batch.                           │
│                                                     │
│ Kehadiran         Hadir 38 · Izin 2 · Sakit 1 ·     │
│                   Absen 1 (hadir pada 90% hari)     │
│ Perasaan          Senang 20 · Sedih 4 · …           │
│                   (dari 38 hari hadir)              │
│ Nafsu makan       Banyak 18 · Cukup 12 · …          │
│                   (dari 38 hari hadir)              │
│ Kombinasi perasaan & nafsu makan                    │
│                   Senang+Banyak 12 · Sedih+Sedikit 2│
│                   dari 38 hari dengan keduanya      │
│ Rentetan          Senang 4 hari berturut-turut      │
│                                                     │
│ [ Salin untuk Orang Tua ]                           │
└─────────────────────────────────────────────────────┘
```

Rules:

- Rendered only from the parsed persisted snapshot (TR-05A). The component never parses JSON.
- Every content group renders; a group with no data renders "Belum ada data." — groups are never
  silently omitted. The one exception is the **Rentetan** (runs) group, which has no "empty"
  meaning: it renders only when a qualifying run exists (`TERMLY_MIN_RUN_DAYS`), and its absence
  is not signalled.
- All nonzero mood × appetite pairs render (D6); no top-N. Wrapping, not truncation.
- Long runs render only when present (`TERMLY_MIN_RUN_DAYS`), as prose without raw observation
  dates: "Senang 4 hari berturut-turut" (decision R-5).
- Shares use the spec denominators: attendance share of observation days, mood/appetite share of
  present days, co-occurrence over `total`.
- No tier, no themes, no notes, no per-day dates.
- Invalid snapshot: block is replaced by the A15 unavailable card; share disabled.

### 3.2 Copied text (clipboard + sonner)

Built by one pure `buildGuardianSummaryText(snapshot, narrative, kidName)`, reusing the same
section formatter as the block so on-screen and copied numbers cannot diverge. Mechanism:
`navigator.clipboard.writeText` + toast, exactly as
`src/features/daily-class-report/components/report.tsx:157`.

```text
Laporan Triwulanan · Aisyah (Aya)
Batch I 2026 · 1 Juli – 20 Desember 2026
Data per 18 Desember 2026

Ringkasan Perkembangan
…

Kemajuan dan Pencapaian
- …

Hal yang Perlu Diperhatikan
- …

Rekomendasi untuk Sekolah dan Rumah
Untuk Sekolah:
- …
Untuk Rumah:
- …

Ringkasan Data Perkembangan
Cakupan observasi: 42/48 hari laporan kelas tercatat (88%)
Kehadiran: Hadir 38 · Izin 2 · Sakit 1 · Absen 1 (hadir pada 90% hari)
Perasaan: Senang 20 · Sedih 4 · … (dari 38 hari hadir)
Nafsu makan: Banyak 18 · Cukup 12 · … (dari 38 hari hadir)
Kombinasi perasaan & nafsu makan: Senang+Banyak 12 · Sedih+Sedikit 2 (dari 38 hari dengan keduanya)
Rentetan: Senang 4 hari berturut-turut
Catatan: dihitung dari hari laporan kelas yang tercatat, bukan seluruh hari batch.
```

Empty narrative sections are omitted by `formatTermlyDraft` before this point (spec §1); an
entirely empty narrative is impossible on a saved report (save requires text).

### 3.3 Share states and toasts

| State             | Control                          | Copy                                           |
| ----------------- | -------------------------------- | ---------------------------------------------- |
| No report         | Share absent (block also absent) | —                                              |
| Snapshot invalid  | Disabled                         | "Ringkasan data tidak tersedia."               |
| Available         | "Salin untuk Orang Tua"          | —                                              |
| Copy success      | —                                | Toast: "Laporan {nama} disalin ke clipboard."  |
| Clipboard failure | —                                | Toast: "Gagal menyalin. Silakan salin manual." |

The copied text is a projection of stored data; it recomputes nothing and triggers no server call.

---

## 4. Surface C — Class term overview

### 4.1 Desktop layout

```text
[Batch I 2026 ▾]  [Kelas ▾]

Batch I 2026 · 1 Juli – 20 Desember 2026
Laporan AI dapat dibuat mulai 1 Desember 2026.

┌ Total anak ┐ ┌ Laporan ada ┐ ┌ Berdata tanpa laporan ┐ ┌ Tanpa data ┐
│     12     │ │      5      │ │          4            │ │     3      │
└────────────┘ └─────────────┘ └───────────────────────┘ └────────────┘

┌ Batch generation ────────────────────────────────────────────────────────┐
│ Buat laporan tersisa (4)                                                  │
│ 5 anak dilewati karena laporannya sudah ada · 3 anak tanpa data perlu     │
│ ditulis manual.                                                           │
│ [ Buat Laporan Tersisa (4) ]                                              │
└───────────────────────────────────────────────────────────────────────────┘

┌ Aisyah (Aya)     [Draft] [Diedit manual] [Data ringkasan tidak valid]  [Buka laporan] ┐
│ Data ringkasan laporan tidak valid. Buat ulang laporan untuk memperbaikinya.          │
└───────────────────────────────────────────────────────────────────────────────────────┘
┌ Bima             [Belum ada laporan] [Berdata]                          [Buka laporan]┐
│ Laporan belum dibuat.                                                                 │
└───────────────────────────────────────────────────────────────────────────────────────┘
┌ Citra            [Belum ada laporan] [Tanpa data]                       [Tulis manual]│
│ Belum ada observasi pada periode ini.                                                 │
└───────────────────────────────────────────────────────────────────────────────────────┘
┌ Dimas            [Direview]                                              [Buka laporan]┐
│ Batch belum berakhir. Laporan dapat dikirim setelah batch selesai.                    │
└───────────────────────────────────────────────────────────────────────────────────────┘
```

### 4.2 Rows and tiles — truthful metrics only

- Tiles use exactly the TR-12A summary: **Total anak / Laporan ada / Berdata tanpa laporan /
  Tanpa data**; totals sum to `totalKids`. The words "siap dibuat" never appear (no eligibility
  claim for report-less children; decision R-3).
- No per-child tier on this screen. Rows show: name (+ nickname), status badge or "Belum ada
  laporan", `Diedit manual`, `Berdata` / `Tanpa data` evidence badge, `Data ringkasan tidak valid`
  when flagged, and — for existing unsent reports — the `sendBlockedReason` string exactly as the
  read model provides (never recomputed client-side).
- Row action: "Buka laporan" when a report exists; otherwise "Tulis manual" linking to the kid
  workspace for hand-written creation on evidence-less children. No action promises generation.
- Term notice above the tiles: before the window — "Laporan AI dapat dibuat mulai
  {formatDate(generationOpensOn)}."; after term end — "Batch sudah berakhir. Laporan yang dibuat
  sekarang mencakup seluruh periode batch."; empty term — no notice.
- Empty class: `EmptyState` "Belum ada anak di kelas ini."
- Invalid-snapshot rows never show send guidance beyond the generic blocked reason; send is
  refused server-side regardless.

### 4.3 Batch generation states

Placement: a card at the top of the list, below the tiles (the composition point TR-12B leaves
open). Visibility: the card renders whenever the term exists. Its button appears only when
`generationWindowOpen` **and** candidates exist; before the window the card shows only the D1
notice; after term end it stays available (generation has no upper bound).

| State                     | Rendering                                                                                                                                                                                                                             | Controls                                                                                                |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Candidates available      | "Buat laporan tersisa ({n})" + muted line "{s} dilewati karena laporannya sudah ada · {m} tanpa data perlu ditulis manual."                                                                                                           | Button + confirmation                                                                                   |
| Confirmation              | Title "Buat laporan yang belum ada?"; description "AI akan membuat draft untuk {n} anak yang belum punya laporan. Proses berjalan satu per satu; mengubah batch atau kelas akan menghentikan proses."; confirm "Ya, Buat {n} Laporan" | Cancel leaves state unchanged                                                                           |
| Running                   | Card header "Membuat laporan {i} dari {n} · {nama}"                                                                                                                                                                                   | Batch button disabled; scope change stops writes (stale-run guard)                                      |
| Per-child waiting         | Badge "Menunggu"                                                                                                                                                                                                                      | —                                                                                                       |
| Per-child generating      | Badge "Membuat…" with spinner                                                                                                                                                                                                         | —                                                                                                       |
| Per-child generated       | Badge **Dibuat** (success)                                                                                                                                                                                                            | Row action "Buka laporan"                                                                               |
| Per-child skipped         | Badge **Dilewati**, subtext "Laporan sudah ada."                                                                                                                                                                                      | Row action "Buka laporan"                                                                               |
| Per-child manual required | Badge **Perlu dibuat manual**, subtext = server message                                                                                                                                                                               | Row action "Tulis manual" → kid workspace (no report exists yet); **no retry**, never styled as failure |
| Per-child failed          | Badge **Gagal** (destructive), subtext = safe server message                                                                                                                                                                          | "Coba lagi" for that child only                                                                         |
| Completion                | "Selesai: {g} dibuat · {s} dilewati · {m} perlu manual · {f} gagal." + toast with the same counts                                                                                                                                     | Batch button re-enabled if candidates remain                                                            |

Outcome mapping (TR-13B contract): success → generated; `error.type === 'conflict'` → skipped;
`error.type === 'insufficient'` → manual required; anything else → failed. A run never
regenerates an existing report, and a manual-required child is an actionable path, not a terminal
state.

### 4.4 Mobile

```text
[Batch I 2026 ▾]
[Kelas ▾]
Laporan AI dapat dibuat mulai 1 Desember 2026.

┌ Total anak 12 ┐ ┌ Laporan ada 5 ┐
┌ Berdata 4     ┐ ┌ Tanpa data 3  ┐

┌ Buat laporan tersisa (4) ─────┐
│ 5 dilewati · 3 perlu manual   │
│ [ Buat Laporan Tersisa (4) ]  │
└───────────────────────────────┘

┌ Aisyah (Aya) ─────────────────┐
│ [Draft] [Diedit manual]       │
│ [Buka laporan]                │
└───────────────────────────────┘
```

---

## 5. State coverage against the packet's acceptance criteria

| Packet requirement                                             | Where                      |
| -------------------------------------------------------------- | -------------------------- |
| Three surfaces, desktop + mobile                               | §2.1–2.2, §3.1, §4.1, §4.4 |
| Every workspace state with Indonesian copy and control state   | §2.4 A1–A18                |
| Empty (no enrollment / no observations)                        | A1, A3                     |
| Loading                                                        | A2                         |
| Generation not yet available (D1)                              | A4                         |
| Term not started                                               | A4b                        |
| Generation available                                           | A5                         |
| Assisted tier edit-before-review                               | A6                         |
| Manual tier (no AI generation)                                 | A7                         |
| Draft / reviewed / sent                                        | A8–A10                     |
| Reviewed report edited → returns to draft; no-op save          | A9b–A9c                    |
| Send blocked — each reason, precedence                         | §2.5                       |
| Unsaved edits with undo                                        | A11–A12, §2.3.5            |
| Evidence refresh confirmation                                  | A17, §2.6                  |
| Regeneration confirmation                                      | A13, §2.6                  |
| Provider failure                                               | A14                        |
| Snapshot-invalid unavailable state                             | A15, §3.1                  |
| Post-term regenerate-required banner                           | A16                        |
| Guardian share available/disabled + output layout + toast      | §3.2–3.3                   |
| Batch candidates/running/outcomes/completion/retry             | §4.3                       |
| Live vs. snapshot visual distinction + as-of label             | §1.3, §2.1                 |
| Navigation kid ↔ list; term selector over enrolled terms       | §1.1                       |
| Undo presented as unsaved-edit restore; sent terminal          | A10, A12, §2.3.5           |
| Distinguishable send-blocked reasons matching guard precedence | §2.5                       |

---

## 6. Reused components and constraints honored

- `getStatusBadge`, `EmptyState`, `ConfirmationDialog`, `NarrativePreview`,
  `TermAndClassSessionSelector`, `Item*`, `Card`, `Badge`, `Button`, `Tabs`, `Textarea`,
  `Separator` — no new primitives.
- Sonner for every mutation outcome and the clipboard copy (success and failure).
- `DESIGN.md`: cream canvas, 12px card radius, pill buttons, muted text for secondary copy,
  success/warning/destructive tints already used by `getStatusBadge` and monthly readiness
  badges. Snapshot card uses the existing mint surface token, not a new palette entry.
- No `src/components/ui/` edits. No new dependency. No new route.

---

## 7. Recorded resolutions for owner ratification

These are points where the packets disagree with each other or leave the UX choice open. They do
not change the product contract; they choose which existing rule wins.

- **R-1 — Send-reason precedence (conflict).** TR-10D's list orders "not reviewed → term not
  ended → stale → invalid", while its own text says it mirrors the server (TR-09C), whose order is
  "term not ended → not reviewed → invalid → stale"; TR-12A follows TR-09C. **Resolution:** the
  server order is canonical (§2.5), and TR-10D's own precedence list must be corrected to match
  before G3 approval — this artifact is the evidence for that packet edit. No server/message
  change.
- **R-2 — D1 copy.** TR-10C quotes "Laporan triwulanan dapat dibuat AI mulai …"; TR-12B uses
  "Laporan AI dapat dibuat mulai {date}". **Resolution:** one string everywhere:
  "Laporan AI dapat dibuat mulai {formatDate(generationOpensOn)}."
- **R-3 — "tier" in the TR-04 outcome line.** The packet mentions "per-child readiness/tier/status
  rows", but the accepted TR-12A read model deliberately exposes no tier for report-less children
  and no tier field at all. **Resolution:** the list shows evidence/status/validity, never a tier
  (matches the truthful-metric policy). The workspace shows the live tier; the persisted tier
  drives the review gate only.
- **R-4 — Refresh availability (owner-overridden).** TR-10E leaves "incomplete snapshot only" vs.
  "always after term end" to this artifact. The proposal originally recommended hiding refresh
  once the snapshot was complete. **Owner decision (2026-11-20):** keep **Perbarui bukti**
  available for **any unsent report after term end**, including a complete snapshot. Refreshing
  replaces the evidence snapshot and resets review; sent reports remain immutable. TR-10E's
  visibility rule is therefore: term ended + report exists + not sent + `isEdited === true`
  (unedited AI drafts use regeneration). A16's unedited-AI banner still keys off snapshot
  incompleteness.
- **R-5 — Run dates in guardian output.** Snapshot runs carry `from`/`to`. **Resolution:** the
  guardian block and copied text render runs as prose ("Senang 4 hari berturut-turut") without
  observation dates, consistent with the rule that individual observation dates are not shown to
  guardians.
- **R-6 — Controls for a report-less child (divergence from monthly).** Monthly renders a disabled
  Send button with no report. **Resolution:** the termly workspace hides Review/Send until a report
  exists; the create/write path is the only actionable surface. This avoids a dead control and
  keeps the reason chain focused on real blockers.
- **R-7 — Tier source split.** The live tier badge describes current data; the assisted review
  explanation reads the persisted snapshot tier (D4). Both are labeled so a teacher is never told
  the wrong reason. (This refines R-3: R-3 says the _class list_ shows no tier; R-7 says the
  _workspace_ shows a live tier badge while the review gate reads the persisted one.)

None of these require a schema, service, action or message-text change. If the owner prefers a
different resolution, the affected packet's UI acceptance criteria change, not the backend
contract.

---

## 8. Owner approval record

- Artifact path/version: `docs/specs/termly-report-ux.md` (this file, first revision)
- Approved by / date: Sena / 2026-11-20
- Conditions: —
- Ratified resolutions (R-1 … R-7): Approved R1-R7, except R4. R4: Keep **Perbarui bukti** available for any unsent report after term end. Refreshing might replaces the evidence snapshot and resets review. Sent reports remain immutable. The current R-4 is safe only if source observations are effectively frozen once a full-term snapshot exists, and I haven't seen that established as a rule.
