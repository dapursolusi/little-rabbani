import {
  ENROLLMENT_STATUS,
  ENROLLMENT_STATUS_VALUES,
} from '@/features/kid-enrollment/constants';
import { isNull, relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { dailyClassReport } from './daily';
import { kid } from './kids';
import { monthlyKidReport, termlyKidReport } from './report';

export const term = pgTable(
  'term',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull().unique(),
    startDate: text('start_date').notNull(),
    endDate: text('end_date').notNull(),
    isAutoCreated: boolean('is_auto_created').notNull().default(false),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at')
      .notNull()
      .defaultNow()
      .$onUpdateFn(() => new Date()),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [check('check_date', sql`${table.startDate} < ${table.endDate}`)]
);

export const termRelations = relations(term, ({ many }) => ({
  kidEnrollments: many(kidEnrollment),
  monthlyKidReports: many(monthlyKidReport),
  termlyKidReports: many(termlyKidReport),
}));

export const classSession = pgTable(
  'class_session',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull().unique(),
    startTime: text('start_time').notNull(),
    endTime: text('end_time').notNull(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at')
      .notNull()
      .defaultNow()
      .$onUpdateFn(() => new Date()),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [check('check_time', sql`${table.startTime} < ${table.endTime}`)]
);

export const classSessionRelations = relations(classSession, ({ many }) => ({
  sessionEnrollments: many(kidEnrollment),
  dailyClassReports: many(dailyClassReport),
}));

export const enrollmentStatusEnum = pgEnum(
  'enrollment_status',
  ENROLLMENT_STATUS_VALUES
);

export const kidEnrollment = pgTable(
  'kid_enrollment',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    termId: uuid('term_id')
      .notNull()
      .references(() => term.id, { onDelete: 'no action' }),
    classSessionId: uuid('class_session_id')
      .notNull()
      .references(() => classSession.id, { onDelete: 'no action' }),
    kidId: uuid('kid_id')
      .notNull()
      .references(() => kid.id, { onDelete: 'no action' }),
    status: enrollmentStatusEnum('status')
      .notNull()
      .default(ENROLLMENT_STATUS.ENROLLED),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at')
      .notNull()
      .defaultNow()
      .$onUpdateFn(() => new Date()),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [
    index('kid_enrollment_kid_id_idx').on(table.kidId),
    index('kid_enrollment_term_id_idx').on(table.termId),
    index('kid_enrollment_class_session_id_idx').on(table.classSessionId),
    uniqueIndex('kid_enrollment_active_unique')
      .on(table.termId, table.kidId)
      .where(isNull(table.deletedAt)),
  ]
);

export const kidEnrollmentRelations = relations(kidEnrollment, ({ one }) => ({
  kid: one(kid, {
    fields: [kidEnrollment.kidId],
    references: [kid.id],
  }),
  term: one(term, {
    fields: [kidEnrollment.termId],
    references: [term.id],
  }),
  classSession: one(classSession, {
    fields: [kidEnrollment.classSessionId],
    references: [classSession.id],
  }),
}));
