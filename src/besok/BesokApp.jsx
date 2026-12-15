/* global __APP_VERSION__ */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../AuthContext.jsx'
import { isAdminUid } from '../adminConfig.js'
import { MALLAR } from './mallar.js'
import { checkKlassMall, parseKlassMall } from './klassMall.js'
import { useBesok } from './useBesok.js'
import {
  listVisits, newVisit, newKlass, visitTitle, wordCount, today, allKoder, ensureKoder, bytKod, skrivSlut, dropKlass as dropKlassFrom,
} from './besokStore.js'
import { visaKod, KLASS_SIDA } from './kod.js'
import KodRuta from './KodRuta.jsx'
import KlassReader from './KlassReader.jsx'
import LappVy from './LappVy.jsx'
import PdfKnapp from './PdfKnapp.jsx'
import { vagOk, langtDatum } from './vag.js'
import BesokProv from './BesokProv.jsx'
import { keepOffline, rememberUid, forgetUid, rememberedUid } from './offline.js'
import './besok.css'

// /besok: the visit centre. A visit is a school, a date, a story and its
// classes. Each class gets the story with its own names in it, and its own
// ending, written together on the projector.
export default function BesokApp() {
  const { user, loading, loginWithGoogle, logout } = useAuth()
  const [err, setErr] = useState('')
  const admin = user && !user.isAnonymous && isAdminUid(user.uid) ? user.uid : ''
  // Without a network the login cannot be checked, and on a poor one it can
  // take half a minute. If Ola has logged in on this computer before, start
  // with what is stored here. The cloud still checks the real login.
  const [localUid, setLocalUid] = useState('')
  useEffect(() => {
    if (admin) { rememberUid(admin); return }
    const start = () => { const known = rememberedUid(); if (isAdminUid(known)) setLocalUid(known) }
    if (!navigator.onLine) { start(); return }
    if (!loading) return
    const t = setTimeout(start, 4000)
    return () => clearTimeout(t)
  }, [admin, loading])

  // Local development only: look at the visit centre without Google login.
  // Nothing can reach the cloud this way (the rules refuse it).
  if (import.meta.env.DEV && new URLSearchParams(window.location.search).has('dev')) return <Central uid="dev" />

  const wrongUser = user && !user.isAnonymous && !admin
  if (admin || (localUid && !wrongUser)) return <Central uid={admin || localUid} />

  if (loading) return <div className="bp-shell"><div className="bp-card">Laddar…</div></div>

  return (
    <div className="bp-shell">
      <div className="bp-card">
        <div className="bp-kicker">Besökscentralen</div>
        <h1>Olas författarbesök</h1>
        {wrongUser ? (
          <>
            <p className="bp-lead">Du är inloggad som {user.email}, men den här sidan är bara Olas.</p>
            <button className="bp-go" onClick={() => { forgetUid(); logout() }}>Logga ut</button>
          </>
        ) : (
          <>
            <p className="bp-lead">Logga in för att skapa besök och skriva slut med klasserna.</p>
            <button className="bp-go" onClick={() => loginWithGoogle().catch(e => setErr(e?.message || 'Det gick inte att logga in.'))}>Logga in med Google</button>
          </>
        )}
        {err && <p className="bp-hint">{err}</p>}
      </div>
    </div>
  )
}

const SYNC_TEXT = {
  idle: '',
  saving: 'Sparar…',
  saved: 'Sparat',
  offline: 'Sparat på datorn. Skickas när nätet är tillbaka.',
}

function SyncBadge({ sync }) {
  if (!SYNC_TEXT[sync]) return null
  return <span className={`bc-sync bc-sync-${sync}`}>{SYNC_TEXT[sync]}</span>
}

