import { useState } from 'react'
import { visitTitle, today } from './besokStore.js'
import { langtDatum } from './vag.js'
import { skolMejl } from './skolMejl.js'
import { laddaLappPdf } from './laddaPdf.js'

// What the school gets afterwards: a mail to the contact person, and sheets to
// print with the codes.
export default function LappVy({ visit, sync, onSave, onBack }) {
  const mejl = skolMejl(visit)
  const [egen, setEgen] = useState(null) // the text, once Ola has changed it
  const [kopierat, setKopierat] = useState(false)
  const [pdf, setPdf] = useState('')
  const text = egen ?? mejl.text
  const set = patch => onSave({ ...visit, ...patch })
  const klasser = visit.klasser.filter(k => k.klass.trim())
  const utanNamn = visit.klasser.length - klasser.length
  const utanSlut = klasser.filter(k => !k.slut.trim()).map(k => k.klass.trim())

  const kopiera = () => navigator.clipboard.writeText(text).then(() => { setKopierat(true); setTimeout(() => setKopierat(false), 2500) }, () => {})
  const lappar = () => { setPdf('wait'); laddaLappPdf(visit, klasser).then(() => setPdf(''), () => setPdf('fel')) }

  return (
    <div className="bp-shell">
      <div className="bp-card bc-wide">
        <div className="bc-top">
          <button className="bc-link" onClick={onBack}>← {visitTitle(visit)}</button>
          <span className="bc-sync">{sync === 'saved' ? 'Sparat' : sync === 'saving' ? 'Sparar…' : sync === 'offline' ? 'Väntar på nät' : ''}</span>
        </div>
        <h1>Till skolan</h1>
        {klasser.length === 0 && <p className="bp-hint">Skriv in klassernas namn på besöket först.</p>}
        {klasser.length > 0 && (
          <>
            {(sync === 'offline' || utanNamn > 0 || utanSlut.length > 0) && (
              <ul className="bp-warn">
                {sync === 'offline' && <li>Koderna fungerar först när datorn har haft nät. Vänta med att skicka tills det står Sparat.</li>}
                {utanNamn > 0 && <li>{utanNamn === 1 ? 'En klass saknar namn och är inte med.' : `${utanNamn} klasser saknar namn och är inte med.`}</li>}
                {utanSlut.length > 0 && <li>Inget slut är skrivet för {utanSlut.join(', ')}. Läraren kan skriva det.</li>}
              </ul>
            )}
            <div className="bp-grid bc-kontakt">
              <label className="bp-field"><span>Kontaktperson</span>
                <input value={visit.kontakt || ''} onChange={e => set({ kontakt: e.target.value })} autoComplete="off" /></label>
              <label className="bp-field"><span>Mejladress</span>
                <input type="email" value={visit.epost || ''} onChange={e => set({ epost: e.target.value })} autoComplete="off" /></label>
            </div>

            <h2 className="bc-h2">Mejlet</h2>
            <p className="bp-hint ls-hint"><strong>Ämne:</strong> {mejl.amne}</p>
            <textarea className="ls-slut bc-mejl" rows={24} value={text} onChange={e => setEgen(e.target.value)} aria-label="Mejlets text" spellCheck={false} />
            <div className="ls-knappar">
              <a className="bc-big" href={`mailto:${encodeURIComponent((visit.epost || '').trim()).replace('%40', '@')}?subject=${encodeURIComponent(mejl.amne)}&body=${encodeURIComponent(text.replace(/\n/g, '\r\n'))}`}>Öppna i mejlen</a>
              <button className="bc-big bc-big-2" onClick={kopiera}>{kopierat ? 'Kopierat' : 'Kopiera texten'}</button>
              {egen !== null && <button className="bc-link" onClick={() => setEgen(null)}>Ångra mina ändringar</button>}
            </div>

            <h2 className="bc-h2">Lappar att skriva ut</h2>
            <p className="bp-hint ls-hint">En sida per klass. Övre halvan är till klassen, nedre halvan klipper läraren av.</p>
            <div className="ls-knappar">
              <button className="bc-big bc-big-2" onClick={lappar} disabled={pdf === 'wait'}>{pdf === 'wait' ? 'Gör PDF…' : pdf === 'fel' ? 'Det gick inte. Försök igen' : 'Ladda ner som PDF'}</button>
            </div>

            <label className="bc-bock">
              <input type="checkbox" checked={!!visit.skickad} onChange={e => set({ skickad: e.target.checked ? today() : '' })} />
              <span>Skickat till skolan{visit.skickad ? ` ${langtDatum(visit.skickad)}` : ''}</span>
            </label>
          </>
        )}
      </div>
    </div>
  )
}
