// Visits ("besök") are kept on this computer first and sent to the cloud when
// there is a network. Everything here is plain data in, plain data out, so it
// can be tested without a browser.
//
//   state = { visits: { [id]: visit }, dirty: [id], deleted: [id], synced: [id], deletedKoder: [kod] }
//   visit = { id, skola, stad, datum, mallId, mallMd?, klasser: [klass], borttagnaKoder?, kontakt?, epost?, skickad?, uppdaterad }
//   klass = { id, kod, larkod, klass, larare, slut, vag?, slutAv?, larSett?, fore? }
//
// `kod` is what the class types at olabelin.se/klass. `mallMd` is the story
// as it was when the first ending was written, so the class keeps the text
// they heard even if the template is improved later.
//
// `larkod` is the teacher's code: whoever has it may write on the ending.
// `slutAv` says who wrote last ('larare' or nothing), `larSett` is the time of
// the newest teacher version taken in here, and `fore` is the ending as it was
// before the teacher wrote. `vag` is the way the class took (vag.js).

import { nyKod, nyLarkod, arKod } from './kod.js'

export const STORE_KEY = 'vv-besok-v1'

export function emptyState() {
  return { visits: {}, dirty: [], deleted: [], synced: [], deletedKoder: [] }
}

export function newId() {
  const c = globalThis.crypto
  if (c?.randomUUID) return c.randomUUID().replace(/-/g, '').slice(0, 12)
  return Math.random().toString(36).slice(2, 14)
}

