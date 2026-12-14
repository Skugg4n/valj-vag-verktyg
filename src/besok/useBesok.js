import { useCallback, useEffect, useRef, useState } from 'react'
import {
  loadState, saveState, putVisit, removeVisit, markSent, markDeleted, markKodDeleted, mergeRemote, publicKlass,
} from './besokStore.js'
import { pullVisits, pushVisit, deleteVisit, deleteKlass } from './besokSync.js'
import { MALLAR } from './mallar.js'

const mallMdFor = visit => visit.mallMd || MALLAR.find(m => m.id === visit.mallId)?.md || ''

// Visits live in this browser first (every change is written to the computer
// at once) and are sent to the cloud a moment later. Without a network the
// work stays here and goes up when the network is back.
export function useBesok(uid) {
  const [state, setState] = useState(loadState)
  const [sync, setSync] = useState('idle') // idle | saving | saved | offline
  const ref = useRef(state)
  const busy = useRef(false)
  const timer = useRef(null)

  const apply = useCallback(fn => {
    const next = fn(ref.current)
    ref.current = next
    saveState(next)
    setState(next)
    return next
  }, [])

  const flush = useCallback(async () => {
    if (!uid || busy.current) return
    const { dirty, deleted, visits, deletedKoder = [] } = ref.current
    if (!dirty.length && !deleted.length && !deletedKoder.length) { setSync(s => (s === 'saving' ? 'saved' : s)); return }
    busy.current = true
    setSync('saving')
    let ok = true
    for (const id of deleted) {
      try { await deleteVisit(id); apply(s => markDeleted(s, id)) } catch { ok = false }
    }
    for (const kod of deletedKoder) {
      try { await deleteKlass(kod); apply(s => markKodDeleted(s, kod)) } catch { ok = false }
    }
    for (const id of dirty) {
      const v = visits[id]
      if (!v) continue
      const md = mallMdFor(v)
      const publics = v.klasser.map(k => publicKlass(v, k, md)).filter(Boolean)
      try { await pushVisit(v, uid, publics); apply(s => markSent(s, id, v.uppdaterad)) } catch { ok = false }
    }
    busy.current = false
    if (!ok) { setSync('offline'); return }
    // Something was typed while we were sending: go again.
    if (ref.current.dirty.length || ref.current.deleted.length) { flush(); return }
    setSync('saved')
  }, [uid, apply])

  const schedule = useCallback(() => {
    clearTimeout(timer.current)
    timer.current = setTimeout(flush, 1200)
  }, [flush])

  // Fetch what the cloud has, then send what is waiting here.
  useEffect(() => {
    if (!uid) return
    let gone = false
    ;(async () => {
      try {
        const remote = await pullVisits()
        if (gone) return
        apply(s => mergeRemote(s, remote))
        flush()
      } catch {
        if (!gone) setSync(ref.current.dirty.length ? 'offline' : 'idle')
      }
    })()
    return () => { gone = true }
  }, [uid, apply, flush])

  // Retry when the network returns, and now and then while something waits.
  useEffect(() => {
    const again = () => flush()
    window.addEventListener('online', again)
    const iv = setInterval(() => { if (ref.current.dirty.length || ref.current.deleted.length) flush() }, 20000)
    return () => { window.removeEventListener('online', again); clearInterval(iv); clearTimeout(timer.current) }
  }, [flush])

  const save = useCallback(visit => { apply(s => putVisit(s, visit)); setSync('saving'); schedule() }, [apply, schedule])
  const remove = useCallback(id => { apply(s => removeVisit(s, id)); schedule() }, [apply, schedule])

  return { state, sync, save, remove, waiting: state.dirty.length + state.deleted.length }
}
