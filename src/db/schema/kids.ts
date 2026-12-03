import {
  ACTIVE_STATUS,
  ACTIVE_STATUS_VALUES,
  GENDER_VALUES,
  GUARDIAN_RELATIONSHIP_VALUES,
} from '@/features/kid/constants';
import { relations, sql } from 'drizzle-orm';
import {
  date,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { dcrObservation } from './daily';
import { kidEnrollment } from './enrollment';
import { monthlyKidReport, termlyKidReport } from './report';

// ─────────────── Guardian / Parent ───────────────

export const guardian = pgTable(
  'guardian',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    phone: text('phone').notNull().unique(),
    email: text('email'),
    secondContactName: text('second_contact_name'),
    secondContactPhone: text('second_contact_phone'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at')
      .notNull()
      .defaultNow()
      .$onUpdateFn(() => new Date()),
    deletedAt: timestamp('deleted_at'),
  },
  // Partial unique indexes: soft-deleted guardians keep their phone/email
  // reserved but FREE it for reuse (live-only uniqueness). The seam's
  // collision checks match these constraints (live rows only).
  (table) => ({
    phoneIdx: uniqueIndex('guardian_phone_unique_live')
      .on(table.phone)
      .where(sql`${table.deletedAt} is null`),
    emailIdx: uniqueIndex('guardian_email_unique_live')
      .on(table.email)
      .where(sql`${table.deletedAt} is null and ${table.email} is not null`),
  })
);

export const guardianRelations = relations(guardian, ({ many }) => ({
  kids: many(kid),
}));

// ─────────────── Kids ───────────────

export const genderEnum = pgEnum('gender', GENDER_VALUES);

export const guardianRelationshipEnum = pgEnum(
  'guardian_relationship',
  GUARDIAN_RELATIONSHIP_VALUES
);

export const activeStatusEnum = pgEnum('active_status', ACTIVE_STATUS_VALUES);

export const kid = pgTable(
  'kid',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    nickName: text('nickname'),
    gender: genderEnum('gender').notNull(),
    dob: date('dob').notNull(),
    guardianId: uuid('guardian_id')
      .notNull()
      .references(() => guardian.id, { onDelete: 'restrict' }),
    relationship: guardianRelationshipEnum('relationship').notNull(),
    activeStatus: activeStatusEnum('active_status')
      .notNull()
      .default(ACTIVE_STATUS.ACTIVE),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at')
      .notNull()
      .defaultNow()
      .$onUpdateFn(() => new Date()),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => ({
    guardianIdx: index('kid_guardian_idx').on(table.guardianId),
    kidNameDobUnique: unique('kid_name_dob_unique').on(table.name, table.dob),
  })
);

export const kidRelations = relations(kid, ({ one, many }) => ({
  guardian: one(guardian, {
    fields: [kid.guardianId],
    references: [guardian.id],
  }),
  enrollments: many(kidEnrollment),
  dcrObservations: many(dcrObservation),
  monthlyReports: many(monthlyKidReport),
  termlyReports: many(termlyKidReport),
}));