function Central({ uid }) {
  const { state, sync, save, remove } = useBesok(uid)
  const [openId, setOpenId] = useState(null)
  const [run, setRun] = useState(null) // { klassId, atEnd }
  const [prov, setProv] = useState(false)
  const [lapp, setLapp] = useState(false)
  const [offlineReady, setOfflineReady] = useState(false)
  useEffect(() => { if (import.meta.env.PROD) keepOffline().then(setOfflineReady) }, [])
  const visits = useMemo(() => listVisits(state), [state])
  const visit = openId ? state.visits[openId] : null

  // Classes from before codes existed get one the first time they are seen.
  useEffect(() => {
    for (const v of Object.values(state.visits)) {
      const fixed = ensureKoder(v, allKoder(state))
      if (fixed !== v) { save(fixed); break }
    }
  }, [state, save])

  if (prov) return <BesokProv onBack={() => setProv(false)} />

  if (visit && run) {
    const klass = visit.klasser.find(k => k.id === run.klassId)
    const shipped = MALLAR.find(m => m.id === visit.mallId)
    // Once an ending exists the visit keeps the story as it was read that day.
    const mall = visit.mallMd ? parseKlassMall(visit.mallMd) : shipped
    if (klass && mall) {
      const setSlut = slut => save({
        ...visit,
        mallMd: visit.mallMd || (slut.trim() ? shipped?.md : undefined) || undefined,
        klasser: visit.klasser.map(k => (k.id === klass.id ? skrivSlut(k, slut) : k)),
      })
      // The way the class took, for the PDF. Once there is an ending it stays.
      const setVag = vag => {
        if ((klass.vag && klass.slut.trim()) || klass.vag?.join() === vag.join()) return
        save({ ...visit, klasser: visit.klasser.map(k => (k.id === klass.id ? { ...k, vag } : k)) })
      }
      return (
        <KlassReader
          key={`${klass.id}-${run.atEnd ? 'slut' : ''}-${klass.larSett || 0}`}
          mall={mall}
          vars={{ klass: klass.klass, larare: klass.larare, skola: visit.skola, stad: visit.stad }}
          startAtEnd={run.atEnd}
          slut={klass.slut || ''}
          renderEnd={() => <SlutEditor value={klass.slut} onChange={setSlut} sync={sync} kod={klass.kod} />}
          onSlut={setSlut}
          onVag={setVag}
          endBar={<><span className="bc-ord">{wordCount(klass.slut || '')} ord</span><SyncBadge sync={sync} /></>}
          endCard={klass.kod ? <KodRuta kod={klass.kod} /> : null}
          onClose={() => setRun(null)}
        />
      )
    }
  }

  if (visit && lapp) return <LappVy visit={visit} sync={sync} onSave={save} onBack={() => setLapp(false)} />

  if (visit) {
    return (
      <VisitView
        visit={visit}
        taken={allKoder(state)}
        sync={sync}
        onSave={save}
        onBack={() => setOpenId(null)}
        onRun={(klassId, atEnd) => setRun({ klassId, atEnd })}
        onLapp={() => setLapp(true)}
        onRemove={() => { remove(visit.id); setOpenId(null) }}
      />
    )
  }

  const create = () => {
    const v = newVisit(MALLAR[0]?.id || '', allKoder(state))
    save(v)
    setOpenId(v.id)
  }
  const idag = today()

  return (
    <div className="bp-shell">
      <div className="bp-card bc-wide">
        <div className="bc-top">
          <div className="bp-kicker">Besökscentralen</div>
          <SyncBadge sync={sync} />
        </div>
        <h1>Besök</h1>
        <button className="bp-go" onClick={create}>+ Nytt besök</button>
        {visits.length === 0 && <p className="bp-lead bc-gap">Inga besök ännu. Skapa ett, det tar en minut.</p>}
        <ul className="bc-list">
          {visits.map(v => (
            <li key={v.id}>
              <button className="bc-row" onClick={() => setOpenId(v.id)}>
                <span className="bc-row-main">
                  <strong>{visitTitle(v)}</strong>
                  <span>{v.klasser.map(k => k.klass).filter(Boolean).join(' · ') || 'Inga klasser ännu'}{v.skickad ? ' · skickat till skolan' : ''}</span>
                </span>
                <span className={`bc-date${v.datum === idag ? ' bc-today' : ''}`}>{v.datum === idag ? 'Idag' : v.datum}</span>
              </button>
            </li>
          ))}
        </ul>
        <button className="bc-link" onClick={() => setProv(true)}>Prova en berättelse utan att spara</button>
        <p className="bc-version">v{__APP_VERSION__}{offlineReady ? ' · går att öppna utan nät på den här datorn' : ''}</p>
      </div>
    </div>
  )
}

