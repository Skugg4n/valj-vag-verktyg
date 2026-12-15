import {
  emptyState, putVisit, removeVisit, markSent, markDeleted, mergeRemote,
  listVisits, visitTitle, wordCount, loadState, saveState, newVisit, today,
} from '../besok/besokStore.js'

const v = (id, extra = {}) => ({ id, skola: 'Skolan', stad: 'Gnesta', datum: '2027-02-10', mallId: 'super', klasser: [], uppdaterad: 0, ...extra })

describe('besokStore', () => {
  test('a saved visit is stamped and waits to be sent', () => {
    const s = putVisit(emptyState(), v('a'), 100)
    expect(s.visits.a.uppdaterad).toBe(100)
    expect(s.dirty).toEqual(['a'])
  })

  test('sent only counts for the version that was sent', () => {
    let s = putVisit(emptyState(), v('a'), 100)
    s = putVisit(s, v('a', { skola: 'Ny' }), 200) // typed while sending
    s = markSent(s, 'a', 100)
    expect(s.dirty).toEqual(['a'])
    s = markSent(s, 'a', 200)
    expect(s.dirty).toEqual([])
    expect(s.synced).toEqual(['a'])
  })

  test('removing a visit that reached the cloud leaves a note to remove it there', () => {
    let s = markSent(putVisit(emptyState(), v('a'), 1), 'a', 1)
    s = removeVisit(s, 'a')
    expect(s.visits.a).toBeUndefined()
    expect(s.deleted).toEqual(['a'])
    expect(markDeleted(s, 'a').deleted).toEqual([])
  })

  test('removing a visit that was never sent leaves nothing behind', () => {
    const s = removeVisit(putVisit(emptyState(), v('a'), 1), 'a')
    expect(s.deleted).toEqual([])
    expect(s.dirty).toEqual([])
  })

  test('merge: newer cloud version wins, unsent local work is kept', () => {
    let s = putVisit(emptyState(), v('a', { skola: 'Lokal' }), 500)
    s = mergeRemote(s, [v('a', { skola: 'Moln', uppdaterad: 300 }), v('b', { uppdaterad: 50 })])
    expect(s.visits.a.skola).toBe('Lokal')
    expect(s.dirty).toEqual(['a'])
    expect(s.visits.b).toBeTruthy()
    s = mergeRemote(s, [v('a', { skola: 'Nyare', uppdaterad: 900 }), v('b', { uppdaterad: 50 })])
    expect(s.visits.a.skola).toBe('Nyare')
    expect(s.dirty).toEqual([])
  })

  test('merge: a visit gone from the cloud is dropped, unless it has unsent work', () => {
    let s = mergeRemote(emptyState(), [v('a', { uppdaterad: 1 }), v('b', { uppdaterad: 1 })])
    s = putVisit(s, v('b', { skola: 'Ändrad' }), 10)
    s = mergeRemote(s, [])
    expect(s.visits.a).toBeUndefined()
    expect(s.visits.b.skola).toBe('Ändrad')
  })

  test('merge: a visit removed here does not come back from the cloud', () => {
    let s = mergeRemote(emptyState(), [v('a', { uppdaterad: 1 })])
    s = removeVisit(s, 'a')
    s = mergeRemote(s, [v('a', { uppdaterad: 1 })])
    expect(s.visits.a).toBeUndefined()
  })

  test('a visit never sent survives an empty cloud', () => {
    let s = putVisit(emptyState(), v('a'), 5)
    s = mergeRemote(s, [])
    expect(s.visits.a).toBeTruthy()
    expect(s.dirty).toEqual(['a'])
  })

  test('list is newest first, titles and word counts', () => {
    let s = putVisit(emptyState(), v('a', { datum: '2027-02-01' }), 1)
    s = putVisit(s, v('b', { datum: '2027-03-01' }), 2)
    expect(listVisits(s).map(x => x.id)).toEqual(['b', 'a'])
    expect(visitTitle(v('a'))).toBe('Skolan, Gnesta')
    expect(visitTitle(v('a', { skola: '', stad: ' ' }))).toBe('Besök utan namn')
    expect(wordCount('  Åsa  flög\niväg ')).toBe(3)
    expect(wordCount('')).toBe(0)
  })

  test('survives the round trip to storage, and broken storage', () => {
    const mem = { data: {}, getItem(k) { return this.data[k] ?? null }, setItem(k, val) { this.data[k] = val } }
    const s = putVisit(emptyState(), v('a', { klasser: [{ id: 'k', klass: '4B', larare: 'Åsa', slut: 'Hålet försvann.' }] }), 7)
    expect(saveState(s, mem)).toBe(true)
    expect(loadState(mem)).toEqual(s)
    expect(loadState({ getItem: () => '{trasig' })).toEqual(emptyState())
  })

  test('a new visit starts today with one empty class', () => {
    const n = newVisit('super')
    expect(n.datum).toBe(today())
    expect(n.klasser).toHaveLength(1)
    expect(n.klasser[0].slut).toBe('')
    expect(today(new Date(2027, 1, 3))).toBe('2027-02-03')
  })
})

