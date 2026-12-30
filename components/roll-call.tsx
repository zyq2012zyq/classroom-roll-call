'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Eye, EyeOff, Maximize, Minimize, SunMoon, Settings } from 'lucide-react'
import { drawStudent } from '@/app/actions/draw'
import { cn } from '@/lib/utils'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

type DrawMode = 'random' | 'custom'
type DrawPhase = 'idle' | 'manual-preview' | 'drawing'

export function RollCall({ names, hasStudents }: { names: string[]; hasStudents: boolean }) {
  const [current, setCurrent] = useState<{ name: string; animate: boolean } | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [phase, setPhase] = useState<DrawPhase>('idle')
  const [mode, setMode] = useState<DrawMode>('random')
  const [hidden, setHidden] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [fullscreenError, setFullscreenError] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const phaseRef = useRef<DrawPhase>('idle')

  const updatePhase = useCallback((next: DrawPhase) => {
    phaseRef.current = next
    setPhase(next)
  }, [])

  useEffect(() => {
    if (phase !== 'manual-preview' || names.length === 0) return

    let index = 0
    const timer = setInterval(() => {
      if (phaseRef.current !== 'manual-preview') return
      index = (index + 1) % names.length
      setPreview(names[index])
    }, 65)
    return () => clearInterval(timer)
  }, [phase, names])

  const draw = useCallback(async () => {
    if (phaseRef.current === 'drawing' || (phaseRef.current === 'idle' && names.length === 0)) return
    setError(null)
    setFullscreenError(false)

    if (mode === 'custom' && phaseRef.current === 'idle') {
      setPreview(names[0])
      updatePhase('manual-preview')
      return
    }

    updatePhase('drawing')
    try {
      const animate = mode === 'random'
      const result = drawStudent().catch(() => ({ error: '抽取失败，请重试' }))
      if (animate) {
        const ticks = 22
        for (let i = 0; i < ticks; i++) {
          setPreview(names[Math.floor(Math.random() * names.length)])
          await sleep(35 + Math.pow(i / ticks, 3) * 240)
        }
      }
      const res = await result
      if ('error' in res) setError(res.error)
      else setCurrent({ name: res.name, animate })
    } finally {
      setPreview(null)
      updatePhase('idle')
    }
  }, [mode, names, updatePhase])

  const selectMode = useCallback((next: DrawMode) => {
    if (next === 'random' && phaseRef.current === 'manual-preview') {
      updatePhase('idle')
      setPreview(null)
    }
    setMode(next)
  }, [updatePhase])

  const toggleTheme = useCallback(() => {
    const root = document.documentElement
    const isDark =
      root.classList.contains('dark') ||
      (!root.classList.contains('light') && window.matchMedia('(prefers-color-scheme: dark)').matches)
    root.classList.toggle('dark', !isDark)
    root.classList.toggle('light', isDark)
  }, [])

  const toggleFullscreen = useCallback(async () => {
    setFullscreenError(false)
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      setFullscreenError(true)
    }
  }, [])

  useEffect(() => {
    const syncFullscreen = () => {
      setFullscreen(Boolean(document.fullscreenElement))
      setFullscreenError(false)
    }
    syncFullscreen()
    document.addEventListener('fullscreenchange', syncFullscreen)
    return () => document.removeEventListener('fullscreenchange', syncFullscreen)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault()
        if (!e.repeat) draw()
      } else if (e.key === 'h' || e.key === 'H') {
        setHidden((v) => !v)
      } else if (e.key === 'm' || e.key === 'M') {
        selectMode(mode === 'random' ? 'custom' : 'random')
      } else if (e.key === 'i' || e.key === 'I') {
        toggleTheme()
      } else if (e.key.toLowerCase() === 'f' && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault()
        toggleFullscreen()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [draw, mode, selectMode, toggleFullscreen, toggleTheme])

  const fullscreenLabel = fullscreen ? '退出全屏' : '进入全屏'
  const alertMessage = fullscreenError ? '无法切换全屏' : error

  return (
    <main className="relative flex min-h-dvh flex-col bg-background text-foreground select-none">
      <h1 className="sr-only">课堂点名</h1>

      <button
        type="button"
        onClick={() => setHidden((v) => !v)}
        aria-label={hidden ? '显示控制按钮' : '隐藏控制按钮'}
        className={cn(
          'absolute top-4 right-4 z-10 flex size-10 items-center justify-center rounded-full text-muted-foreground transition-opacity hover:text-foreground focus-visible:opacity-100',
          hidden ? 'opacity-0 hover:opacity-100' : 'opacity-100',
        )}
      >
        {hidden ? <Eye className="size-5" /> : <EyeOff className="size-5" />}
      </button>

      <section
        className="flex flex-1 items-center justify-center px-6"
        aria-live="polite"
        aria-atomic="true"
        onClick={hidden ? draw : undefined}
      >
        {preview || current ? (
          <p
            aria-hidden={preview !== null}
            className={cn(
              'font-serif font-black leading-none tracking-wider text-center text-balance transition-opacity',
              'text-[clamp(4rem,18vw,16rem)]',
              preview ? 'opacity-40' : 'opacity-100',
              !preview && current?.animate && 'animate-in zoom-in-95 fade-in duration-300',
            )}
          >
            {preview ?? current?.name}
          </p>
        ) : (
          <p className="font-serif text-[clamp(2rem,6vw,4rem)] font-medium tracking-widest text-muted-foreground">
            {names.length > 0 && '按空格开始'}
            {names.length === 0 && (hasStudents ? '没有权重大于 0 的学生' : '名单为空')}
          </p>
        )}
      </section>

      {alertMessage && (
        <p role="alert" className="absolute inset-x-0 top-6 text-center text-sm text-muted-foreground">
          {alertMessage}
        </p>
      )}

      <footer
        className={cn(
          'flex flex-col items-center gap-5 pb-10 transition-opacity duration-300',
          hidden && 'pointer-events-none opacity-0',
        )}
        aria-hidden={hidden}
      >
        <button
          type="button"
          onClick={draw}
          disabled={phase === 'drawing' || (phase === 'idle' && names.length === 0)}
          tabIndex={hidden ? -1 : 0}
          className="h-12 min-w-40 rounded-full bg-foreground px-8 text-sm font-medium tracking-[0.3em] text-background transition-transform active:scale-95 disabled:opacity-50"
        >
          {phase === 'manual-preview' ? '选 中' : phase === 'drawing' ? '抽取中' : '抽 取'}
        </button>

        <div className="flex items-center gap-6 text-sm">
          <div role="radiogroup" aria-label="抽取模式" className="flex items-center rounded-full border p-1">
            {(
              [
                ['random', '随机'],
                ['custom', '自定'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={mode === value}
                tabIndex={hidden ? -1 : 0}
                onClick={() => selectMode(value)}
                className={cn(
                  'rounded-full px-4 py-1.5 transition-colors',
                  mode === value ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            tabIndex={hidden ? -1 : 0}
            aria-label="切换黑白"
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            <SunMoon className="size-5" />
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            tabIndex={hidden ? -1 : 0}
            aria-label={fullscreenLabel}
            aria-keyshortcuts="F"
            title={fullscreenLabel}
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            {fullscreen ? <Minimize className="size-5" /> : <Maximize className="size-5" />}
          </button>
          <Link
            href="/admin"
            tabIndex={hidden ? -1 : 0}
            aria-label="后台管理"
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            <Settings className="size-5" />
          </Link>
        </div>

        <p className="px-4 text-center text-xs tracking-wide text-muted-foreground">
          {mode === 'custom' ? '空格 开始／选中' : '空格 抽取'} · M 切换模式 · H 隐藏按钮 · I 黑白反转 · F 全屏
        </p>
      </footer>
    </main>
  )
}
