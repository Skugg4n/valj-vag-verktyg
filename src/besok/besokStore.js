// Visits ("besök") are kept on this computer first and sent to the cloud when
// there is a network. Everything here is plain data in, plain data out, so it
// can be tested without a browser.
//
//   state = { visits: { [id]: visit }, dirty: [id], deleted: [id], synced: [id] }
//   visit = { id, skola, stad, datum, mallId, klasser: [klass], uppdaterad }
//   klass = { id, klass, larare, slut }

export const STORE_KEY = 'vv-besok-v1'

export function emptyState() {
  return { visits: {}, dirty: [], deleted: [], synced: [] }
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

export function newKlass() {
  return { id: newId(), klass: '', larare: '', slut: '' }
}

export function newVisit(mallId = '') {
  return { id: newId(), skola: '', stad: '', datum: today(), mallId, klasser: [newKlass()], uppdaterad: 0 }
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
  delete visits[id]
  return {
    ...state,
    visits,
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
    return { ...emptyState(), ...s, visits: s.visits || {} }
  } catch {
    return emptyState()
  }
}

export function saveState(state, storage = globalThis.localStorage) {
  try { storage?.setItem(STORE_KEY, JSON.stringify(state)); return true } catch { return false }
}
