import { useEffect, useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { EmojiImg } from './EmojiImg'
import { loadMemes, NOTO, type MemeEmote } from '../lib/emojis'
import { cn } from '../lib/utils'

const grid = 'grid max-h-64 grid-cols-8 gap-1 overflow-y-auto p-2'

/** Two animated sets: Google Noto (Google) and 7TV global (memes). Tiles that fail to load drop out of the grid. */
export function EmojiPicker({ onPick, onClose }: { onPick: (token: string) => void; onClose: () => void }) {
  const [tab, setTab] = useState<'noto' | '7tv'>('noto')
  const [q, setQ] = useState('')
  const [memes, setMemes] = useState<MemeEmote[] | null>(null)
  const [err, setErr] = useState(false)
  const [bad, setBad] = useState<Set<string>>(new Set())
  const drop = (id: string) => setBad((b) => new Set(b).add(id))

  useEffect(() => {
    if (tab !== '7tv' || memes) return
    setErr(false)
    loadMemes().then(setMemes).catch(() => setErr(true))
  }, [tab, memes])
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])

  const shown = useMemo(() => (memes ?? []).filter((m) => !bad.has(m.id) && m.name.toLowerCase().includes(q.trim().toLowerCase())), [memes, q, bad])
  const tabBtn = (id: 'noto' | '7tv', label: string) => (
    <button type="button" onClick={() => setTab(id)} className={cn('px-3 py-1.5 text-xs font-semibold transition', tab === id ? 'text-accent' : 'text-muted hover:text-foreground')}>{label}</button>
  )

  return (
    <div className="absolute bottom-full left-0 z-20 mb-2 w-[min(23rem,100%)] overflow-hidden rounded-2xl border border-border bg-card shadow-xl" onPointerDown={(e) => e.stopPropagation()}>
      <div className="flex items-center gap-1 border-b border-border px-1">
        {tabBtn('noto', 'Google')}
        {tabBtn('7tv', 'Memes')}
        {tab === '7tv' && (
          <label className="relative ml-auto flex min-w-0 flex-1 items-center">
            <Search className="pointer-events-none absolute left-2 size-3.5 text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search emojis" className="h-8 w-full bg-transparent pl-7 pr-2 text-xs outline-none placeholder:text-muted" />
          </label>
        )}
      </div>
      {tab === 'noto' ? (
        <div className={grid}>
          {NOTO.filter((c) => !bad.has(c)).map((c) => (
            <button key={c} type="button" onClick={() => onPick(`:noto-${c}:`)} className="grid aspect-square place-items-center rounded-lg transition hover:bg-foreground/5 active:scale-90">
              <EmojiImg kind="noto" id={c} size={30} onBad={() => drop(c)} />
            </button>
          ))}
        </div>
      ) : err ? (
        <p className="p-4 text-center text-xs text-muted">Couldn’t load memes. <button type="button" onClick={() => { setMemes(null); setErr(false) }} className="underline">Retry</button></p>
      ) : !memes ? (
        <div className={grid} aria-label="Loading emojis">
          {Array.from({ length: 24 }).map((_, i) => <span key={i} className="skeleton aspect-square rounded-lg" />)}
        </div>
      ) : shown.length === 0 ? (
        <p className="p-4 text-center text-xs text-muted">No emojis found.</p>
      ) : (
        <div className={grid}>
          {shown.map((m) => (
            <button key={m.id} type="button" title={m.name} onClick={() => onPick(`:7tv-${m.id}:`)} className="grid aspect-square place-items-center rounded-lg transition hover:bg-foreground/5 active:scale-90">
              <EmojiImg kind="7tv" id={m.id} size={30} onBad={() => drop(m.id)} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
