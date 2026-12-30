import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'

export const ADMIN_COOKIE = 'rollcall_admin'

export function isAdminConfigured() {
  return Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.length >= 4)
}

function sessionToken() {
  const secret = process.env.ADMIN_PASSWORD
  if (!secret) return null
  return createHmac('sha256', secret).update('rollcall-admin-session-v1').digest('hex')
}

function safeEqual(a: string, b: string) {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return timingSafeEqual(bufA, bufB)
}

export function checkPassword(input: string) {
  const expected = process.env.ADMIN_PASSWORD
  if (!expected || !isAdminConfigured()) return false
  return safeEqual(input, expected)
}

export async function isAdmin() {
  const token = sessionToken()
  if (!token) return false
  const store = await cookies()
  const value = store.get(ADMIN_COOKIE)?.value
  if (!value) return false
  return safeEqual(value, token)
}

export async function setAdminSession() {
  const token = sessionToken()
  if (!token) throw new Error('未配置管理密码')
  const store = await cookies()
  const isDev = process.env.NODE_ENV === 'development'
  store.set(ADMIN_COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: isDev ? 'none' : 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  })
}

export async function clearAdminSession() {
  const store = await cookies()
  store.delete(ADMIN_COOKIE)
}

export async function requireAdmin() {
  if (!(await isAdmin())) throw new Error('未授权')
}
