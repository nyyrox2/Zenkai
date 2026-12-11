import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase, type CommunityPost, type ReactionMap } from '../lib/supabase'

const DEFAULT_CHAT_WS_URL = 'wss://zenkai-chat-worker.alammahfooz9276.workers.dev'

const PROFILE_CACHE_TTL_MS = 10 * 60_000
const hydratedProfileCache = new Map<string, { at: number; p: RoomProfileMeta }>()

export interface RoomUser {
  id: string
  username?: string | null
  display_name?: string | null
  avatar_url?: string | null
  frame?: string | null
  name_color?: string | null
  equipped_text_effect?: string | null
  level?: number | null
  is_verified?: boolean | null
}

export interface RoomProfileMeta {
  name: string
  handle?: string
  avatar?: string | null
  frame?: string | null
  nameColor?: string | null
  textEffect?: string | null
  level?: number
  isVerified?: boolean
}

interface WorkerRow {
  id: number
  uid: string
  uname?: string | null
  dname?: string | null
  avatar?: string | null
  frame?: string | null
  ncolor?: string | null
  teffect?: string | null
  lvl?: number | null
  verified?: number | boolean | null
  text: string
  media_url?: string | null
  media_type?: string | null
  anime_title?: string | null
  anime_id?: string | null
  anime_image?: string | null
  edited?: number | boolean | null
  reply_to?: number | null
  reply_user?: string | null
  reply_text?: string | null
  ts: number
}

function wsBaseUrl(): string {
  const raw = (import.meta.env.VITE_CHAT_WS_URL as string | undefined) || DEFAULT_CHAT_WS_URL
  return raw.replace(/\/+$/, '').replace(/^https:/, 'wss:').replace(/^http:/, 'ws:')
}

function toCommunityPost(row: WorkerRow, category: string): CommunityPost {
  const display = row.dname || row.uname || 'Otaku'
  const username = row.uname && row.dname !== row.uname ? `${display} (@${row.uname})` : row.uname ? `${display} (@${row.uname})` : display
  return {
    id: String(row.id),
    created_at: new Date(row.ts || Date.now()).toISOString(),
    user_id: row.uid,
    username,
    avatar_url: row.avatar ?? null,
    frame: row.frame ?? null,
    title: row.text.slice(0, 60),
    content: row.text,
    category,
    anime_title: row.anime_title ?? null,
    anime_id: row.anime_id ?? null,
    anime_image: row.anime_image ?? null,
    likes: 0,
    pinned: false,
    edited: Boolean(row.edited),
    reply_to: row.reply_to != null ? String(row.reply_to) : null,
    reply_snap: row.reply_user ? { name: row.reply_user, text: row.reply_text || '' } : null,
  }
}

function toProfileMeta(u: RoomUser): RoomProfileMeta {
  return {
    name: u.display_name || u.username || 'Otaku',
    handle: u.username || undefined,
    avatar: u.avatar_url ?? null,
    frame: u.frame ?? null,
    nameColor: u.name_color ?? null,
    textEffect: u.equipped_text_effect ?? null,
    level: u.level ?? 1,
    isVerified: Boolean(u.is_verified),
  }
}

function rowToProfileMeta(r: WorkerRow): RoomProfileMeta {
  return {
    name: r.dname || r.uname || 'Otaku',
    handle: r.uname || undefined,
    avatar: r.avatar ?? null,
    frame: r.frame ?? null,
    nameColor: r.ncolor ?? null,
    textEffect: r.teffect ?? null,
    level: r.lvl ?? 1,
    isVerified: Boolean(r.verified),
  }
}

function buildReactionMap(
  raw: Record<string, Record<string, string[]>>,
  myUid: string | null,
): ReactionMap {
  const out: ReactionMap = {}
  for (const [msgId, byEmoji] of Object.entries(raw)) {
    const list = Object.entries(byEmoji)
      .filter(([, users]) => users.length > 0)
      .map(([emoji, users]) => ({
        emoji,
        n: users.length,
        mine: Boolean(myUid && users.includes(myUid)),
      }))
    if (list.length > 0) out[msgId] = list
  }
  return out
}

