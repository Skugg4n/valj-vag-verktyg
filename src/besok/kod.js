// Class codes: an easy word and two digits, "TIGER 42". Said out loud in a
// classroom, typed by a seven-year-old. No å ä ö, nothing that can be
// misread. Not a secret, only hard to hit by mistake.

export const ORD = [
  'tiger', 'panda', 'zebra', 'lejon', 'katt', 'hund', 'uggla', 'delfin', 'kanin', 'apa',
  'haj', 'val', 'orm', 'mus', 'ko', 'gris', 'get', 'anka', 'svan', 'spindel',
  'myra', 'fluga', 'groda', 'krabba', 'kamel', 'koala', 'lama', 'tupp', 'ekorre', 'varg',
  'raket', 'robot', 'drake', 'pirat', 'ninja', 'riddare', 'troll', 'jatte', 'kung', 'prins',
  'pizza', 'banan', 'melon', 'glass', 'kaka', 'bulle', 'korv', 'taco', 'popcorn', 'kola',
  'cykel', 'boll', 'trumma', 'gitarr', 'ballong', 'drake', 'lampa', 'nyckel', 'karta', 'skatt',
  'sol', 'moln', 'regn', 'storm', 'blixt', 'planet', 'komet', 'vulkan', 'djungel', 'tunnel',
  'buss', 'bil', 'traktor', 'ubat', 'kanot', 'segel', 'ankare', 'kompass', 'kikare', 'hatt',
  'mossa', 'vante', 'strumpa', 'stovel', 'paraply', 'kudde', 'filt', 'spade', 'hink', 'pensel',
].filter((w, i, all) => all.indexOf(w) === i && !['jatte', 'ubat', 'mossa', 'stovel'].includes(w))

/** What the class types, however they type it: "Tiger 42", "TIGER42 " -> "tiger42". */
export function normKod(input) {
  return String(input || '').toLowerCase().replace(/[^a-z0-9]/g, '')
}

/** "tiger42" -> "TIGER 42" */
export function visaKod(kod) {
  const m = normKod(kod).match(/^([a-z]+)(\d+)$/)
  return m ? `${m[1].toUpperCase()} ${m[2]}` : String(kod || '').toUpperCase()
}

export function arKod(kod) {
  return /^[a-z]{2,10}\d{2}$/.test(kod)
}

/** A code nobody in `taken` has. */
export function nyKod(taken = [], rnd = Math.random) {
  const used = new Set(taken)
  for (let i = 0; i < 500; i++) {
    const kod = ORD[Math.floor(rnd() * ORD.length)] + String(10 + Math.floor(rnd() * 90))
    if (!used.has(kod)) return kod
  }
  for (const w of ORD) for (let n = 10; n < 100; n++) if (!used.has(w + n)) return w + n
  throw new Error('Slut på koder')
}

export const KLASS_SIDA = 'olabelin.se/klass'
export function klassUrl(kod) {
  return `https://${KLASS_SIDA}/?kod=${normKod(kod)}`
}
