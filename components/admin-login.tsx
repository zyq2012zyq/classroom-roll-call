'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { login } from '@/app/actions/admin'

export function AdminLogin() {
  const [state, action, pending] = useActionState(login, null)

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-6 text-foreground">
      <form action={action} className="flex w-full max-w-xs flex-col gap-4">
        <h1 className="text-center font-serif text-3xl font-black tracking-[0.3em]">后台</h1>
        <label htmlFor="password" className="sr-only">
          管理密码
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          autoFocus
          autoComplete="current-password"
          placeholder="管理密码"
          className="h-12 rounded-full border bg-transparent px-5 text-center outline-none focus:border-foreground"
        />
        <button
          type="submit"
          disabled={pending}
          className="h-12 rounded-full bg-foreground text-sm tracking-[0.3em] text-background disabled:opacity-50"
        >
          {pending ? '验证中' : '进 入'}
        </button>
        {state?.error && (
          <p role="alert" className="text-center text-sm text-muted-foreground">
            {state.error}
          </p>
        )}
        <Link href="/" className="text-center text-xs text-muted-foreground hover:text-foreground">
          返回点名
        </Link>
      </form>
    </main>
  )
}
