// Cloud side of the visit centre: one document per visit in `besok`, readable
// and writable by Ola only (firestore.rules).
import { collection, doc, deleteDoc, getDoc, getDocsFromServer, writeBatch } from 'firebase/firestore'
import { db } from '../firebase.js'

const TIMEOUT = 8000

// Without a network a Firestore write neither succeeds nor fails, it waits.
// Give up after a while so the visit stays marked as unsent and is retried.
function withTimeout(promise) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), TIMEOUT)),
  ])
}

export async function pullVisits() {
  // From the server only: an offline answer from the cache would look like
  // "there are no visits" and must never be mistaken for that.
  const snap = await withTimeout(getDocsFromServer(collection(db, 'besok')))
  return snap.docs.map(d => ({ ...d.data(), id: d.id }))
}

// One step: the visit, each named class's public copy (`klass/{kod}`, what
// the class reads with its code), and the copies of classes taken out.
export function pushVisit(visit, uid, publics = []) {
  const batch = writeBatch(db)
  batch.set(doc(db, 'besok', visit.id), { ...visit, ownerUid: uid })
  for (const p of publics) batch.set(doc(db, 'klass', p.kod), { ...p, ownerUid: uid })
  const live = new Set(publics.map(p => p.kod))
  for (const kod of visit.borttagnaKoder || []) if (!live.has(kod)) batch.delete(doc(db, 'klass', kod))
  return withTimeout(batch.commit())
}

export function deleteKlass(kod) {
  return withTimeout(deleteDoc(doc(db, 'klass', kod)))
}

/** For the class's own page: the story behind a code, or null. No login needed. */
export async function fetchKlass(kod) {
  const snap = await withTimeout(getDoc(doc(db, 'klass', kod)))
  return snap.exists() ? snap.data() : null
}

export function deleteVisit(id) {
  return withTimeout(deleteDoc(doc(db, 'besok', id)))
}
