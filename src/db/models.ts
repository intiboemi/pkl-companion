import { z } from 'zod'

export const SCHEMA_VERSION = 1

const iso = z.iso.datetime()
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal harus yyyy-MM-dd')
const optDate = date.or(z.literal(''))
const optTime = z.string().regex(/^\d{2}:\d{2}$/, 'Format jam harus HH:mm').or(z.literal(''))

const base = {
  id: z.uuid(),
  createdAt: iso,
  updatedAt: iso,
  deletedAt: iso.nullable(),
  schemaVersion: z.literal(SCHEMA_VERSION),
}

export const CATEGORIES = ['Development', 'Learning', 'Research', 'IT Support', 'Meeting', 'Documentation', 'Administrative', 'Other'] as const
export const ACTIVITY_STATUSES = ['Planned', 'In Progress', 'Completed', 'Blocked'] as const
export const TASK_STATUSES = ['Not Started', 'In Progress', 'Completed', 'On Hold', 'Cancelled'] as const
export const PRIORITIES = ['Low', 'Medium', 'High'] as const
export const LEARNING_CATEGORIES = ['Programming', 'Database', 'Networking', 'Infrastructure', 'DevOps', 'Mobile Development', 'Data Analysis', 'Software Engineering', 'IT Support', 'Other'] as const

export const MAX_IMAGES = 5
export const MAX_IMAGE_CHARS = 700_000
// strict data-URL allowlist: nothing else (e.g. javascript:, http:) can reach <img src>
const ImageSchema = z.string().max(MAX_IMAGE_CHARS).regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/, 'Gambar tidak valid')

export const ActivitySchema = z.object({
  ...base,
  images: z.array(ImageSchema).max(MAX_IMAGES, `Maksimal ${MAX_IMAGES} foto`).default([]),
  seriesId: z.uuid().optional(),
  date,
  title: z.string().trim().min(1, 'Judul wajib diisi'),
  description: z.string(),
  category: z.enum(CATEGORIES),
  startTime: optTime,
  endTime: optTime,
  technologies: z.array(z.string()),
  result: z.string(),
  problems: z.string(),
  solutions: z.string(),
  status: z.enum(ACTIVITY_STATUSES),
})

export const TaskSchema = z.object({
  ...base,
  title: z.string().trim().min(1, 'Judul wajib diisi'),
  description: z.string(),
  weekId: z.string(),
  startDate: optDate,
  deadline: optDate,
  priority: z.enum(PRIORITIES),
  status: z.enum(TASK_STATUSES),
  progressNotes: z.string(),
  finalResult: z.string(),
  history: z.array(z.object({ at: iso, status: z.enum(TASK_STATUSES) })),
})

export const LearningSchema = z.object({
  ...base,
  topic: z.string().trim().min(1, 'Topik wajib diisi'),
  category: z.enum(LEARNING_CATEGORIES),
  date,
  description: z.string(),
  summary: z.string(),
  understood: z.string(),
  toLearn: z.string(),
  references: z.string(),
  level: z.number().int().min(1).max(5),
})

export const ReviewSchema = z.object({
  ...base,
  weekId: z.string().min(1),
  summary: z.string(),
  completedTasks: z.string(),
  incompleteTasks: z.string(),
  newKnowledge: z.string(),
  challenges: z.string(),
  solutions: z.string(),
  evaluation: z.string(),
  nextTargets: z.string(),
})

export const WeekSchema = z.object({
  id: z.string().min(1),
  label: z.string().trim().min(1),
  startDate: date,
  endDate: date,
})

export const SettingsSchema = z.object({
  key: z.literal('main'),
  setupDone: z.boolean(),
  startDate: optDate,
  endDate: optDate,
  organization: z.string(),
  timezone: z.string(),
  // hari yang dilewati saat mengisi aktivitas multi-hari (0 = Minggu … 6 = Sabtu); backup lama tanpa field ini jadi Sabtu + Minggu
  offDays: z.array(z.number().int().min(0).max(6)).default([0, 6]),
  theme: z.enum(['light', 'dark', 'system']),
  weeks: z.array(WeekSchema),
  updatedAt: iso,
})

export const TombstoneSchema = z.object({
  id: z.uuid(),
  table: z.enum(['activities', 'tasks', 'learning_entries', 'weekly_reviews']),
  deletedAt: iso,
})

export const ImportHistorySchema = z.object({
  id: z.uuid(),
  at: iso,
  mode: z.enum(['replace', 'merge']),
  result: z.enum(['success', 'failed']),
  sourceDeviceId: z.string(),
  backupCreatedAt: z.string(),
  note: z.string(),
  snapshot: z.string().optional(),
})

export const DeviceMetaSchema = z.object({
  key: z.literal('device'),
  deviceId: z.uuid(),
  createdAt: iso,
  lastBackupAt: iso.nullable(),
})

export type Activity = z.infer<typeof ActivitySchema>
export type Task = z.infer<typeof TaskSchema>
export type LearningEntry = z.infer<typeof LearningSchema>
export type WeeklyReview = z.infer<typeof ReviewSchema>
export type Week = z.infer<typeof WeekSchema>
export type Settings = z.infer<typeof SettingsSchema>
export type Tombstone = z.infer<typeof TombstoneSchema>
export type ImportHistory = z.infer<typeof ImportHistorySchema>
export type DeviceMeta = z.infer<typeof DeviceMetaSchema>

export const KINDS = ['activities', 'tasks', 'learning_entries', 'weekly_reviews'] as const
export type Kind = (typeof KINDS)[number]
export type RecordOf = { activities: Activity; tasks: Task; learning_entries: LearningEntry; weekly_reviews: WeeklyReview }

export const schemas = {
  activities: ActivitySchema,
  tasks: TaskSchema,
  learning_entries: LearningSchema,
  weekly_reviews: ReviewSchema,
} as const
