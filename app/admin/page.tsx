import type { Metadata } from 'next'
import { isAdmin, isAdminConfigured } from '@/lib/admin-auth'
import { listStudents } from '@/app/actions/admin'
import { AdminLogin } from '@/components/admin-login'
import { AdminPanel } from '@/components/admin-panel'

export const metadata: Metadata = { title: '后台管理 · 课堂点名' }
export const dynamic = 'force-dynamic'

export default async function AdminPage() {
  if (!isAdminConfigured()) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-background px-6 text-foreground">
        <div className="flex max-w-sm flex-col gap-3 text-center">
          <h1 className="font-serif text-2xl font-black tracking-widest">后台未启用</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            请在项目根目录的 .env.local 中设置 ADMIN_PASSWORD（至少 4 个字符）作为后台密码。
          </p>
        </div>
      </main>
    )
  }

  if (!(await isAdmin())) return <AdminLogin />

  const rows = await listStudents()
  return <AdminPanel initial={rows.map(({ id, name, weight, drawCount }) => ({ id, name, weight, drawCount }))} />
}
