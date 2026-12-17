import Dexie, { type EntityTable } from 'dexie'
import type { Activity, DeviceMeta, ImportHistory, LearningEntry, Settings, Task, Tombstone, WeeklyReview } from './models'

export class PklDB extends Dexie {
  activities!: EntityTable<Activity, 'id'>
  tasks!: EntityTable<Task, 'id'>
  learning_entries!: EntityTable<LearningEntry, 'id'>
  weekly_reviews!: EntityTable<WeeklyReview, 'id'>
  app_settings!: EntityTable<Settings, 'key'>
  import_history!: EntityTable<ImportHistory, 'id'>
  device_metadata!: EntityTable<DeviceMeta, 'key'>
  deletion_tombstones!: EntityTable<Tombstone, 'id'>

  constructor(name = 'pkl-companion') {
    super(name)
    this.version(1).stores({
      activities: 'id, date, status, category, updatedAt, deletedAt',
      tasks: 'id, weekId, status, deadline, updatedAt, deletedAt',
      learning_entries: 'id, date, category, updatedAt, deletedAt',
      weekly_reviews: 'id, weekId, updatedAt, deletedAt',
      app_settings: 'key',
      import_history: 'id, at',
      device_metadata: 'key',
      deletion_tombstones: 'id, table',
    })
    // v2: multiEntry index for technology filter; backfill missing arrays from v1 rows
    this.version(2)
      .stores({ activities: 'id, date, status, category, updatedAt, deletedAt, *technologies' })
      .upgrade((tx) =>
        tx
          .table('activities')
          .toCollection()
          .modify((a) => {
            if (!Array.isArray(a.technologies)) a.technologies = []
          }),
      )
    // v3: activities.images (data URLs). No index change; backfill so old rows compare equal to parsed backups.
    this.version(3)
      .stores({})
      .upgrade((tx) =>
        tx
          .table('activities')
          .toCollection()
          .modify((a) => {
            if (!Array.isArray(a.images)) a.images = []
          }),
      )
  }
}

export const db = new PklDB()

export const TABLES = ['activities', 'tasks', 'learning_entries', 'weekly_reviews', 'app_settings', 'import_history', 'device_metadata', 'deletion_tombstones'] as const
