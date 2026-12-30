'use server'

import { randomInt } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { students } from '@/lib/db/schema'

const PRECISION = 2 ** 48 - 1

export async function drawStudent(): Promise<{ name: string } | { error: string }> {
  const rows = await db
    .select({ id: students.id, name: students.name, weight: students.weight })
    .from(students)

  if (rows.length === 0) return { error: '名单为空' }
  const pool = rows.filter(({ weight }) => Number.isFinite(weight) && weight > 0)
  if (pool.length === 0) return { error: '没有权重大于 0 的学生' }

  const total = pool.reduce((sum, r) => sum + r.weight, 0)
  const target = (randomInt(0, PRECISION) / PRECISION) * total

  let acc = 0
  let picked = pool[pool.length - 1]
  for (const r of pool) {
    acc += r.weight
    if (target < acc) {
      picked = r
      break
    }
  }

  await db
    .update(students)
    .set({ drawCount: sql`${students.drawCount} + 1` })
    .where(eq(students.id, picked.id))

  return { name: picked.name }
}
