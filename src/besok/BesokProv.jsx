import { useMemo, useState } from 'react'
import { MALLAR } from './mallar.js'
import { mallVars, checkKlassMall } from './klassMall.js'
import { VAR_LABELS } from './storyVars.js'
import KlassReader from './KlassReader.jsx'
import './besok.css'

// /besok: try a class story with a class's names filled in. First step of
// the visit centre: the form and the reader, nothing is saved yet.
export default function BesokProv({ onBack }) {
  const [mallId, setMallId] = useState(MALLAR[0]?.id || '')
  const mall = useMemo(() => MALLAR.find(m => m.id === mallId) || null, [mallId])
  const used = useMemo(() => (mall ? mallVars(mall) : []), [mall])
  const fields = useMemo(() => {
    // Always ask for the four that identify a visit; then anything else the story uses.
    const base = ['klass', 'larare', 'skola', 'stad']
    return [...base, ...used.filter(k => !base.includes(k))]
  }, [used])
  const [vars, setVars] = useState({})
  const [reading, setReading] = useState(false)
  const problems = useMemo(() => (mall ? checkKlassMall(mall) : []), [mall])
  const missing = used.filter(k => !String(vars[k] || '').trim())

  if (reading && mall) {
    return <KlassReader mall={mall} vars={vars} onClose={() => setReading(false)} />
  }

  return (
    <div className="bp-shell">
      <div className="bp-card">
        {onBack && <button className="bc-link" onClick={onBack}>← Alla besök</button>}
        <div className="bp-kicker">Besökscentralen · prov</div>
        <h1>Prova en klassberättelse</h1>
        <p className="bp-lead">Välj berättelse, skriv in klassen och läs. Här sparas inget. Skapa ett besök för att spara klasser och slut.</p>

        <label className="bp-field">
          <span>Berättelse</span>
          <select value={mallId} onChange={e => setMallId(e.target.value)}>
            {MALLAR.map(m => <option key={m.id} value={m.id}>{m.titel || m.id}</option>)}
          </select>
        </label>

        <div className="bp-grid">
          {fields.map(k => (
            <label key={k} className="bp-field">
              <span>{VAR_LABELS[k] || k}{used.includes(k) ? '' : ' (används inte i texten)'}</span>
              <input
                value={vars[k] || ''}
                placeholder={mall?.defaults?.[k] ? `t.ex. ${mall.defaults[k]}` : ''}
                onChange={e => setVars(v => ({ ...v, [k]: e.target.value }))}
                autoComplete="off"
              />
            </label>
          ))}
        </div>

        {problems.length > 0 && (
          <ul className="bp-warn">{problems.map((p, i) => <li key={i}>{p}</li>)}</ul>
        )}
        {missing.length > 0 && (
          <p className="bp-hint">Saknas: {missing.map(k => VAR_LABELS[k] || k).join(', ')}. Det syns som {'{{'}namn{'}}'} i texten tills det är ifyllt.</p>
        )}

        <button className="bp-go" onClick={() => setReading(true)} disabled={!mall}>Läs berättelsen</button>
        <p className="bp-keys">I läsaren: pil höger eller mellanslag bläddrar, pil vänster backar, 1 2 3 väljer, + och − ändrar textstorlek.</p>
      </div>
    </div>
  )
}
