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
