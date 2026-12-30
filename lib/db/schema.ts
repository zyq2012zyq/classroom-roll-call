import { integer, pgTable, real, serial, text, timestamp } from 'drizzle-orm/pg-core'

export const students = pgTable('students', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  weight: real('weight').notNull().default(1),
  drawCount: integer('draw_count').notNull().default(0),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export type Student = typeof students.$inferSelect
