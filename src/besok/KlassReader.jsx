import { useEffect, useMemo, useState } from 'react'
import { applyVars } from './storyVars.js'
import { endNodeId } from './klassMall.js'
import './besok.css'

// Reads a class story on a projector: one page at a time (||| in the
// template), the choices on a scene's last page, the class's own ending in
// the empty end scene. Keys: right/space = next, left = back, 1 2 3 = choose.
//
// The end scene is a slot (`renderEnd`) so that how a visit finishes can
// differ: written live today, something else on a library visit tomorrow.
export default function KlassReader({ mall, vars = {}, slut = '', renderEnd, startAtEnd = false, onClose }) {
  const nodes = useMemo(() => mall?.nodes || [], [mall])
  const byId = useMemo(() => new Map(nodes.map(n => [n.id, n])), [nodes])
  const endId = useMemo(() => endNodeId(mall || { nodes: [] }), [mall])
  const firstId = nodes[0]?.id || null

  const [trail, setTrail] = useState([]) // [{ id, page }] visited before the current spot
  const startId = startAtEnd && endId ? endId : firstId
  const [pos, setPos] = useState({ id: startId, page: 0 })
  const [scale, setScale] = useState(1)
  useEffect(() => { setTrail([]); setPos({ id: startId, page: 0 }) }, [startId])

  const node = byId.get(pos.id)
  const isEnd = node && node.id === endId
  const pages = node ? (node.pages.length ? node.pages : ['']) : []
  const lastPage = pos.page >= pages.length - 1
  const choices = node && lastPage ? node.choices : []
  const t = s => applyVars(s, vars)

  const move = next => { setTrail(tr => [...tr, pos]); setPos(next) }
  const nextPage = () => { if (!lastPage) move({ id: pos.id, page: pos.page + 1 }) }
  const choose = i => { const c = choices[i]; if (c && byId.has(c.to)) move({ id: c.to, page: 0 }) }
  const back = () => setTrail(tr => {
    if (!tr.length) return tr
    setPos(tr[tr.length - 1])
    return tr.slice(0, -1)
  })
  const restart = () => { setTrail([]); setPos({ id: firstId, page: 0 }) }

  useEffect(() => {
    const onKey = e => {
      const tag = (e.target?.tagName || '').toLowerCase()
      if (tag === 'textarea' || tag === 'input' || e.target?.isContentEditable) return
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); nextPage() }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); back() }
      else if (/^[1-9]$/.test(e.key)) { e.preventDefault(); choose(Number(e.key) - 1) }
      else if (e.key === '+' || e.key === '=') setScale(s => Math.min(1.8, +(s + 0.1).toFixed(2)))
      else if (e.key === '-') setScale(s => Math.max(0.7, +(s - 0.1).toFixed(2)))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!node) {
    return <div className="kr-shell"><div className="kr-page"><p>Berättelsen är tom.</p></div></div>
  }

  const paras = t(pages[pos.page] || '').split(/\n{2,}/).filter(p => p.trim())

  return (
    <div className="kr-shell" style={{ '--kr-scale': scale }}>
      <div className="kr-bar">
        <button className="kr-btn" onClick={back} disabled={!trail.length}>← Tillbaka</button>
        <button className="kr-btn" onClick={restart}>↺ Börja om</button>
        {endId && !isEnd && <button className="kr-btn" onClick={() => move({ id: endId, page: 0 })}>Till slutet</button>}
        <span className="kr-spacer" />
        <span className="kr-where">{t(mall.titel)}{vars.klass ? ` · ${vars.klass}` : ''}</span>
        <button className="kr-btn" onClick={() => setScale(s => Math.max(0.7, +(s - 0.1).toFixed(2)))} aria-label="Mindre text">A−</button>
        <button className="kr-btn" onClick={() => setScale(s => Math.min(1.8, +(s + 0.1).toFixed(2)))} aria-label="Större text">A+</button>
        {onClose && <button className="kr-btn" onClick={onClose}>Stäng ✕</button>}
      </div>
      <article className="kr-page">
        {pos.page === 0 && <h1 className="kr-title">{t(node.title)}</h1>}
        {isEnd ? (
          renderEnd ? renderEnd() : (
            slut.trim()
              ? slut.split(/\n{2,}/).filter(p => p.trim()).map((p, i) => <p key={i}>{p}</p>)
              : <p className="kr-empty">Här skriver vi slutet tillsammans.</p>
          )
        ) : (
          paras.map((p, i) => <p key={i}>{p.split('\n').map((l, j) => <span key={j}>{j > 0 && <br />}{l}</span>)}</p>)
        )}
        {!isEnd && !lastPage && (
          <button className="kr-next" onClick={nextPage}>Vidare →</button>
        )}
        {!isEnd && lastPage && choices.length > 0 && (
          <div className="kr-choices">
            {choices.map((c, i) => (
              <button key={i} className={`kr-choice kr-c${i < 3 ? i : 2}`} onClick={() => choose(i)}>
                <span className="kr-choice-n">{i + 1}</span>{t(c.label)}
              </button>
            ))}
          </div>
        )}
        {pages.length > 1 && !isEnd && (
          <div className="kr-dots" aria-hidden="true">
            {pages.map((_, i) => <span key={i} className={i === pos.page ? 'on' : ''} />)}
          </div>
        )}
      </article>
    </div>
  )
}
