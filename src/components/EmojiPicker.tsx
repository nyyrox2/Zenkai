import { useEffect, useMemo, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { EmojiImg } from './EmojiImg'
import { loadMemes, NOTO, searchMemes, type MemeEmote } from '../lib/emojis'
import { cn } from '../lib/utils'

const grid = 'grid max-h-64 grid-cols-8 gap-1 overflow-y-auto p-2'
const MEME_TAGS = ['anime', 'pepe', 'gojo', 'anya', 'cat', 'meme', 'crying'] as const

/** Two animated sets: Google Noto (Google) and 7TV (Memes, matching APK). Pauses animations while scrolling to keep 60fps. */
export function EmojiPicker({ onPick, onClose }: { onPick: (token: string) => void; onClose: () => void }) {
  const [tab, setTab] = useState<'noto' | '7tv'>('noto')
  const [q, setQ] = useState('')
  const [activeTag, setActiveTag] = useState<string>('')
  const [memes, setMemes] = useState<MemeEmote[] | null>(null)
  const [remoteMemes, setRemoteMemes] = useState<MemeEmote[] | null>(null)
  const [err, setErr] = useState(false)
  const [bad, setBad] = useState<Set<string>>(new Set())
  const [scrolling, setScrolling] = useState(false)
  const scrollTimer = useRef<number | null>(null)

  const drop = (id: string) => setBad((b) => new Set(b).add(id))

  const handleGridScroll = () => {
    if (!scrolling) setScrolling(true)
    if (scrollTimer.current != null) window.clearTimeout(scrollTimer.current)
    scrollTimer.current = window.setTimeout(() => setScrolling(false), 150)
  }

  useEffect(() => {
    if (tab !== '7tv' || memes) return
    setErr(false)
    loadMemes().then(setMemes).catch(() => setErr(true))
  }, [tab, memes])

  useEffect(() => {
    if (tab !== '7tv') return
    const term = (q.trim() || activeTag).trim()
    if (!term) {
      setRemoteMemes(null)
      return
    }
    const t = window.setTimeout(() => {
      searchMemes(term, 48).then(setRemoteMemes).catch(() => setRemoteMemes(null))
    }, q.trim() ? 250 : 0)
    return () => window.clearTimeout(t)
  }, [tab, q, activeTag])

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => {
      window.removeEventListener('keydown', k)
      if (scrollTimer.current != null) window.clearTimeout(scrollTimer.current)
    }
  }, [onClose])

  const shown = useMemo(() => {
    const source = remoteMemes ?? memes ?? []
    const cleanQ = q.trim().toLowerCase()
    return source.filter((m) => !bad.has(m.id) && (!cleanQ || remoteMemes || m.name.toLowerCase().includes(cleanQ)))
  }, [memes, remoteMemes, q, bad])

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
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search 7TV" aria-label="Search emojis" className="h-8 w-full bg-transparent pl-7 pr-2 text-xs outline-none placeholder:text-muted" />
          </label>
        )}
      </div>
      {tab === '7tv' && (
        <div className="no-scrollbar flex gap-1 overflow-x-auto border-b border-border/60 px-2 py-1.5">
          {MEME_TAGS.map((tag) => {
            const active = activeTag === tag && !q.trim()
            return (
              <button
                key={tag}
                type="button"
                onClick={() => { setQ(''); setActiveTag(active ? '' : tag) }}
                className={cn('shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition', active ? 'bg-accent text-accent-fg' : 'bg-card-2 text-muted hover:text-foreground')}
              >
                {tag}
              </button>
            )
          })}
        </div>
      )}
      {tab === 'noto' ? (
        <div onScroll={handleGridScroll} className={cn(grid, scrolling && '[&_*]:!animate-none [&_*]:!transition-none')}>
          {NOTO.filter((c) => !bad.has(c)).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onPick(`:noto-${c}:`)}
              style={{ contentVisibility: 'auto', containIntrinsicSize: '36px 36px' }}
              className="grid aspect-square place-items-center rounded-lg transition hover:bg-foreground/5 active:scale-90"
            >
              <EmojiImg kind="noto" id={c} size={28} onBad={() => drop(c)} />
            </button>
          ))}
        </div>
      ) : err && !remoteMemes ? (
        <p className="p-4 text-center text-xs text-muted">Couldn’t load memes. <button type="button" onClick={() => { setMemes(null); setErr(false) }} className="underline">Retry</button></p>
      ) : !memes && !remoteMemes ? (
        <div className={grid} aria-label="Loading emojis">
          {Array.from({ length: 24 }).map((_, i) => <span key={i} className="skeleton aspect-square rounded-lg" />)}
        </div>
      ) : shown.length === 0 ? (
        <p className="p-4 text-center text-xs text-muted">No emojis found.</p>
      ) : (
        <div onScroll={handleGridScroll} className={cn(grid, scrolling && '[&_*]:!animate-none [&_*]:!transition-none')}>
          {shown.map((m) => (
            <button
              key={m.id}
              type="button"
              title={m.name}
              onClick={() => onPick(`:7tv-${m.id}:`)}
              style={{ contentVisibility: 'auto', containIntrinsicSize: '36px 36px' }}
              className="grid aspect-square place-items-center rounded-lg transition hover:bg-foreground/5 active:scale-90"
            >
              <EmojiImg kind="7tv" id={m.id} size={28} onBad={() => drop(m.id)} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