import {
  normKod, visaKod, kodOrd, arKod, nyKod, tolkaKod, HUR, VEM, klassUrl, nyLarkod, arLarkod, visaLarkod,
} from '../besok/kod.js'
import {
  newKlass, ensureKoder, bytKod, skrivSlut, taInLarare, taInAllaLarare, dropKlass, publicKlass, allKoder, markKodDeleted,
} from '../besok/besokStore.js'
import { parseRoute } from '../routing.js'

describe('class codes', () => {
  test('however the class types it, it is the same code', () => {
    for (const t of ['Förkyld Älg', ' FÖRKYLD ÄLG ', 'forkyld alg', 'förkyldälg', 'fo\u0308rkyld a\u0308lg']) expect(normKod(t)).toBe('forkyldalg')
    expect(visaKod('forkyldalg')).toBe('FÖRKYLD ÄLG')
    expect(kodOrd('blygtiger')).toEqual(['BLYG', 'TIGER'])
    expect(arKod('blygtiger')).toBe(true)
    expect(arKod('tiger42')).toBe(false)
    expect(klassUrl('Blyg Tiger')).toBe('https://olabelin.se/klass/?kod=blygtiger')
  })

  test('every pair is its own code, and never looks like a teacher code', () => {
    const all = HUR.flatMap(h => VEM.map(v => normKod(h + v)))
    expect(new Set(all).size).toBe(HUR.length * VEM.length)
    expect(all.length).toBeGreaterThan(3000)
    for (const k of all) { expect(k).toMatch(/^[a-z]{5,40}$/); expect(arLarkod(k)).toBe(false) }
  })

  test('slips are forgiven, but a real code is never turned into another', () => {
    expect(tolkaKod('tiger blyg')).toBe('blygtiger')
    expect(tolkaKod('hikande pingvinn')).toBe('hickandepingvin')
    expect(tolkaKod('prickig panda')).toBe('prickigpanda')
    expect(tolkaKod('helt annat')).toBe('heltannat')
    expect(tolkaKod('')).toBe('')
    expect(tolkaKod('7KMP 4XQ2')).toBe('7kmp4xq2')
  })

  test('a new code is valid, never taken, and with fresh words as long as there are any', () => {
    const taken = []
    for (let i = 0; i < 300; i++) {
      const k = nyKod(taken)
      expect(arKod(k)).toBe(true)
      expect(taken).not.toContain(k)
      taken.push(k)
    }
    const first = taken.slice(0, 10).flatMap(kodOrd)
    expect(new Set(first).size).toBe(20)
  })

  test('teacher codes are random and easy to read', () => {
    const many = Array.from({ length: 200 }, nyLarkod)
    expect(new Set(many).size).toBe(200)
    for (const k of many) expect(arLarkod(k)).toBe(true)
    expect(visaLarkod('7kmp4xq2')).toBe('7KMP 4XQ2')
  })

  test('classes get the codes they lack, the first kind of code is replaced', () => {
    const visit = v('a', { klasser: [
      { id: '1', kod: 'blygtiger', larkod: '7kmp4xq2', klass: '2A', larare: '', slut: '' },
      { id: '2', klass: '2B', larare: '', slut: '' },
      { id: '3', kod: 'panda12', klass: '2C', larare: '', slut: 'Slut.' },
    ] })
    const fixed = ensureKoder(visit, ['blygtiger'])
    expect(fixed.klasser[0]).toEqual(visit.klasser[0])
    for (const k of fixed.klasser) { expect(arKod(k.kod)).toBe(true); expect(arLarkod(k.larkod)).toBe(true) }
    expect(fixed.klasser[2].slut).toBe('Slut.')
    expect(fixed.borttagnaKoder).toEqual(['panda12'])
    expect(ensureKoder(fixed)).toBe(fixed)
    const n = newKlass()
    expect(arKod(n.kod) && arLarkod(n.larkod)).toBe(true)
  })

  test('other words for a class: the old code goes, the teacher keeps theirs', () => {
    const visit = v('a', { klasser: [{ id: '1', kod: 'blygtiger', larkod: '7kmp4xq2', klass: '2A', larare: '', slut: 'x' }] })
    const ny = bytKod(visit, '1', ['blygtiger'])
    expect(ny.klasser[0].kod).not.toBe('blygtiger')
    expect(ny.klasser[0].larkod).toBe('7kmp4xq2')
    expect(ny.borttagnaKoder).toEqual(['blygtiger'])
  })

  test('a removed class leaves its code behind so the public copy goes too', () => {
    const visit = v('a', { klasser: [{ id: '1', kod: 'panda12', klass: '2A', larare: '', slut: '' }] })
    const after = dropKlass(visit, '1')
    expect(after.klasser).toEqual([])
    expect(after.borttagnaKoder).toEqual(['panda12'])
    expect(allKoder({ visits: { a: after } })).toContain('panda12')
  })

  test('a removed visit that reached the cloud takes its public copies with it', () => {
    const visit = v('a', { klasser: [{ id: '1', kod: 'panda12', klass: '2A', larare: '', slut: '' }], borttagnaKoder: ['katt33'] })
    let s = markSent(putVisit(emptyState(), visit, 1), 'a', 1)
    s = removeVisit(s, 'a')
    expect(s.deletedKoder.sort()).toEqual(['katt33', 'panda12'])
    expect(markKodDeleted(s, 'katt33').deletedKoder).toEqual(['panda12'])
  })

  test('only a named class is published, and never the teacher code', () => {
    const visit = v('a', { uppdaterad: 9 })
    expect(publicKlass(visit, { id: '1', kod: 'panda12', klass: ' ', larare: '', slut: '' }, 'md')).toBeNull()
    expect(publicKlass(visit, { id: '1', kod: 'panda12', larkod: '7kmp4xq2', klass: '4B', larare: 'Åsa', slut: 'Slut.', vag: ['300', '320'] }, '#300 X')).toEqual({
      kod: 'panda12', md: '#300 X', slut: 'Slut.', datum: '2027-02-10', uppdaterad: 9, vag: ['300', '320'],
      vars: { klass: '4B', larare: 'Åsa', skola: 'Skolan', stad: 'Gnesta' },
    })
  })

  test('routes', () => {
    expect(parseRoute('/klass')).toEqual({ name: 'klass', kod: '' })
    expect(parseRoute('/klass/blygtiger')).toEqual({ name: 'klass', kod: 'blygtiger' })
    expect(parseRoute('/klass/', 'verkstaden.olabelin.se')).toEqual({ name: 'klass', kod: '' })
  })
})

