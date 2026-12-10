import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { EMO, emojiUrl } from '../lib/emojis'

export type ChatInputHandle = { focus: () => void; insert: (token: string) => void; selected: () => string }

const node = (kind: string, id: string) => {
  const i = document.createElement('img')
  i.dataset.code = `:${kind}-${id}:`
  i.src = emojiUrl(kind, id)
  i.draggable = false
  i.contentEditable = 'false'
  i.referrerPolicy = 'no-referrer'
  i.className = 'zk-emo skeleton'
  i.onload = () => i.classList.remove('skeleton')
  return i
}

const ser = (n: Node): string => {
  let s = ''
  n.childNodes.forEach((c) => {
    if (c.nodeType === 3) s += c.textContent ?? ''
    else if (c instanceof HTMLImageElement) s += c.dataset.code ?? ''
    else if (c.nodeName === 'BR') s += '\n'
    else s += (s && !s.endsWith('\n') ? '\n' : '') + ser(c)
  })
  return s
}

const build = (v: string): Node[] => {
  const out: Node[] = []
  let last = 0
  for (const m of v.matchAll(EMO)) {
    const at = m.index ?? 0
    if (at > last) out.push(document.createTextNode(v.slice(last, at)))
    out.push(node(m[1], m[2]))
    last = at + m[0].length
  }
  if (last < v.length) out.push(document.createTextNode(v.slice(last)))
  return out
}

/** Text box that shows emojis as pictures while typing; its value is plain text with ":noto-…:" / ":7tv-…:" tokens. */
export const ChatInput = forwardRef<ChatInputHandle, { value: string; onChange: (v: string) => void; onEnter: () => void; max: number; placeholder: string; label: string }>(
  function ChatInput({ value, onChange, onEnter, max, placeholder, label }, ref) {
    const el = useRef<HTMLDivElement>(null)
    const cur = useRef('')

    const end = () => {
      const r = document.createRange()
      r.selectNodeContents(el.current!)
      r.collapse(false)
      const s = window.getSelection()
      s?.removeAllRanges()
      s?.addRange(r)
    }
    const sync = () => {
      const v = ser(el.current!)
      if (v.length > max) { el.current!.replaceChildren(...build(cur.current)); end(); return }
      if (!v.trim() && v) el.current!.replaceChildren()
      cur.current = v
      onChange(v)
    }

    useEffect(() => {
      if (value === cur.current || !el.current) return
      cur.current = value
      el.current.replaceChildren(...build(value))
      if (document.activeElement === el.current) end()
    }, [value])

    useImperativeHandle(ref, () => ({
      focus: () => { el.current?.focus(); end() },
      insert: (token) => {
        const box = el.current
        if (!box || cur.current.length + token.length > max) return
        box.focus()
        const s = window.getSelection()
        const inside = s?.rangeCount && box.contains(s.getRangeAt(0).commonAncestorContainer)
        if (!inside) end()
        const r = window.getSelection()!.getRangeAt(0)
        r.deleteContents()
        const m = [...token.matchAll(EMO)][0]
        const img = node(m[1], m[2])
        r.insertNode(img)
        r.setStartAfter(img)
        r.collapse(true)
        s?.removeAllRanges()
        s?.addRange(r)
        sync()
      },
      selected: () => window.getSelection()?.toString() ?? '',
    }))

    return (
      <div
        ref={el}
        role="textbox"
        aria-multiline="true"
        aria-label={label}
        data-ph={placeholder}
        contentEditable
        suppressContentEditableWarning
        spellCheck
        enterKeyHint="send"
        onInput={sync}
        onPaste={(e) => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')) }}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
          e.preventDefault()
          if (e.shiftKey) document.execCommand('insertText', false, '\n')
          else onEnter()
        }}
        className="zk-input max-h-32 min-h-9 flex-1 self-center overflow-y-auto whitespace-pre-wrap break-words bg-transparent py-1.5 text-[0.95rem] leading-snug text-foreground outline-none"
      />
    )
  },
)
