import { formatDate } from '@/utils/date';

import { AppError } from './app-error';

// Kid

export class NoKidFoundError extends AppError {
  constructor() {
    super('No kid found', 'Anak tidak ditemukan di sistem');
  }
}

// Enrollment

export class KidNotEnrolledError extends AppError {
  constructor() {
    super(
      'Kid not enrolled in current term',
      'Anak tidak terdaftar dalam batch ini'
    );
  }
}

// Daily Class Report & Observations

type NoDcrsErrorOptions = {
  month?: boolean;
  term?: boolean;
};

export class NoDcrsError extends AppError {
  constructor({ month, term }: NoDcrsErrorOptions = {}) {
    const context =
      month && term
        ? ''
        : month
          ? ' in this month'
          : term
            ? ' in this term'
            : '';

    const contextID =
      month && term
        ? ''
        : month
          ? ' di bulan ini'
          : term
            ? ' di batch ini'
            : '';

    super(
      `No daily class report data found${context}`,
      `Tidak ada data laporan kelas harian${contextID}`
    );
  }
}

export class NoKidObservationsError extends AppError {
  constructor() {
    super('No kid observations found', 'Belum ada observasi anak');
  }
}

// Monthly Kid Report

export class ReportAlreadyExistsError extends AppError {
  constructor() {
    super(
      'Monthly report already exists',
      'Laporan sudah ada dan tidak dibuat ulang'
    );
  }
}

export class ReportAlreadySentError extends AppError {
  constructor() {
    super(
      'Monthly report already sent',
      'Laporan sudah terkirim dan tidak dapat diubah'
    );
  }
}

export class ReportNotFoundError extends AppError {
  constructor() {
    super('Report not found', 'Laporan tidak ditemukan');
  }
}

export class ReportEmptyError extends AppError {
  constructor() {
    super(
      'Monthly report has no narrative',
      'Laporan masih kosong. Isi narasi sebelum direview'
    );
  }
}

export class ReportNotReviewedError extends AppError {
  constructor() {
    super(
      'Monthly report has not been reviewed',
      'Laporan harus direview terlebih dahulu sebelum dikirim'
    );
  }
}

// Termly Kid Report

export class TermNotEndedError extends AppError {
  constructor() {
    super(
      'Term has not ended yet',
      'Batch belum berakhir. Laporan dapat dikirim setelah batch selesai.'
    );
  }
}

export class TermlySnapshotStaleError extends AppError {
  constructor() {
    super(
      'Termly report snapshot does not cover the full term',
      'Data laporan belum mencakup seluruh periode batch. Perbarui atau buat ulang laporan sebelum mengirim.'
    );
  }
}

export class TermlySnapshotInvalidError extends AppError {
  constructor() {
    super(
      'Termly report snapshot is invalid',
      'Data ringkasan laporan tidak valid. Buat ulang laporan untuk memperbaikinya.'
    );
  }
}

export class TermlyRegenerateRequiredError extends AppError {
  constructor() {
    super(
      'AI-generated termly report must be regenerated, not refreshed',
      'Laporan hasil AI perlu dibuat ulang, bukan diperbarui, agar narasi sesuai data terbaru.'
    );
  }
}

export class TermlyReviewRequiresEditError extends AppError {
  constructor() {
    super(
      'Assisted-tier termly report must be edited before review',
      'Laporan ini perlu diedit guru terlebih dahulu sebelum direview'
    );
  }
}

export class FutureTermReportError extends AppError {
  constructor() {
    super(
      'Cannot report on a term that has not started',
      'Laporan belum bisa dibuat untuk batch yang belum berjalan'
    );
  }
}

/** D1: generation opens in the term's final calendar month (or at term start). */
export class TermlyGenerationNotOpenError extends AppError {
  constructor(opensOn: string) {
    super(
      'Termly generation window is not open yet',
      `Laporan AI dapat dibuat mulai ${formatDate(opensOn)}.`
    );
  }
}

export class TermlyInsufficientCoverageError extends AppError {
  constructor() {
    super(
      'Termly coverage is insufficient for AI generation',
      'Data observasi belum cukup untuk draft AI. Tulis laporan secara manual.'
    );
  }
}

export class FinalMonthUsesTermlyReportError extends AppError {
  constructor() {
    super(
      'Term final month uses termly reporting',
      'Bulan terakhir batch menggunakan laporan triwulanan, bukan laporan bulanan'
    );
  }
}

export class KidNoEligibleMonthsError extends AppError {
  constructor() {
    super(
      'Kid has no enrolled terms',
      'Anak belum terdaftar di batch mana pun. Daftarkan anak terlebih dahulu.'
    );
  }
}

export class KidNoReportHistoryError extends AppError {
  constructor() {
    super(
      'No reportable month has started yet',
      'Belum ada riwayat laporan. Laporan tersedia setelah batch berjalan.'
    );
  }
}

export class FutureMonthReportError extends AppError {
  constructor() {
    super(
      'Cannot report on a month that has not started',
      'Laporan belum bisa dibuat untuk bulan yang belum berjalan'
    );
  }
}
