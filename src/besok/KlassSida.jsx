import { useEffect, useMemo, useState } from 'react'
import { parseKlassMall } from './klassMall.js'
import { tolkaKod, arKod, arLarkod, visaKod, visaLarkod } from './kod.js'
import { fetchKlass, fetchLarare } from './besokSync.js'
import LarareSida from './LarareSida.jsx'
import PdfKnapp from './PdfKnapp.jsx'
import KlassReader from './KlassReader.jsx'
import './besok.css'

// /klass and /klass/<kod>: a class types its code and reads its own story,
// with its own ending. The teacher's code opens the teacher's page. No login.
const dekoda = s => { try { return decodeURIComponent(s) } catch { return s } }
const visa = k => (arLarkod(k) ? visaLarkod(k) : visaKod(k))
export default function KlassSida({ kod: fromPath = '' }) {
  const start = tolkaKod(dekoda(fromPath) || new URLSearchParams(window.location.search).get('kod'))
  const [kod, setKod] = useState(start)
  const [input, setInput] = useState(start ? visa(start) : '')
  const [data, setData] = useState(null)
  const [state, setState] = useState(start ? 'loading' : 'ask') // ask | loading | missing | error | read

  useEffect(() => {
    if (!kod) return
    const larare = arLarkod(kod)
    if (!larare && !arKod(kod)) { setState('missing'); return }
    let gone = false
    setState('loading')
    ;(larare ? fetchLarare(kod) : fetchKlass(kod)).then(
      d => { if (!gone) { setData(d); setState(d ? 'read' : 'missing') } },
      () => { if (!gone) setState('error') },
    )
    return () => { gone = true }
  }, [kod])

  useEffect(() => { document.title = 'Er berättelse · Ola Belin' }, [])

  const mall = useMemo(() => (data?.md ? parseKlassMall(data.md) : null), [data])

  const go = e => {
    e.preventDefault()
    const k = tolkaKod(input)
    if (!k) return
    window.history.replaceState(null, '', `/klass/${k}`)
    if (k === kod) setState(s => (s === 'read' ? s : 'missing'))
    setKod(k)
    setInput(visa(k))
  }
  const close = () => { window.history.replaceState(null, '', '/klass'); setData(null); setKod(''); setInput(''); setState('ask') }

  if (state === 'read' && mall && arLarkod(kod)) return <LarareSida larkod={kod} data={data} onClose={close} />

  if (state === 'read' && mall) {
    return (
      <KlassReader
        mall={mall}
        vars={data.vars || {}}
        slut={data.slut || ''}
        endAction={vag => (vag ? <PdfKnapp className="kb-vidare" data={{ mall, vag, vars: data.vars, slut: data.slut, datum: data.datum }} /> : null)}
        onClose={close}
      />
    )
  }

  return (
    <div className="bp-shell">
      <form className="bp-card ks-card" onSubmit={go}>
        <div className="bp-kicker">Ola Belin · författarbesök</div>
        <h1>Er berättelse</h1>
        <p className="bp-lead">Skriv koden ni fick när Ola var hos er.</p>
        <input
          className="ks-input"
          value={input}
          onChange={e => setInput(e.target.value)}
          placeholder="BLYG TIGER"
          autoFocus
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          aria-label="Klassens kod"
        />
        <button className="bp-go" type="submit" disabled={state === 'loading'}>{state === 'loading' ? 'Letar…' : 'Läs berättelsen'}</button>
        {state === 'missing' && <p className="ks-msg">Hittar ingen berättelse med koden {visa(kod)}. Kolla att orden stämmer.</p>}
        {state === 'error' && <p className="ks-msg">Det gick inte att hämta berättelsen just nu. Kolla nätet och försök igen.</p>}
      </form>
    </div>
  )
}
