'use client'

import Link from 'next/link'
import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Trash2 } from 'lucide-react'
import {
  addStudent,
  deleteStudent,
  importStudents,
  logout,
  renameStudent,
  resetCounts,
  resetWeights,
  updateWeights,
} from '@/app/actions/admin'
import { cn } from '@/lib/utils'

type Row = { id: number; name: string; weight: number; drawCount: number }

const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d

export function AdminPanel({ initial }: { initial: Row[] }) {
  const router = useRouter()
  const [rows, setRows] = useState<Row[]>(initial)
  const [newName, setNewName] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const [bulkOpen, setBulkOpen] = useState(false)
  const [bulkText, setBulkText] = useState('')
  const bulkCount = useMemo(
    () => new Set(bulkText.split(/[\n,，、;；\t]+/).map((n) => n.trim()).filter(Boolean)).size,
    [bulkText],
  )

  const [prevInitial, setPrevInitial] = useState(initial)
  if (prevInitial !== initial) {
    setPrevInitial(initial)
    setRows(initial)
  }

  const total = useMemo(() => rows.reduce((s, r) => s + Math.max(0, r.weight), 0), [rows])
  const dirty = rows.filter((r) => {
    const orig = initial.find((o) => o.id === r.id)
    return orig && orig.weight !== r.weight
  })

  const setWeight = (id: number, weight: number) => {
    if (!Number.isFinite(weight)) return
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, weight: Math.min(1000, Math.max(0, weight)) } : r)))
  }

  const setPercent = (id: number, percent: number) => {
    if (!Number.isFinite(percent)) return
    const p = Math.min(99.99, Math.max(0, percent))
    const others = rows.filter((r) => r.id !== id).reduce((s, r) => s + Math.max(0, r.weight), 0)
    const weight = others > 0 ? (p / (100 - p)) * others : p > 0 ? 1 : 0
    setWeight(id, round(weight, 4))
  }

  const run = (fn: () => Promise<void>, done?: string) =>
    startTransition(async () => {
      try {
        await fn()
        setMessage(done ?? null)
        router.refresh()
      } catch (e) {
        setMessage(e instanceof Error ? e.message : '操作失败')
      }
    })

  return (
    <main className="min-h-dvh bg-background text-foreground">
      <div className="mx-auto flex max-w-3xl flex-col gap-8 px-5 py-10">
        <header className="flex items-center justify-between gap-4">
          <Link
            href="/"
            className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            返回点名
          </Link>
          <h1 className="font-serif text-2xl font-black tracking-[0.3em]">后台</h1>
          <button
            type="button"
            onClick={() => run(logout)}
            className="text-sm text-muted-foreground hover:text-foreground"
          >
            退出
          </button>
        </header>

        <p className="text-sm leading-relaxed text-muted-foreground text-pretty">
          「随机」和「自定」都按下方权重抽取。「随机」会自动停止，「自定」按一次开始滚动，再按一次选中。
          可填写概率（%）或调整权重，默认权重为 1，设为 0 的学生不会被抽中。修改后点击保存。
          点击姓名可直接改名，回车确认。
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={pending || dirty.length === 0}
            onClick={() =>
              run(
                () => updateWeights(dirty.map(({ id, weight }) => ({ id, weight }))),
                '已保存',
              )
            }
            className="h-10 rounded-full bg-foreground px-6 text-sm text-background disabled:opacity-40"
          >
            保存更改{dirty.length > 0 ? `（${dirty.length}）` : ''}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => run(resetWeights, '已恢复均等概率')}
            className="h-10 rounded-full border px-5 text-sm hover:border-foreground disabled:opacity-40"
          >
            全部均等
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => run(resetCounts, '已清零抽中次数')}
            className="h-10 rounded-full border px-5 text-sm hover:border-foreground disabled:opacity-40"
          >
            清零次数
          </button>
          {message && (
            <span role="status" className="text-sm text-muted-foreground">
              {message}
            </span>
          )}
        </div>

        <form
          className="flex gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            const name = newName.trim()
            if (!name) return
            run(async () => {
              await addStudent(name)
              setNewName('')
            }, `已添加 ${name}`)
          }}
        >
          <label htmlFor="new-name" className="sr-only">
            新增学生姓名
          </label>
          <input
            id="new-name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            maxLength={20}
            placeholder="新增学生姓名"
            className="h-10 flex-1 rounded-full border bg-transparent px-5 text-sm outline-none focus:border-foreground"
          />
          <button
            type="submit"
            disabled={pending || !newName.trim()}
            className="h-10 rounded-full border px-5 text-sm hover:border-foreground disabled:opacity-40"
          >
            添加
          </button>
          <button
            type="button"
            aria-expanded={bulkOpen}
            onClick={() => {
              if (!bulkOpen) setBulkText(rows.map((r) => r.name).join('\n'))
              setBulkOpen((o) => !o)
            }}
            className="h-10 rounded-full border px-5 text-sm hover:border-foreground"
          >
            {bulkOpen ? '收起' : '批量编辑'}
          </button>
        </form>

        {bulkOpen && (
          <section className="flex flex-col gap-3 rounded-2xl border p-5" aria-labelledby="bulk-title">
            <div className="flex flex-col gap-1">
              <h2 id="bulk-title" className="font-serif text-lg font-bold">
                批量编辑名单
              </h2>
              <p className="text-xs leading-relaxed text-muted-foreground text-pretty">
                每行一个姓名（也支持逗号、顿号分隔）。「追加」只添加新名字；「替换整个名单」会删除不在列表中的学生，并按此顺序排列，保留名字的概率与次数不变。
              </p>
            </div>
            <label htmlFor="bulk-names" className="sr-only">
              姓名列表
            </label>
            <textarea
              id="bulk-names"
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              rows={10}
              className="w-full resize-y rounded-xl border bg-transparent p-4 font-serif text-base leading-relaxed outline-none focus:border-foreground"
            />
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs text-muted-foreground tabular-nums">
                共 {bulkCount} 人
              </span>
              <div className="flex-1" />
              <button
                type="button"
                disabled={pending || bulkCount === 0}
                onClick={() =>
                  run(async () => {
                    await importStudents(bulkText, false)
                    setBulkOpen(false)
                  }, '已追加新名字')
                }
                className="h-10 rounded-full border px-5 text-sm hover:border-foreground disabled:opacity-40"
              >
                追加
              </button>
              <button
                type="button"
                disabled={pending || bulkCount === 0}
                onClick={() => {
                  if (!confirm(`确定用这 ${bulkCount} 个姓名替换整个名单？不在列表中的学生将被删除。`)) return
                  run(async () => {
                    await importStudents(bulkText, true)
                    setBulkOpen(false)
                  }, '名单已替换')
                }}
                className="h-10 rounded-full bg-foreground px-5 text-sm text-background disabled:opacity-40"
              >
                替换整个名单
              </button>
            </div>
          </section>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">学生名单与抽取概率</caption>
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th scope="col" className="py-3 font-normal">
                  姓名
                </th>
                <th scope="col" className="py-3 font-normal">
                  权重
                </th>
                <th scope="col" className="py-3 font-normal">
                  概率 %
                </th>
                <th scope="col" className="hidden py-3 font-normal sm:table-cell">
                  分布
                </th>
                <th scope="col" className="py-3 text-right font-normal">
                  已抽中
                </th>
                <th scope="col" className="py-3">
                  <span className="sr-only">操作</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const pct = total > 0 ? (Math.max(0, r.weight) / total) * 100 : 0
                const orig = initial.find((o) => o.id === r.id)
                const changed = orig && orig.weight !== r.weight
                return (
                  <tr key={r.id} className="border-b last:border-b-0">
                    <th scope="row" className="py-2 pr-3 text-left font-serif text-base font-medium">
                      <span className="flex items-center gap-2">
                        <input
                          key={`${r.id}-${r.name}`}
                          defaultValue={r.name}
                          maxLength={20}
                          aria-label={`修改 ${r.name} 的姓名`}
                          title="点击修改姓名"
                          disabled={pending}
                          onBlur={(e) => {
                            const next = e.target.value.trim()
                            if (!next) {
                              e.target.value = r.name
                              return
                            }
                            if (next !== r.name) run(() => renameStudent(r.id, next), `已改名为 ${next}`)
                          }}
                          onKeyDown={(e) => {
                            if (e.nativeEvent.isComposing || e.keyCode === 229) return
                            if (e.key === 'Enter') e.currentTarget.blur()
                            if (e.key === 'Escape') {
                              e.currentTarget.value = r.name
                              e.currentTarget.blur()
                            }
                          }}
                          className="h-9 w-28 rounded-md border border-transparent bg-transparent px-2 font-serif text-base font-medium outline-none hover:border-border focus:border-foreground"
                        />
                        {changed && <span className="size-1.5 rounded-full bg-foreground" aria-label="已修改" />}
                      </span>
                    </th>
                    <td className="py-2 pr-3">
                      <input
                        type="number"
                        inputMode="decimal"
                        min={0}
                        max={1000}
                        step={0.1}
                        aria-label={`${r.name} 的权重`}
                        value={round(r.weight, 4)}
                        onChange={(e) => setWeight(r.id, e.target.valueAsNumber)}
                        className="h-9 w-20 rounded-md border bg-transparent px-2 tabular-nums outline-none focus:border-foreground"
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <input
                        key={`${r.id}-${round(pct)}`}
                        type="number"
                        inputMode="decimal"
                        min={0}
                        max={99.99}
                        step={0.1}
                        aria-label={`${r.name} 的抽中概率`}
                        defaultValue={round(pct)}
                        onBlur={(e) => setPercent(r.id, e.target.valueAsNumber)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                            e.currentTarget.blur()
                          }
                        }}
                        className="h-9 w-20 rounded-md border bg-transparent px-2 tabular-nums outline-none focus:border-foreground"
                      />
                    </td>
                    <td className="hidden w-full py-2 pr-3 sm:table-cell">
                      <div className="h-1 w-full min-w-24 rounded-full bg-muted" aria-hidden>
                        <div
                          className={cn('h-1 rounded-full bg-foreground transition-all')}
                          style={{ width: `${Math.min(100, pct * 4)}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-2 text-right tabular-nums text-muted-foreground">{r.drawCount}</td>
                    <td className="py-2 pl-3 text-right">
                      <button
                        type="button"
                        aria-label={`删除 ${r.name}`}
                        disabled={pending}
                        onClick={() => {
                          if (confirm(`确定删除 ${r.name}？`)) run(() => deleteStudent(r.id), `已删除 ${r.name}`)
                        }}
                        className="text-muted-foreground hover:text-foreground disabled:opacity-40"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  )
}
