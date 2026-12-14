// Cloud side of the visit centre: one document per visit in `besok`, readable
// and writable by Ola only (firestore.rules).
import { collection, doc, setDoc, deleteDoc, getDocsFromServer } from 'firebase/firestore'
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

export function pushVisit(visit, uid) {
  return withTimeout(setDoc(doc(db, 'besok', visit.id), { ...visit, ownerUid: uid }))
}

export function deleteVisit(id) {
  return withTimeout(deleteDoc(doc(db, 'besok', id)))
}