describe('the teacher writes on', () => {
  const visit = v('a', { uppdaterad: 5, klasser: [{ id: '1', kod: 'x', klass: '4B', larare: '', slut: 'Vårt slut.' }] })
  const skrev = (slut, tid) => ({ 1: { slut, av: 'larare', tid } })

  test('a new version comes in once, and the ending from the visit is kept', () => {
    let a = taInLarare(visit, skrev('Längre slut.', 100))
    expect(a.klasser[0]).toMatchObject({ slut: 'Längre slut.', fore: 'Vårt slut.', slutAv: 'larare', larSett: 100 })
    expect(taInLarare(a, skrev('Längre slut.', 100))).toBe(a)
    a = taInLarare(a, skrev('Ännu längre.', 200))
    expect(a.klasser[0]).toMatchObject({ slut: 'Ännu längre.', fore: 'Vårt slut.' })
  })

  test('Ola writes after the teacher: his text stays until the teacher writes again', () => {
    let a = taInLarare(visit, skrev('Längre slut.', 100))
    a = { ...a, klasser: [skrivSlut(a.klasser[0], 'Olas nya.')] }
    expect(taInLarare(a, skrev('Längre slut.', 100))).toBe(a)
    const b = taInLarare(a, skrev('Lärarens nya.', 300))
    expect(b.klasser[0]).toMatchObject({ slut: 'Lärarens nya.', fore: 'Olas nya.' })
  })

  test("Ola's own copy in the cloud is not a teacher's version", () => {
    expect(taInLarare(visit, { 1: { slut: 'x', av: 'ola', tid: 900 } })).toBe(visit)
    expect(taInLarare(visit, {})).toBe(visit)
  })

  test('taken in for all visits without marking anything as unsent', () => {
    const s = { ...emptyState(), visits: { a: visit }, synced: ['a'] }
    const n = taInAllaLarare(s, { a: skrev('Ny.', 1), borta: skrev('?', 1) })
    expect(n.visits.a.klasser[0].slut).toBe('Ny.')
    expect(n.dirty).toEqual([])
    expect(taInAllaLarare(n, { a: skrev('Ny.', 1) })).toBe(n)
  })
})