export function useRoom(channelSlug: string, channelId: string, myUid: string | null) {
  const [messages, setMessages] = useState<CommunityPost[]>([])
  const [reacts, setReacts] = useState<ReactionMap>({})
  const [online, setOnline] = useState<RoomUser[]>([])
  const [typingMap, setTypingMap] = useState<Record<string, { user: RoomUser; exp: number }>>({})
  const [roomProfiles, setRoomProfiles] = useState<Record<string, RoomProfileMeta>>({})
  const [loading, setLoading] = useState(true)
  const [connected, setConnected] = useState(false)
  const [, setTick] = useState(0)

  const wsRef = useRef<WebSocket | null>(null)
  const rawReactionsRef = useRef<Record<string, Record<string, string[]>>>({})
  const myUidRef = useRef(myUid)
  myUidRef.current = myUid

  const lastTypeSentRef = useRef(0)
  const idleTimerRef = useRef<number | null>(null)

  useEffect(() => {
    let dead = false
    let retryCount = 0
    let reconnectTimer: number | null = null

    setLoading(true)
    setConnected(false)
    setMessages([])
    setReacts({})
    setOnline([])
    setTypingMap({})
    rawReactionsRef.current = {}

    const connect = async () => {
      if (dead) return
      let token = ''
      try {
        const { data } = await supabase.auth.getSession()
        token = data.session?.access_token || ''
      } catch {
        token = ''
      }
      if (dead) return

      const q = token ? `?t=${encodeURIComponent(token)}` : ''
      const ws = new WebSocket(`${wsBaseUrl()}/ws/${encodeURIComponent(channelSlug)}${q}`)
      wsRef.current = ws

      ws.onopen = () => {
        if (dead) return
        retryCount = 0
        setConnected(true)
      }

      ws.onclose = () => {
        if (dead) return
        setConnected(false)
        setLoading(false)
        const delay = Math.min(1000 * 2 ** retryCount++, 15_000)
        reconnectTimer = window.setTimeout(() => void connect(), delay)
      }

      ws.onmessage = (ev) => {
        if (dead) return
        let m: Record<string, unknown>
        try {
          m = JSON.parse(String(ev.data)) as Record<string, unknown>
        } catch {
          return
        }

        if (m.t === 'init') {
          const hist = (Array.isArray(m.history) ? m.history : []) as WorkerRow[]
          const onl = (Array.isArray(m.online) ? m.online : []) as RoomUser[]
          const rx = (m.reactions && typeof m.reactions === 'object' ? m.reactions : {}) as Record<string, Record<string, string[]>>

          rawReactionsRef.current = rx
          setMessages(hist.map((r) => toCommunityPost(r, channelId)))
          setReacts(buildReactionMap(rx, myUidRef.current))
          setOnline(onl)

          const profs: Record<string, RoomProfileMeta> = {}
          for (const r of hist) {
            if (r.uid) profs[r.uid] = rowToProfileMeta(r)
          }
          for (const u of onl) {
            if (u.id) profs[u.id] = toProfileMeta(u)
          }
          setRoomProfiles((prev) => ({ ...prev, ...profs }))
          setLoading(false)
          return
        }

        if (m.t === 'msg' && m.msg) {
          const row = m.msg as WorkerRow
          const post = toCommunityPost(row, channelId)
          setMessages((prev) => (prev.some((x) => x.id === post.id) ? prev : [...prev, post]))
          if (row.uid) {
            setRoomProfiles((prev) => ({ ...prev, [row.uid]: rowToProfileMeta(row) }))
            setTypingMap((prev) => {
              if (!prev[row.uid]) return prev
              const next = { ...prev }
              delete next[row.uid]
              return next
            })
          }
          return
        }

        if (m.t === 'edit') {
          const id = String(m.id ?? '')
          const text = String(m.text ?? '')
          if (id && text) {
            setMessages((prev) => prev.map((x) => (x.id === id ? { ...x, content: text, edited: true } : x)))
          }
          return
        }

        if (m.t === 'delete') {
          const id = String(m.id ?? '')
          if (id) {
            setMessages((prev) => prev.filter((x) => x.id !== id))
          }
          return
        }

        if (m.t === 'react') {
          const msgId = String(m.msg_id ?? '')
          const uid = String(m.uid ?? '')
          const emoji = String(m.emoji ?? '')
          const added = Boolean(m.added)
          if (!msgId || !uid || !emoji) return

          const raw = rawReactionsRef.current
          raw[msgId] ??= {}
          const list = raw[msgId][emoji] ?? []
          raw[msgId][emoji] = added
            ? list.includes(uid) ? list : [...list, uid]
            : list.filter((x) => x !== uid)
          setReacts(buildReactionMap(raw, myUidRef.current))
          return
        }

        if (m.t === 'join' && m.user) {
          const u = m.user as RoomUser
          if (!u.id) return
          setOnline((prev) => [...prev.filter((x) => x.id !== u.id), u])
          setRoomProfiles((prev) => ({ ...prev, [u.id]: toProfileMeta(u) }))
          return
        }

        if (m.t === 'leave' && m.uid) {
          const uid = String(m.uid)
          setOnline((prev) => prev.filter((x) => x.id !== uid))
          setTypingMap((prev) => {
            if (!prev[uid]) return prev
            const next = { ...prev }
            delete next[uid]
            return next
          })
          return
        }

        if (m.t === 'typing' && m.uid) {
          const uid = String(m.uid)
          if (uid === myUidRef.current) return
          const on = Boolean(m.on)
          const user = (m.user as RoomUser | undefined) || { id: uid }
          setTypingMap((prev) => {
            const next = { ...prev }
            if (on) {
              next[uid] = { user, exp: Date.now() + 5000 }
            } else {
              delete next[uid]
            }
            return next
          })
        }
      }
    }

    void connect()

    const expireIv = window.setInterval(() => setTick((x) => x + 1), 1000)
    return () => {
      dead = true
      if (reconnectTimer != null) window.clearTimeout(reconnectTimer)
      if (idleTimerRef.current != null) window.clearTimeout(idleTimerRef.current)
      window.clearInterval(expireIv)
      wsRef.current?.close()
      wsRef.current = null
    }
  }, [channelSlug, channelId, myUid])

  // Batch-hydrate profile badges/frames/levels once per 10 min for offline or legacy-seeded senders
  useEffect(() => {
    const now = Date.now()
    const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    const missing = [...new Set(messages.map((m) => m.user_id).filter((id): id is string => Boolean(id && uuidRe.test(id))))]
      .filter((id) => {
        const cached = hydratedProfileCache.get(id)
        return !cached || now - cached.at > PROFILE_CACHE_TTL_MS
      })
    if (missing.length === 0) return

    let cancelled = false
    const placeholderNow = Date.now()
    missing.forEach((id) => {
      if (!hydratedProfileCache.has(id)) {
        hydratedProfileCache.set(id, { at: placeholderNow, p: roomProfiles[id] || { name: 'Otaku' } })
      }
    })

    void (async () => {
      try {
        const updates: Record<string, RoomProfileMeta> = {}
        for (let i = 0; i < missing.length; i += 50) {
          const chunk = missing.slice(i, i + 50)
          const { data } = await supabase
            .from('profiles')
            .select('id, username, display_name, avatar_url, frame, equipped_frame, name_color, equipped_text_effect, level, is_verified')
            .in('id', chunk)
          for (const r of (data || []) as Array<Record<string, any>>) {
            const meta: RoomProfileMeta = {
              name: r.display_name || r.username || 'Otaku',
              handle: r.username || undefined,
              avatar: r.avatar_url || null,
              frame: r.frame || r.equipped_frame || null,
              nameColor: r.name_color && r.name_color !== 'default' ? r.name_color : null,
              textEffect: r.equipped_text_effect || 'none',
              level: Number(r.level) || 1,
              isVerified: Boolean(r.is_verified),
            }
            updates[r.id] = meta
            hydratedProfileCache.set(r.id, { at: Date.now(), p: meta })
          }
        }
        if (!cancelled && Object.keys(updates).length > 0) {
          setRoomProfiles((prev) => ({ ...prev, ...updates }))
        }
      } catch {
        // ignore transient network errors
      }
    })()

    return () => {
      cancelled = true
    }
  }, [messages])

  const sendRaw = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current
    if (!ws || ws.readyState !== WebSocket.OPEN) return false
    ws.send(JSON.stringify(payload))
    return true
  }, [])

  const stopTyping = useCallback(() => {
    if (idleTimerRef.current != null) {
      window.clearTimeout(idleTimerRef.current)
      idleTimerRef.current = null
    }
    if (lastTypeSentRef.current !== 0) {
      lastTypeSentRef.current = 0
      sendRaw({ t: 'typing', on: false })
    }
  }, [sendRaw])

  const onType = useCallback(() => {
    const now = Date.now()
    if (now - lastTypeSentRef.current > 3000) {
      lastTypeSentRef.current = now
      sendRaw({ t: 'typing', on: true })
    }
    if (idleTimerRef.current != null) window.clearTimeout(idleTimerRef.current)
    idleTimerRef.current = window.setTimeout(() => {
      lastTypeSentRef.current = 0
      sendRaw({ t: 'typing', on: false })
    }, 3000)
  }, [sendRaw])

  const sendMessage = useCallback(
    (payload: {
      text: string
      reply_to?: string | null
      reply_user?: string | null
      reply_text?: string | null
      anime_title?: string | null
      anime_id?: string | null
      anime_image?: string | null
    }) => {
      stopTyping()
      const replyNum = payload.reply_to ? Number(payload.reply_to) : null
      return sendRaw({
        t: 'msg',
        text: payload.text,
        reply_to: replyNum && Number.isFinite(replyNum) ? replyNum : null,
        reply_user: payload.reply_user ?? null,
        reply_text: payload.reply_text ?? null,
        anime_title: payload.anime_title ?? null,
        anime_id: payload.anime_id ?? null,
        anime_image: payload.anime_image ?? null,
      })
    },
    [sendRaw, stopTyping],
  )

  const editMessage = useCallback(
    (id: string, text: string) => {
      const numId = Number(id)
      if (!Number.isFinite(numId)) return false
      return sendRaw({ t: 'edit', id: numId, text })
    },
    [sendRaw],
  )

  const deleteMessage = useCallback(
    (id: string) => {
      const numId = Number(id)
      if (!Number.isFinite(numId)) return false
      return sendRaw({ t: 'delete', id: numId })
    },
    [sendRaw],
  )

  const toggleReaction = useCallback(
    (msgId: string, emoji: string) => {
      const numId = Number(msgId)
      if (!Number.isFinite(numId)) return false
      return sendRaw({ t: 'react', msg_id: numId, emoji })
    },
    [sendRaw],
  )

  const now = Date.now()
  const typers = Object.values(typingMap)
    .filter((entry) => entry.exp > now && entry.user.id !== myUid)
    .map((entry) => entry.user)

  return {
    messages,
    reacts,
    online,
    typers,
    roomProfiles,
    loading,
    connected,
    sendMessage,
    editMessage,
    deleteMessage,
    toggleReaction,
    onType,
    stopTyping,
  }
}
