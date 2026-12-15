import { readFileSync } from 'fs'
import { parseKlassMall } from '../besok/klassMall.js'
import { vagFrom, vagOk, vagText, klassNamn, langtDatum, pdfNamn } from '../besok/vag.js'
import { skolMejl } from '../besok/skolMejl.js'

const mall = parseKlassMall(readFileSync('src/besok/mallar/kom-nu.md', 'utf-8'))
const VAG = ['300', '304', '308', '312', '316', '320']

test('the way: scenes in order, no cover, no page turns', () => {
  const trail = [{ id: 'omslag' }, { id: '300', page: 0 }, { id: '300', page: 1 }, { id: '304', page: 0 }]
  expect(vagFrom(trail, '308', 'omslag')).toEqual(['300', '304', '308'])
})

test('only a whole way along the choices counts', () => {
  expect(vagOk(mall, VAG)).toBe(true)
  expect(vagOk(mall, ['320'])).toBe(false)
  expect(vagOk(mall, ['300', '320'])).toBe(false)
  expect(vagOk(mall, VAG.slice(0, -1))).toBe(false)
  expect(vagOk(mall, undefined)).toBe(false)
})

test('the text of the PDF', () => {
  const t = vagText({ mall, vag: VAG, vars: { klass: '2C', larare: 'Åsa', skola: 'Källskolan', stad: 'Norberg' }, slut: 'Ett.\n\nTvå.', datum: '2027-02-16' })
  expect(t.titel).toBe('Kom nu!')
  expect(t.av).toBe('av Klass 2C & Ola Belin')
  expect(t.plats).toBe('Källskolan, Norberg, 16 februari 2027')
  expect(t.slut).toEqual(['Ett.', 'Två.'])
  expect(t.stycken[0]).toBe('Åsa skrev på tavlan.')
  expect(t.stycken.filter(s => s === '* * *').length).toBeGreaterThan(3)
  expect(t.stycken.join(' ')).not.toMatch(/\{\{|→|\|\|\|/)
})

test('names', () => {
  expect(klassNamn('2C')).toBe('Klass 2C')
  expect(klassNamn('Ekorrarna')).toBe('Ekorrarna')
  expect(langtDatum('2027-03-03')).toBe('3 mars 2027')
  expect(langtDatum('')).toBe('')
  expect(pdfNamn({ klass: '2C', skola: 'Källskolan', stad: 'Norberg' })).toBe('Klass 2C - Källskolan Norberg.pdf')
})

test('the mail: words for the pupils, links for the teachers, unnamed classes left out', () => {
  const visit = {
    skola: 'Källskolan', stad: 'Norberg', datum: '2027-02-16', kontakt: 'Emma Ek',
    klasser: [
      { klass: '2C', larare: 'Åsa', kod: 'forkyldalg', larkod: '7kmp4xq2', slut: '' },
      { klass: '2D', larare: '', kod: 'blygtiger', larkod: '8kmp4xq2', slut: '' },
      { klass: '', larare: '', kod: 'argpanda', larkod: '9kmp4xq2', slut: '' },
    ],
  }
  const { amne, text } = skolMejl(visit)
  expect(amne).toBe('Klassernas berättelser från författarbesöket 16 februari 2027')
  expect(text).toMatch(/^Hej Emma!/)
  expect(text).toContain('Klass 2C: FÖRKYLD ÄLG')
  expect(text).toContain('Klass 2C (Åsa): https://olabelin.se/klass/?kod=7kmp4xq2')
  expect(text).toContain('Klass 2D: https://olabelin.se/klass/?kod=8kmp4xq2')
  expect(text).not.toContain('9kmp4xq2')
  expect(text).not.toMatch(/\u2014|undefined/)
  expect(skolMejl({ ...visit, klasser: visit.klasser.slice(0, 1) }).amne).toMatch(/^Klassens berättelse från/)
})
