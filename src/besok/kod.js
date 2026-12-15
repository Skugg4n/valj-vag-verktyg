// Class codes: a surprising pair of words, "HICKANDE PINGVIN". Said out loud
// in a classroom, remembered on the way home, typed by a seven-year-old. Not
// a secret, only hard to hit by mistake.
//
// The teacher's code is the secret one: it lets a teacher go on writing the
// ending. Eight signs that are never misread, always starting with a digit.
//
// Never remove or change a word here: codes that are out there are shown by
// looking their words up in these lists. Adding is fine. Every thing is an
// "en" word so that the pair is always right ("blyg tiger", never "blyg troll").
// Nothing that can be read as a comment on a child or a teacher.

export const HUR = [
  'arg', 'blyg', 'busig', 'dansande', 'elektrisk', 'envis', 'flygande', 'fnissig', 'frusen', 'förkyld',
  'förvånad', 'försvunnen', 'glad', 'glittrig', 'gungande', 'hemlig', 'hickande', 'hoppande', 'hungrig', 'jonglerande',
  'kittlig', 'knasig', 'lurig', 'magisk', 'modig', 'mystisk', 'nybadad', 'nyfiken', 'nysande', 'osynlig',
  'pirrig', 'prickig', 'randig', 'rullande', 'rutig', 'sjungande', 'skrattande', 'skäggig', 'smygande', 'snabb',
  'snarkande', 'snurrig', 'stark', 'stickad', 'sömnig', 'uppblåsbar', 'vild', 'vilsen', 'vimsig', 'ylande',
]

export const VEM = [
  'anka', 'ballong', 'banan', 'björn', 'brödrost', 'bulle', 'bäver', 'cykel', 'dammsugare', 'delfin',
  'dinosaurie', 'drake', 'ekorre', 'elefant', 'flodhäst', 'fluga', 'giraff', 'groda', 'haj', 'hamster',
  'hatt', 'hund', 'igelkott', 'kaktus', 'kamel', 'kanin', 'katt', 'koala', 'krabba', 'krokodil',
  'kudde', 'lama', 'lampa', 'moped', 'mullvad', 'myra', 'ninja', 'ost', 'panda', 'pannkaka',
  'papegoja', 'pingvin', 'pirat', 'pizza', 'potatis', 'raket', 'riddare', 'robot', 'räv', 'snigel',
  'soffa', 'spindel', 'strumpa', 'svan', 'tandborste', 'tiger', 'toffel', 'tomat', 'traktor', 'tårta',
  'uggla', 'val', 'vante', 'varg', 'vulkan', 'zebra', 'älg',
]

/** What is typed, however it is typed: "Förkyld Älg", "FORKYLD ALG " -> "forkyldalg". */
export function normKod(input) {
  return String(input || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '')
}

const PAR = new Map()
for (const h of HUR) for (const v of VEM) PAR.set(normKod(h + v), [h, v])

/** The words of a class code, as they are shown: ["FÖRKYLD", "ÄLG"]. */
export function kodOrd(kod) {
  const par = PAR.get(normKod(kod))
  return par ? par.map(w => w.toUpperCase()) : [String(kod || '').toUpperCase()]
}

/** "forkyldalg" -> "FÖRKYLD ÄLG" */
export function visaKod(kod) {
  return kodOrd(kod).join(' ')
}

export function arKod(kod) {
  return PAR.has(kod)
}

/** A class code nobody in `taken` has. Fresh words first: two classes at the
 *  same school should not both be a penguin. */
export function nyKod(taken = [], rnd = Math.random) {
  const used = new Set(taken)
  const words = new Set(taken.flatMap(k => PAR.get(k) || []))
  const free = [...PAR.keys()].filter(k => !used.has(k))
  if (!free.length) throw new Error('Slut på koder')
  const fresh = free.filter(k => !PAR.get(k).some(w => words.has(w)))
  const from = fresh.length ? fresh : free
  return from[Math.floor(rnd() * from.length)]
}

function avstand(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    row = next
  }
  return row[b.length]
}

/** The code the class meant: words the wrong way round, or a letter or two
 *  wrong, still lead there. Returns what was typed if nothing is near. */
export function tolkaKod(input) {
  const k = normKod(input)
  if (PAR.has(k) || arLarkod(k) || k.length < 5) return k
  let best = 3
  let hit = null
  for (const [kod, [h, v]] of PAR) {
    for (const form of [kod, normKod(v + h)]) {
      const d = avstand(k, form, 2)
      if (d < best) { best = d; hit = kod } else if (d === best && hit !== kod) hit = null
    }
  }
  return hit || k
}

const SIFFROR = '23456789'
const TECKEN = 'abcdefghjkmnpqrstuvwxyz23456789' // no i, l, o, 0, 1

export function arLarkod(kod) {
  return /^[2-9][a-hj-km-np-z2-9]{7}$/.test(kod)
}

/** A teacher's code. Cannot be guessed: random from the browser's own source. */
export function nyLarkod() {
  const pick = set => {
    const max = 256 - (256 % set.length)
    const b = new Uint8Array(1)
    do globalThis.crypto.getRandomValues(b); while (b[0] >= max)
    return set[b[0] % set.length]
  }
  return pick(SIFFROR) + Array.from({ length: 7 }, () => pick(TECKEN)).join('')
}

/** "7kmp4xq2" -> "7KMP 4XQ2" */
export function visaLarkod(kod) {
  const k = normKod(kod).toUpperCase()
  return `${k.slice(0, 4)} ${k.slice(4)}`
}

export const KLASS_SIDA = 'olabelin.se/klass'
/** Opens the class's story, or the teacher's page, depending on the code. */
export function klassUrl(kod) {
  return `https://${KLASS_SIDA}/?kod=${normKod(kod)}`
}
