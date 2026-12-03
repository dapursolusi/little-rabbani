import { ExtractTablesWithRelations } from 'drizzle-orm';
import { NeonQueryResultHKT } from 'drizzle-orm/neon-serverless';
import { PgTransaction } from 'drizzle-orm/pg-core';

export interface BaseDTOResponse extends DbTableAuditFields {
  id: string;
}

export interface DbTableAuditFields {
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date | null;
}

export type DbColumnSelection<T> = Partial<Record<keyof T, boolean>>;

export interface SelectOptions {
  value: string;
  label: string;
}

export type PaginationParams = {
  limit?: number;
  offset?: number;
};

export type SearchParams = {
  search?: string;
};

export type ListParams = PaginationParams & SearchParams;

export type TransactionClient = PgTransaction<
  NeonQueryResultHKT,
  typeof import('@/db/schema'),
  ExtractTablesWithRelations<typeof import('@/db/schema')>
>;

export type ActionResult<T> =
  | {
      success: true;
      message?: string;
      data: T;
      error?: never;
    }
  | {
      success: false;
      message: string;
      data?: never;
      error?: ActionError;
    };

export type ActionError =
  | {
      type: 'validation';
      message?: string;
      fieldErrors: Record<string, string[]>;
    }
  | {
      type: 'not_found' | 'conflict' | 'insufficient' | 'internal';
      message?: string;
      fieldErrors?: never;
    };