function VisitView({ visit, taken, sync, onSave, onBack, onRun, onLapp, onRemove }) {
  const mall = MALLAR.find(m => m.id === visit.mallId)
  // The story as this visit read it, for the PDF.
  const last = useMemo(() => (visit.mallMd ? parseKlassMall(visit.mallMd) : mall), [visit.mallMd, mall])
  const problems = useMemo(() => (mall ? checkKlassMall(mall) : ['Välj en berättelse.']), [mall])
  const set = patch => onSave({ ...visit, ...patch })
  const setKlass = (id, patch) => set({ klasser: visit.klasser.map(k => (k.id === id ? { ...k, ...patch } : k)) })
  const addKlass = () => set({ klasser: [...visit.klasser, newKlass(taken)] })
  const dropKlass = k => {
    if (k.slut.trim() && !window.confirm(`Ta bort ${k.klass || 'klassen'}? Slutet som är skrivet försvinner.`)) return
    onSave(dropKlassFrom(visit, k.id))
  }
  const nyaOrd = k => {
    if ((visit.skickad || k.slut.trim()) && !window.confirm(`Ge ${k.klass || 'klassen'} en ny kod? ${visaKod(k.kod)} slutar fungera.`)) return
    onSave(bytKod(visit, k.id, taken))
  }
  const taTillbaka = k => {
    if (window.confirm(`Ta tillbaka slutet som det var innan läraren skrev? Lärarens text försvinner.`)) onSave({ ...visit, klasser: visit.klasser.map(x => (x.id === k.id ? skrivSlut(x, x.fore || '') : x)) })
  }
  const dropVisit = () => {
    if (window.confirm(`Ta bort besöket ${visitTitle(visit)} med alla klasser och slut?`)) onRemove()
  }

  return (
    <div className="bp-shell">
      <div className="bp-card bc-wide">
        <div className="bc-top">
          <button className="bc-link" onClick={onBack}>← Alla besök</button>
          <SyncBadge sync={sync} />
        </div>
        <h1>{visitTitle(visit)}</h1>

        <div className="bc-grid3">
          <label className="bp-field"><span>Skola</span>
            <input value={visit.skola} onChange={e => set({ skola: e.target.value })} autoComplete="off" /></label>
          <label className="bp-field"><span>Stad</span>
            <input value={visit.stad} onChange={e => set({ stad: e.target.value })} autoComplete="off" /></label>
          <label className="bp-field"><span>Datum</span>
            <input type="date" value={visit.datum} onChange={e => set({ datum: e.target.value })} /></label>
        </div>
        <label className="bp-field"><span>Berättelse</span>
          <select value={visit.mallId} disabled={!!visit.mallMd} onChange={e => set({ mallId: e.target.value })}>
            {MALLAR.map(m => <option key={m.id} value={m.id}>{m.titel || m.id}</option>)}
          </select>
        </label>
        {visit.mallMd && <p className="bp-hint">Berättelsen är låst för det här besöket, eftersom ett slut är skrivet.</p>}
        {problems.length > 0 && <ul className="bp-warn">{problems.map((p, i) => <li key={i}>{p}</li>)}</ul>}

        <h2 className="bc-h2">Klasser</h2>
        <div className="bc-klasser">
          {visit.klasser.map(k => {
            const ord = wordCount(k.slut)
            const klar = k.klass.trim() && mall
            return (
              <div key={k.id} className="bc-klass">
                <div className="bc-klass-fields">
                  <label className="bp-field"><span>Klass</span>
                    <input value={k.klass} placeholder="t.ex. 2C" onChange={e => setKlass(k.id, { klass: e.target.value })} autoComplete="off" /></label>
                  <label className="bp-field"><span>Lärare</span>
                    <input value={k.larare} placeholder="förnamn" onChange={e => setKlass(k.id, { larare: e.target.value })} autoComplete="off" /></label>
                  <button className="bc-x" onClick={() => dropKlass(k)} aria-label="Ta bort klassen" title="Ta bort klassen">✕</button>
                </div>
                <div className="bc-klass-go">
                  <button className="bc-big" disabled={!klar} onClick={() => onRun(k.id, false)}>
                    Läs med {k.klass.trim() || 'klassen'}
                  </button>
                  <button className="bc-big bc-big-2" disabled={!klar} onClick={() => onRun(k.id, true)}>
                    {ord ? 'Skriv vidare på slutet' : 'Skriv slutet'}
                  </button>
                  <span className="bc-ord">{ord ? `Slutet: ${ord} ord` : 'Inget slut ännu'}</span>
                  {klar && k.kod && (
                    <span className="bc-kod" title={`Klassen skriver koden på ${KLASS_SIDA}`}>
                      <strong>{visaKod(k.kod)}</strong>
                      <button className="bc-link" onClick={() => nyaOrd(k)}>Andra ord</button>
                    </span>
                  )}
                </div>
                {klar && (k.slutAv === 'larare' || (k.slut.trim() && vagOk(last, k.vag))) && (
                  <div className="bc-klass-efter">
                    {k.slut.trim() && vagOk(last, k.vag) && (
                      <PdfKnapp className="bc-link" data={{ mall: last, vag: k.vag, vars: { klass: k.klass, larare: k.larare, skola: visit.skola, stad: visit.stad }, slut: k.slut, datum: visit.datum }}>Berättelsen som PDF</PdfKnapp>
                    )}
                    {k.slutAv === 'larare' && <span className="bc-ord">Läraren skrev senast, {langtDatum(today(new Date(k.larSett)))}</span>}
                    {k.slutAv === 'larare' && k.fore?.trim() && k.fore !== k.slut && <button className="bc-link" onClick={() => taTillbaka(k)}>Ta tillbaka vårt slut</button>}
                  </div>
                )}
              </div>
            )
          })}
        </div>
        <button className="bc-add" onClick={addKlass}>+ Lägg till klass</button>

        <h2 className="bc-h2">Efter besöket</h2>
        <div className="ls-knappar">
          <button className="bc-big bc-big-2" onClick={onLapp}>Mejl och lappar till skolan</button>
          {visit.skickad && <span className="bc-ord">Skickat {langtDatum(visit.skickad)}</span>}
        </div>

        <div className="bc-foot">
          <button className="bc-link bc-danger" onClick={dropVisit}>Ta bort besöket</button>
        </div>
      </div>
    </div>
  )
}

