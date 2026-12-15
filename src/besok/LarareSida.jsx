import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { parseKlassMall } from './klassMall.js'
import { klassNamn, vagOk } from './vag.js'
import { wordCount } from './besokStore.js'
import { sparaLarare } from './besokSync.js'
import { visaKod, KLASS_SIDA } from './kod.js'
import KlassReader from './KlassReader.jsx'
import PdfKnapp from './PdfKnapp.jsx'

const MAX = 30000 // the same limit as in firestore.rules
const TEXT = { sparar: 'Sparar…', sparat: 'Sparat', fel: 'Inte sparat än. Försöker igen.' }

// The teacher's page: go on writing the class's ending, read it, take it home
// as a PDF. Opened with the teacher's code, no login.
export default function LarareSida({ larkod, data, onClose, spara = sparaLarare }) {
  const mall = useMemo(() => parseKlassMall(data.md), [data.md])
  const [slut, setSlut] = useState(data.slut || '')
  const [status, setStatus] = useState('')
  const [laser, setLaser] = useState(false)
  const [egenVag, setEgenVag] = useState(null)
  const vag = vagOk(mall, data.vag) ? data.vag : egenVag

  // Saved a moment after the last key. One at a time, and again until it works.
  const nu = useRef(slut)
  const sparat = useRef(slut)
  const upptagen = useRef(false)
  const timer = useRef(null)
  const skicka = useCallback(async () => {
    clearTimeout(timer.current)
    if (upptagen.current || nu.current === sparat.current) return
    upptagen.current = true
    const text = nu.current
    setStatus('sparar')
    let ok = true
    try { await spara(larkod, data.kod, text); sparat.current = text } catch { ok = false }
    upptagen.current = false
    if (!ok) { setStatus('fel'); timer.current = setTimeout(skicka, 5000) } else if (nu.current !== text) skicka()
    else setStatus('sparat')
  }, [larkod, data.kod, spara])
  const skriv = text => {
    nu.current = text
    setSlut(text)
    setStatus('sparar')
    clearTimeout(timer.current)
    timer.current = setTimeout(skicka, 1000)
  }
  useEffect(() => {
    const varna = e => { if (nu.current !== sparat.current) { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('beforeunload', varna)
    return () => { window.removeEventListener('beforeunload', varna); skicka() }
  }, [skicka])

  const ta = useRef(null)
  useEffect(() => {
    const el = ta.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 4}px`
  }, [slut, laser])

  const pdf = v => ({ mall, vag: v, vars: data.vars, slut, datum: data.datum })
  if (laser) {
    return (
      <KlassReader
        mall={mall}
        vars={data.vars || {}}
        slut={slut}
        onVag={setEgenVag}
        endAction={v => <PdfKnapp className="kb-vidare" data={pdf(v || vag)} />}
        onClose={() => setLaser(false)}
      />
    )
  }

  const { klass = '', skola = '', stad = '' } = data.vars || {}
  return (
    <div className="bp-shell">
      <div className="bp-card bc-wide">
        <div className="bc-top">
          <div className="bp-kicker">För läraren</div>
          {TEXT[status] && <span className={`bc-sync bc-sync-${status === 'sparat' ? 'saved' : status === 'fel' ? 'offline' : 'saving'}`}>{TEXT[status]}</span>}
        </div>
        <h1>{klassNamn(klass)}</h1>
        <p className="bp-lead">{[mall.titel, skola, stad].filter(Boolean).join(' · ')}</p>

        <h2 className="bc-h2">Slutet</h2>
        <p className="bp-hint ls-hint">Skriv vidare här, själv eller med klassen. Det sparas medan du skriver och syns direkt när klassen läser.</p>
        <textarea ref={ta} className="ls-slut" value={slut} maxLength={MAX} spellCheck={false} aria-label="Klassens slut"
          placeholder="Här skriver vi slutet tillsammans." onChange={e => skriv(e.target.value)} />
        <div className="ls-rad">
          <span className="bc-ord">{wordCount(slut)} ord</span>
          {slut !== data.grund && data.grund.trim() && (
            <button className="bc-link" onClick={() => { if (window.confirm('Ta tillbaka slutet så som det var efter besöket? Det du har skrivit försvinner.')) skriv(data.grund) }}>
              Ta tillbaka slutet från besöket
            </button>
          )}
        </div>

        <h2 className="bc-h2">Hela berättelsen</h2>
        <div className="ls-knappar">
          <button className="bc-big" onClick={() => setLaser(true)}>Läs berättelsen</button>
          {vag && <PdfKnapp className="bc-big bc-big-2" data={pdf(vag)} />}
        </div>
        {!vag && <p className="bp-hint ls-hint">Läs fram till slutet först, så kan du ladda ner en PDF med den väg ni valde.</p>}
        <p className="bp-hint ls-hint">Eleverna läser på {KLASS_SIDA}. Deras kod är <strong>{visaKod(data.kod)}</strong>.</p>
        {onClose && <div className="bc-foot"><button className="bc-link" onClick={onClose}>Stäng</button></div>}
      </div>
    </div>
  )
}
