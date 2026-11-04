import { BaseLocalRepository } from './base-local-repository';
import { TABLES } from '@/database';
import type { Category } from '@/models';
import type { UUID } from '@/types';

/**
 * Local SQLite implementation of the Category repository.
 */
export class CategoryLocalRepository extends BaseLocalRepository<Category> {
  protected readonly tableName = TABLES.CATEGORIES;

  constructor(protected readonly userId: UUID) {
    super();
  }

  protected toRow(category: Category): Record<string, unknown> {
    return {
      id: category.id,
      user_id: category.user_id,
      name: category.name,
      icon: category.icon,
      color: category.color,
      parent_id: category.parent_id,
      type: category.type,
      sort_order: category.sort_order,
      created_at: category.created_at,
      updated_at: category.updated_at,
      deleted_at: category.deleted_at,
      sync_status: category.sync_status,
    };
  }

  protected fromRow(row: Record<string, unknown>): Category {
    return {
      id: row.id as UUID,
      user_id: row.user_id as UUID,
      name: row.name as string,
      icon: row.icon as string,
      color: row.color as string,
      parent_id: row.parent_id as UUID | null,
      type: row.type as Category['type'],
      sort_order: row.sort_order as number,
      created_at: row.created_at as string,
      updated_at: row.updated_at as string,
      deleted_at: row.deleted_at as string | null,
      sync_status: row.sync_status as Category['sync_status'],
    };
  }
}