// The class's ending, written on the projector. Saved on this computer at
// every keystroke and sent to the cloud a moment later.
function SlutEditor({ value, onChange, sync, kod }) {
  const [text, setText] = useState(value || '')
  const [show, setShow] = useState(false)
  const ta = useRef(null)
  useEffect(() => {
    const el = ta.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 4}px`
  }, [text, show])

  if (show) {
    return (
      <div>
        {text.trim()
          ? text.split(/\n{2,}/).filter(p => p.trim()).map((p, i) => (
            <p key={i}>{p.split('\n').map((l, j) => <span key={j}>{j > 0 && <br />}{l}</span>)}</p>
          ))
          : <p className="kr-empty">Här skriver vi slutet tillsammans.</p>}
        <div className="bc-slut-bar">
          <button className="kr-btn" onClick={() => setShow(false)}>Skriv vidare</button>
        </div>
        {kod && <KodRuta kod={kod} />}
      </div>
    )
  }
  return (
    <div>
      <textarea
        ref={ta}
        className="bc-slut"
        value={text}
        autoFocus
        placeholder="Här skriver vi slutet tillsammans."
        onChange={e => { setText(e.target.value); onChange(e.target.value) }}
      />
      <div className="bc-slut-bar">
        <button className="kr-btn" onClick={() => setShow(true)}>Visa färdig text och klassens kod</button>
        <span className="bc-ord">{wordCount(text)} ord</span>
        <SyncBadge sync={sync} />
      </div>
    </div>
  )
}
