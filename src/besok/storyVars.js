// Variables in class stories: {{klass}}, {{larare}}, {{skola}}, {{stad}} ...
// They are filled in when a story is shown, never written into the template,
// so one class's names can not leak into the next visit.

const VAR_RE = /\{\{\s*([a-zåäö_]+)\s*\}\}/gi

/** The variable names used in a text, in order of first use. */
export function listVars(text) {
  const out = []
  for (const m of String(text || '').matchAll(VAR_RE)) {
    const k = m[1].toLowerCase()
    if (!out.includes(k)) out.push(k)
  }
  return out
}

/** Replace {{name}} with vars[name]. A variable without a value is left as
 *  it is, so a missing name is visible on screen instead of silently blank. */
export function applyVars(text, vars = {}) {
  return String(text || '').replace(VAR_RE, (whole, name) => {
    const v = vars[name.toLowerCase()]
    return v == null || String(v).trim() === '' ? whole : String(v).trim()
  })
}

/** Labels for the form, in the order they are asked. */
export const VAR_LABELS = {
  klass: 'Klass',
  larare: 'Lärare',
  skola: 'Skola',
  stad: 'Stad',
  plats: 'Plats på skolan',
  gata: 'Gata',
}