export function today(d = new Date()) {
  const p = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** Every code in use, so a new one never collides. */
export function allKoder(state) {
  return Object.values(state?.visits || {}).flatMap(v => [
    ...(v.klasser || []).map(k => k.kod),
    ...(v.borttagnaKoder || []),
  ]).filter(Boolean).concat(state?.deletedKoder || [])
}

export function newKlass(taken = []) {
  return { id: newId(), kod: nyKod(taken), larkod: nyLarkod(), klass: '', larare: '', slut: '' }
}

export function newVisit(mallId = '', taken = []) {
  return { id: newId(), skola: '', stad: '', datum: today(), mallId, klasser: [newKlass(taken)], uppdaterad: 0 }
}

/** Classes without codes, or with one of the first kind (TIGER 42, never given
 *  out to a class), get new ones. Returns the same visit if nothing was missing. */
export function ensureKoder(visit, taken = []) {
  if ((visit.klasser || []).every(k => arKod(k.kod) && k.larkod)) return visit
  const used = [...taken]
  const gamla = []
  const klasser = visit.klasser.map(k => {
    if (arKod(k.kod)) return { ...k, larkod: k.larkod || nyLarkod() }
    if (k.kod) gamla.push(k.kod)
    const kod = nyKod(used)
    used.push(kod)
    return { ...k, kod, larkod: k.larkod || nyLarkod() }
  })
  return { ...visit, klasser, borttagnaKoder: [...(visit.borttagnaKoder || []), ...gamla] }
}

/** Other words for a class. The old code stops working. */
export function bytKod(visit, klassId, taken = []) {
  const old = visit.klasser.find(k => k.id === klassId)
  if (!old) return visit
  return {
    ...visit,
    klasser: visit.klasser.map(k => (k.id === klassId ? { ...k, kod: nyKod(taken) } : k)),
    borttagnaKoder: [...(visit.borttagnaKoder || []), old.kod].filter(Boolean),
  }
}

/** Ola writes: the ending is his again, until a teacher writes next time. */
export function skrivSlut(klass, slut) {
  const { slutAv, ...k } = klass // eslint-disable-line no-unused-vars
  return { ...k, slut }
}

/** Take in what teachers have written since last time.
 *  `larare` = { [klassId]: { slut, av, tid } }. A teacher's new version always
 *  comes in; what was here is kept in `fore`. Same visit back if nothing is new. */
export function taInLarare(visit, larare) {
  let nytt = false
  const klasser = (visit.klasser || []).map(k => {
    const l = larare?.[k.id]
    if (!l || l.av !== 'larare' || !(l.tid > (k.larSett || 0))) return k
    nytt = true
    return { ...k, slut: l.slut, slutAv: 'larare', larSett: l.tid, fore: k.slutAv === 'larare' ? k.fore || '' : k.slut || '' }
  })
  return nytt ? { ...visit, klasser } : visit
}

/** The same for everything on this computer. Nothing is marked as unsent: the
 *  cloud already has it. `larare` = { [visitId]: { [klassId]: ... } }. */
export function taInAllaLarare(state, larare) {
  let visits = state.visits
  for (const [id, l] of Object.entries(larare || {})) {
    if (!visits[id]) continue
    const v = taInLarare(visits[id], l)
    if (v !== visits[id]) visits = { ...visits, [id]: v }
  }
  return visits === state.visits ? state : { ...state, visits }
}

/** Take a class out of a visit, remembering its code so the public copy is removed too. */
export function dropKlass(visit, klassId) {
  const gone = visit.klasser.find(k => k.id === klassId)
  return {
    ...visit,
    klasser: visit.klasser.filter(k => k.id !== klassId),
    borttagnaKoder: gone?.kod ? [...(visit.borttagnaKoder || []), gone.kod] : visit.borttagnaKoder || [],
  }
}

/** What a class reads at olabelin.se/klass, or null while the class has no name. */
export function publicKlass(visit, klass, mallMd) {
  if (!klass.kod || !String(klass.klass || '').trim() || !mallMd) return null
  return {
    kod: klass.kod,
    md: mallMd,
    vars: { klass: klass.klass, larare: klass.larare, skola: visit.skola, stad: visit.stad },
    slut: klass.slut || '',
    datum: visit.datum,
    uppdaterad: visit.uppdaterad || 0,
    ...(klass.vag?.length ? { vag: klass.vag } : {}),
  }
}

const add = (list, id) => (list.includes(id) ? list : [...list, id])
const drop = (list, id) => list.filter(x => x !== id)

/** Save a changed visit: stamped, and marked as not yet sent. */
export function putVisit(state, visit, now = Date.now()) {
  return {
    ...state,
    visits: { ...state.visits, [visit.id]: { ...visit, uppdaterad: now } },
    dirty: add(state.dirty, visit.id),
    deleted: drop(state.deleted, visit.id),
  }
}

/** Remove a visit here, and remember to remove it in the cloud too. */
export function removeVisit(state, id) {
  const visits = { ...state.visits }
  const gone = visits[id]
  delete visits[id]
  const wasSent = state.synced.includes(id)
  const koder = wasSent && gone ? [...(gone.klasser || []).map(k => k.kod), ...(gone.borttagnaKoder || [])].filter(Boolean) : []
  return {
    ...state,
    visits,
    deletedKoder: [...(state.deletedKoder || []), ...koder],
    dirty: drop(state.dirty, id),
    synced: drop(state.synced, id),
    // Never sent: nothing to remove in the cloud.
    deleted: state.synced.includes(id) ? add(state.deleted, id) : state.deleted,
  }
}

/** The cloud has taken this version. A newer local edit stays unsent. */
export function markSent(state, id, uppdaterad) {
  const cur = state.visits[id]
  const same = cur && cur.uppdaterad === uppdaterad
  return { ...state, dirty: same ? drop(state.dirty, id) : state.dirty, synced: add(state.synced, id) }
}

export function markDeleted(state, id) {
  return { ...state, deleted: drop(state.deleted, id) }
}

export function markKodDeleted(state, kod) {
  return { ...state, deletedKoder: drop(state.deletedKoder || [], kod) }
}

/** Take in what the cloud has. The newer version of each visit wins; unsent
 *  local work is never thrown away; a visit that has been in the cloud but is
 *  gone there was removed on another computer. */
export function mergeRemote(state, remote) {
  const visits = { ...state.visits }
  let synced = state.synced
  const seen = new Set()
  for (const r of remote || []) {
    if (!r?.id || state.deleted.includes(r.id)) continue
    seen.add(r.id)
    synced = add(synced, r.id)
    const mine = visits[r.id]
    if (!mine || (r.uppdaterad || 0) > (mine.uppdaterad || 0)) visits[r.id] = r
  }
  let dirty = state.dirty.filter(id => {
    const r = (remote || []).find(x => x.id === id)
    return !r || (visits[id]?.uppdaterad || 0) > (r.uppdaterad || 0)
  })
  for (const id of state.synced) {
    if (!seen.has(id) && !state.dirty.includes(id)) {
      delete visits[id]
      synced = drop(synced, id)
    }
  }
  dirty = dirty.filter(id => visits[id])
  return { ...state, visits, dirty, synced }
}

/** Newest first. */
export function listVisits(state) {
  return Object.values(state.visits).sort((a, b) =>
    String(b.datum).localeCompare(String(a.datum)) || (b.uppdaterad || 0) - (a.uppdaterad || 0))
}

export function visitTitle(v) {
  return [v.skola, v.stad].map(s => String(s || '').trim()).filter(Boolean).join(', ') || 'Besök utan namn'
}

export function wordCount(text) {
  return String(text || '').trim().split(/\s+/).filter(Boolean).length
}

export function loadState(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(STORE_KEY)
    if (!raw) return emptyState()
    const s = JSON.parse(raw)
    return { ...emptyState(), ...s, visits: s.visits || {}, deletedKoder: s.deletedKoder || [] }
  } catch {
    return emptyState()
  }
}

export function saveState(state, storage = globalThis.localStorage) {
  try { storage?.setItem(STORE_KEY, JSON.stringify(state)); return true } catch { return false }
}
