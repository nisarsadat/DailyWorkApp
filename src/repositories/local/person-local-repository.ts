import { BaseLocalRepository } from './base-local-repository';
import { TABLES } from '@/database';
import type { Person } from '@/models';
import type { UUID } from '@/types';

/**
 * Local SQLite implementation of the Person repository.
 */
export class PersonLocalRepository extends BaseLocalRepository<Person> {
  protected readonly tableName = TABLES.PEOPLE;

  constructor(protected readonly userId: UUID) {
    super();
  }

  protected toRow(person: Person): Record<string, unknown> {
    return {
      id: person.id,
      user_id: person.user_id,
      name: person.name,
      phone: person.phone,
      notes: person.notes,
      created_at: person.created_at,
      updated_at: person.updated_at,
      deleted_at: person.deleted_at,
      sync_status: person.sync_status,
    };
  }

  protected fromRow(row: Record<string, unknown>): Person {
    return {
      id: row.id as UUID,
      user_id: row.user_id as UUID,
      name: row.name as string,
      phone: row.phone as string | null,
      notes: row.notes as string | null,
      created_at: row.created_at as string,
      updated_at: row.updated_at as string,
      deleted_at: row.deleted_at as string | null,
      sync_status: row.sync_status as Person['sync_status'],
    };
  }
}
