// The way a class took through its story: the scenes in order, from the first
// to the ending. It is what the PDF is made of.
import { applyVars } from './storyVars.js'
import { endNodeId } from './klassMall.js'

/** The scenes read, in order, without the cover and without page turns. */
export function vagFrom(trail, here, cover) {
  return [...trail.map(t => t.id), here].filter((id, i, all) => id !== cover && id !== all[i - 1])
}

/** A whole way: starts at the beginning, follows the choices, ends at the ending. */
export function vagOk(mall, vag) {
  if (!mall?.nodes?.length || !Array.isArray(vag) || vag.length < 2) return false
  if (vag[0] !== mall.nodes[0].id || vag[vag.length - 1] !== endNodeId(mall)) return false
  return vag.every((id, i) => {
    const n = mall.nodes.find(x => x.id === id)
    return !!n && (i === vag.length - 1 || n.choices.some(c => c.to === vag[i + 1]))
  })
}

const paras = s => String(s || '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean)

/** "2C" -> "Klass 2C". A class called "Ekorrarna" keeps its name. */
export function klassNamn(klass) {
  const k = String(klass || '').trim()
  return /^\d/.test(k) ? `Klass ${k}` : k
}

const MANADER = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december']
/** "2027-02-16" -> "16 februari 2027" */
export function langtDatum(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/)
  return m ? `${Number(m[3])} ${MANADER[m[2] - 1]} ${m[1]}` : ''
}

/** Everything the PDF says: { titel, av, plats, stycken: [text | '* * *'], slut: [text] }. */
export function vagText({ mall, vag, vars = {}, slut = '', datum = '' }) {
  const stycken = []
  for (const id of vag.slice(0, -1)) {
    mall.nodes.find(n => n.id === id).pages.forEach((page, i) => {
      if (i > 0) stycken.push('* * *')
      stycken.push(...paras(applyVars(page, vars)))
    })
  }
  return {
    titel: applyVars(mall.titel, vars) || 'Er berättelse',
    av: `av ${[klassNamn(vars.klass), 'Ola Belin'].filter(Boolean).join(' & ')}`,
    plats: [vars.skola, vars.stad, langtDatum(datum)].map(s => String(s || '').trim()).filter(Boolean).join(', '),
    stycken,
    slut: paras(slut),
  }
}

/** "Klass 2C - Källskolan Norberg.pdf" */
export function pdfNamn(vars = {}) {
  const plats = [vars.skola, vars.stad].map(s => String(s || '').trim()).filter(Boolean).join(' ')
  return `${[klassNamn(vars.klass) || 'Er berättelse', plats].filter(Boolean).join(' - ').replace(/[\\/:*?"<>|]/g, ' ')}.pdf`
}
