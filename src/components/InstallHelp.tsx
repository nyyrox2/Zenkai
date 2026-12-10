import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, CircleHelp } from 'lucide-react'
import { HELPER_APK_DOWNLOAD_URL, launchHelperApp } from '../lib/helperClient'

const STEPS = [
  'Android: Download & install Zenkai Helper APK — runs a local bridge on 127.0.0.1:48912 for Chrome, Brave, or any mobile browser',
  'Open Zenkai Helper once so "Bridge Running" turns green',
  'Desktop Chrome/Brave: Download the Extension zip → chrome://extensions → Developer mode → Load unpacked',
  'Return to Zenkai and pick MovieBox, HDHub4u, MoviesDrive, Bollyflix, or RogMovies',
]

/** "?" button that opens a short install checklist. Shown on the player while companion is missing. */
export function InstallHelp() {
  const [open, setOpen] = useState(false)
  return (
    <span className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-label="How to connect Helper APK or extension" aria-expanded={open} className="grid size-7 place-items-center rounded-full border border-white/10  text-white/60 transition hover:text-white active:scale-90">
        <CircleHelp className="size-3.5" />
      </button>
      <AnimatePresence>
        {open && (
          <>
            <button type="button" aria-label="Close" className="fixed inset-0 z-40 cursor-default bg-black/50 sm:bg-transparent" onClick={() => setOpen(false)} />
            <motion.div initial={{ opacity: 0, y: -6, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: 0.96 }} transition={{ duration: 0.15 }} className="fixed inset-x-4 top-[28%] z-50 mx-auto max-w-sm rounded-2xl border border-border bg-background p-4 shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-9 sm:mx-0 sm:w-80">
              <p className="text-sm font-bold">Connect Helper APK or Extension</p>
              <ol className="mt-2.5 space-y-1.5">
                {STEPS.map((s, i) => (
                  <li key={s} className="flex gap-2.5 text-xs leading-snug text-muted">
                    <span className="font-extrabold text-accent">{i + 1}</span> {s}
                  </li>
                ))}
              </ol>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <a href={HELPER_APK_DOWNLOAD_URL} download="ZenkaiHelper.apk" className="text-xs font-bold text-accent">Download Helper APK <ArrowRight className="inline size-3" /></a>
                <button type="button" onClick={() => launchHelperApp()} className="text-xs font-semibold text-foreground/85 underline hover:text-foreground">Launch Helper</button>
                <Link to="/extension" className="text-xs font-semibold text-muted hover:text-foreground">Setup page <ArrowRight className="inline size-3" /></Link>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </span>
  )
}
