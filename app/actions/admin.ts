'use server'

import { asc, eq, inArray, sql } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { db } from '@/lib/db'
import { students } from '@/lib/db/schema'
import {
  checkPassword,
  clearAdminSession,
  isAdminConfigured,
  requireAdmin,
  setAdminSession,
} from '@/lib/admin-auth'

const MAX_WEIGHT = 1000

function refresh() {
  revalidatePath('/admin')
  revalidatePath('/')
}

export async function login(_prev: { error?: string } | null, formData: FormData) {
  if (!isAdminConfigured()) return { error: '管理密码尚未配置' }
  const password = formData.get('password')
  if (typeof password !== 'string' || password.length > 200 || !checkPassword(password)) {
    return { error: '密码错误' }
  }
  await setAdminSession()
  refresh()
  return {}
}

export async function logout() {
  await clearAdminSession()
  refresh()
}

export async function listStudents() {
  await requireAdmin()
  return db.select().from(students).orderBy(asc(students.sortOrder), asc(students.id))
}

function parseWeight(value: unknown) {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n) || n < 0 || n > MAX_WEIGHT) throw new Error('权重需在 0 到 1000 之间')
  return Math.round(n * 10000) / 10000
}

function parseId(value: unknown) {
  const n = Number(value)
  if (!Number.isInteger(n) || n <= 0) throw new Error('无效 ID')
  return n
}

export async function updateWeights(updates: { id: number; weight: number }[]) {
  await requireAdmin()
  if (!Array.isArray(updates) || updates.length > 500) throw new Error('无效请求')
  const clean = updates.map((u) => ({ id: parseId(u.id), weight: parseWeight(u.weight) }))
  await db.transaction(async (tx) => {
    for (const u of clean) {
      await tx.update(students).set({ weight: u.weight }).where(eq(students.id, u.id))
    }
  })
  refresh()
}

export async function resetWeights() {
  await requireAdmin()
  await db.update(students).set({ weight: 1 })
  refresh()
}

export async function resetCounts() {
  await requireAdmin()
  await db.update(students).set({ drawCount: 0 })
  refresh()
}

export async function addStudent(name: string) {
  await requireAdmin()
  const trimmed = parseName(name)
  const [{ max }] = await db
    .select({ max: sql<number>`coalesce(max(${students.sortOrder}), 0)` })
    .from(students)
  await db
    .insert(students)
    .values({ name: trimmed, sortOrder: Number(max) + 1 })
    .onConflictDoNothing({ target: students.name })
  refresh()
}

function parseName(value: unknown) {
  const trimmed = typeof value === 'string' ? value.trim() : ''
  if (!trimmed || trimmed.length > 20) throw new Error('姓名需为 1-20 个字符')
  return trimmed
}

function parseNameList(value: unknown) {
  if (typeof value !== 'string' || value.length > 20000) throw new Error('名单过长')
  const names = value
    .split(/[\n,，、;；\t]+/)
    .map((n) => n.trim())
    .filter(Boolean)
  for (const n of names) parseName(n)
  const unique = [...new Set(names)]
  if (unique.length > 500) throw new Error('名单最多 500 人')
  return unique
}

export async function renameStudent(id: number, name: string) {
  await requireAdmin()
  const studentId = parseId(id)
  const newName = parseName(name)
  const [clash] = await db
    .select({ id: students.id })
    .from(students)
    .where(eq(students.name, newName))
  if (clash && clash.id !== studentId) throw new Error(`名单中已有「${newName}」`)
  await db.update(students).set({ name: newName }).where(eq(students.id, studentId))
  refresh()
}

export async function importStudents(text: string, replace: boolean) {
  await requireAdmin()
  const names = parseNameList(text)
  if (names.length === 0) throw new Error('请输入至少一个姓名')

  await db.transaction(async (tx) => {
    const existing = await tx.select({ id: students.id, name: students.name }).from(students)
    const existingNames = new Set(existing.map((s) => s.name))

    if (replace) {
      const keep = new Set(names)
      const removeIds = existing.filter((s) => !keep.has(s.name)).map((s) => s.id)
      if (removeIds.length > 0) await tx.delete(students).where(inArray(students.id, removeIds))
      const toInsert = names.filter((n) => !existingNames.has(n))
      if (toInsert.length > 0) await tx.insert(students).values(toInsert.map((name) => ({ name })))
      for (const [i, name] of names.entries()) {
        await tx.update(students).set({ sortOrder: i + 1 }).where(eq(students.name, name))
      }
    } else {
      const [{ max }] = await tx
        .select({ max: sql<number>`coalesce(max(${students.sortOrder}), 0)` })
        .from(students)
      const toInsert = names.filter((n) => !existingNames.has(n))
      if (toInsert.length > 0) {
        await tx
          .insert(students)
          .values(toInsert.map((name, i) => ({ name, sortOrder: Number(max) + i + 1 })))
          .onConflictDoNothing({ target: students.name })
      }
    }
  })
  refresh()
}

export async function deleteStudent(id: number) {
  await requireAdmin()
  await db.delete(students).where(eq(students.id, parseId(id)))
  refresh()
}
