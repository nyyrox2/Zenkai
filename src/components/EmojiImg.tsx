import { useState } from 'react'
import { emojiUrl } from '../lib/emojis'
import { cn } from '../lib/utils'

/** One animated emoji: skeleton until it has loaded, then fades in. Uses async decode + layout containment to prevent scroll lag. */
export function EmojiImg({ kind, id, size = 24, onBad }: { kind: string; id: string; size?: number; onBad?: () => void }) {
  const [st, setSt] = useState<'load' | 'ok' | 'bad'>('load')
  if (st === 'bad') return <span className="text-xs text-muted">:{id}:</span>
  return (
    <span
      className={cn('relative inline-block shrink-0 align-middle', st === 'load' && 'skeleton rounded-lg')}
      style={{ width: size, height: size, contain: 'layout style paint' }}
    >
      <img
        src={emojiUrl(kind, id)}
        alt={`:${id}:`}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        draggable={false}
        referrerPolicy="no-referrer"
        onLoad={() => setSt('ok')}
        onError={() => { setSt('bad'); onBad?.() }}
        className={cn('select-none transition-opacity duration-200 will-change-auto', st === 'ok' ? 'opacity-100' : 'opacity-0')}
      />
    </span>
  )
}
