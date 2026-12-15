// Cloud side of the visit centre (firestore.rules says who may do what):
//   besok/{id}         the visit, Ola only
//   klass/{kod}        what the class reads, anyone with the code
//   larare/{larkod}    the ending as the teacher may change it, anyone with the teacher's code
//   klassnyckel/{kod}  which teacher's code belongs to a class, Ola only
import { collection, doc, deleteDoc, getDoc, getDocsFromServer, runTransaction, serverTimestamp, writeBatch } from 'firebase/firestore'
import { db } from '../firebase.js'
import { publicKlass, taInLarare } from './besokStore.js'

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

const tid = t => (t?.toMillis ? t.toMillis() : 0)

/** Every ending teachers can reach: { [visitId]: { [klassId]: { slut, av, tid } } } */
export async function pullLarare() {
  const snap = await withTimeout(getDocsFromServer(collection(db, 'larare')))
  const out = {}
  for (const d of snap.docs) {
    const l = d.data()
    ;(out[l.besokId] ||= {})[l.klassId] = { slut: l.slut, av: l.av, tid: tid(l.slutTid) }
  }
  return out
}

// What has to go when a class code goes. Reads first, then returns the writes.
async function slapp(tx, kod, behall = new Set()) {
  const nyckel = await tx.get(doc(db, 'klassnyckel', kod))
  const larkod = nyckel.exists() ? nyckel.data().larkod : ''
  return () => {
    tx.delete(doc(db, 'klass', kod))
    tx.delete(doc(db, 'klassnyckel', kod))
    if (larkod && !behall.has(larkod)) tx.delete(doc(db, 'larare', larkod))
  }
}

// One step, all or nothing: the visit, each named class's public copy, the
// teacher's copy of the ending, and the removal of classes taken out. If a
// teacher has written since we last looked, their text is kept and returned.
export function pushVisit(visitIn, uid, mallMd) {
  const visit = JSON.parse(JSON.stringify(visitIn)) // the cloud refuses `undefined`
  return withTimeout(runTransaction(db, async tx => {
    const med = visit.klasser.filter(k => k.larkod)
    const snaps = await Promise.all(med.map(k => tx.get(doc(db, 'larare', k.larkod))))
    const finns = {}
    const larare = {}
    snaps.forEach((s, i) => {
      if (!s.exists()) return
      const l = s.data()
      finns[med[i].id] = l
      larare[med[i].id] = { slut: l.slut, av: l.av, tid: tid(l.slutTid) }
    })
    const ny = taInLarare(visit, larare)
    const kvar = new Set(ny.klasser.map(k => k.kod))
    const behall = new Set(ny.klasser.map(k => k.larkod).filter(Boolean))
    const bort = await Promise.all((ny.borttagnaKoder || []).filter(k => !kvar.has(k)).map(k => slapp(tx, k, behall)))

    tx.set(doc(db, 'besok', ny.id), { ...ny, ownerUid: uid })
    for (const k of ny.klasser) {
      const p = publicKlass(ny, k, mallMd)
      if (!p) continue
      tx.set(doc(db, 'klass', k.kod), { ...p, ownerUid: uid })
      if (!k.larkod) continue
      tx.set(doc(db, 'klassnyckel', k.kod), { larkod: k.larkod })
      const l = finns[k.id]
      const ref = doc(db, 'larare', k.larkod)
      if (!l || l.slut !== p.slut) {
        tx.set(ref, { kod: k.kod, besokId: ny.id, klassId: k.id, slut: p.slut, grund: p.slut, av: 'ola', slutTid: serverTimestamp() })
      } else if (l.kod !== k.kod) tx.update(ref, { kod: k.kod })
    }
    bort.forEach(f => f())
    return larare
  }))
}

export function deleteKlass(kod) {
  return withTimeout(runTransaction(db, async tx => { (await slapp(tx, kod))() }))
}

/** For the class's own page: the story behind a code, or null. No login needed. */
export async function fetchKlass(kod) {
  const snap = await withTimeout(getDoc(doc(db, 'klass', kod)))
  return snap.exists() ? snap.data() : null
}

/** For the teacher's page: the story and the ending behind a teacher's code, or null. */
export async function fetchLarare(larkod) {
  const snap = await withTimeout(getDoc(doc(db, 'larare', larkod)))
  if (!snap.exists()) return null
  const l = snap.data()
  const klass = await fetchKlass(l.kod)
  return klass ? { ...klass, kod: l.kod, slut: l.slut, grund: l.grund || '' } : null
}

/** The teacher's ending: in the teacher's copy and in what the class reads. */
export function sparaLarare(larkod, kod, slut) {
  const batch = writeBatch(db)
  batch.update(doc(db, 'larare', larkod), { slut, av: 'larare', slutTid: serverTimestamp() })
  batch.update(doc(db, 'klass', kod), { slut })
  return withTimeout(batch.commit())
}

export function deleteVisit(id) {
  return withTimeout(deleteDoc(doc(db, 'besok', id)))
}
