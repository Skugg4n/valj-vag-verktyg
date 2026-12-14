import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { applyVars } from './storyVars.js'
import { endNodeId } from './klassMall.js'
import { sceneBlocks, paginate, toSpreads, pageHTML } from './bokSidor.js'
import './besok.css'

// Reads a class story on a projector. On a wide screen it is an open book:
// the text is cut into pages by measuring, shown two at a time, over as many
// spreads as it needs. On a narrow screen (a phone) it is one plain page at a
// time. Keys: right/space = next, left = back, 1 2 3 = choose, + − = text size.
//
// The end scene is a slot (`renderEnd`) so that how a visit finishes can
// differ: written live today, something else on a library visit tomorrow.
// Writing happens on the plain page, never inside the book.

const COVER = 'omslag'
const BOOK_QUERY = '(min-width: 900px) and (min-height: 480px) and (min-aspect-ratio: 5/4)'
const EMPTY_END = 'Här skriver vi slutet tillsammans.'

function useBookScreen() {
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(BOOK_QUERY).matches)
  useEffect(() => {
    const mq = window.matchMedia?.(BOOK_QUERY)
    if (!mq) return
    const on = () => setWide(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return wide
}

export default function KlassReader({ mall, vars: varsIn, slut = '', renderEnd, startAtEnd = false, onClose }) {
  // Callers hand in a fresh object every render: keep one per set of values.
  const varsKey = JSON.stringify(varsIn || {})
  const vars = useMemo(() => JSON.parse(varsKey), [varsKey])
  const nodes = useMemo(() => mall?.nodes || [], [mall])
  const byId = useMemo(() => new Map(nodes.map(n => [n.id, n])), [nodes])
  const endId = useMemo(() => endNodeId(mall || { nodes: [] }), [mall])
  const firstId = nodes[0]?.id || null

  const [trail, setTrail] = useState([]) // [{ id, page }] visited before the current spot
  const startId = startAtEnd && endId ? endId : (firstId ? COVER : null)
  const [pos, setPos] = useState({ id: startId, page: 0 })
  const [scale, setScale] = useState(1)
  useEffect(() => { setTrail([]); setPos({ id: startId, page: 0 }) }, [startId])

  const wide = useBookScreen()
  const isCover = pos.id === COVER
  const node = isCover ? null : byId.get(pos.id)
  const isEnd = !!node && node.id === endId
  const [endInBook, setEndInBook] = useState(false) // the written ending, shown as book pages
  const writing = isEnd && !!renderEnd && !(endInBook && wide)
  const book = wide && !writing
  const t = s => applyVars(s, vars)
  const choices = node && !isEnd ? node.choices : []
  const by = vars.klass ? `av ${vars.klass} & Ola Belin` : 'av Ola Belin'

  // What the current scene holds, as blocks for the book.
  const blocks = useMemo(() => {
    if (!node) return []
    const fill = s => applyVars(s, vars)
    if (node.id === endId) return sceneBlocks({ title: fill(node.title), pages: [slut], emptyText: EMPTY_END })
    return sceneBlocks({
      title: fill(node.title),
      pages: node.pages.map(fill),
      choices: node.choices.map(c => ({ ...c, label: fill(c.label) })),
    })
  }, [node, endId, slut, vars])

  // Cut the blocks into pages by measuring a hidden page of the same size.
  const bookRef = useRef(null)
  const measureRef = useRef(null)
  const [size, setSize] = useState('')
  const [fonts, setFonts] = useState(0)
  const [spreads, setSpreads] = useState([])
  useEffect(() => {
    const el = bookRef.current
    if (!book || !el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setSize(`${Math.round(el.clientWidth)}x${Math.round(el.clientHeight)}`))
    ro.observe(el)
    return () => ro.disconnect()
  }, [book])
  useEffect(() => { document.fonts?.ready?.then(() => setFonts(1)) }, [])
  useLayoutEffect(() => {
    const m = measureRef.current
    if (!book || !m) return
    if (isCover) {
      const cover = pageHTML([{ type: 'cover', title: applyVars(mall.titel, vars), by }])
      setSpreads(prev => (prev.length === 1 && prev[0][1] === cover ? prev : [['', cover]]))
      return
    }
    const fits = bs => { m.innerHTML = pageHTML(bs); return m.scrollHeight <= m.clientHeight + 1 }
    const next = toSpreads(paginate(blocks, fits).map(pageHTML)).map(([l, r]) => [l.length ? l : '', r.length ? r : ''])
    m.innerHTML = ''
    setSpreads(prev => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
  }, [book, isCover, blocks, scale, size, fonts, mall, vars, by])

  const plainPages = node ? (node.pages.length ? node.pages : ['']) : ['']
  const count = book ? Math.max(1, spreads.length) : (isCover || isEnd ? 1 : plainPages.length)
  const page = Math.min(pos.page, count - 1)
  const lastPage = page >= count - 1

  const move = next => { setTrail(tr => [...tr, { id: pos.id, page }]); setPos(next) }
  const nextPage = () => {
    if (!lastPage) move({ id: pos.id, page: page + 1 })
    else if (isCover && firstId) move({ id: firstId, page: 0 })
  }
  const choose = i => { const c = lastPage ? choices[i] : null; if (c && byId.has(c.to)) move({ id: c.to, page: 0 }) }
  const back = () => setTrail(tr => {
    if (!tr.length) return tr
    setPos(tr[tr.length - 1])
    return tr.slice(0, -1)
  })
  const restart = () => { setTrail([]); setPos({ id: firstId ? COVER : null, page: 0 }) }
  const canNext = !lastPage || isCover
  const smaller = () => setScale(s => Math.max(0.7, +(s - 0.1).toFixed(2)))
  const bigger = () => setScale(s => Math.min(1.8, +(s + 0.1).toFixed(2)))

  useEffect(() => {
    const onKey = e => {
      const tag = (e.target?.tagName || '').toLowerCase()
      if (tag === 'textarea' || tag === 'input' || e.target?.isContentEditable) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); nextPage() }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); back() }
      else if (/^[1-9]$/.test(e.key)) { e.preventDefault(); choose(Number(e.key) - 1) }
      else if (e.key === '+' || e.key === '=') bigger()
      else if (e.key === '-') smaller()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!node && !isCover) {
    return <div className="kr-shell"><div className="kr-page"><p>Berättelsen är tom.</p></div></div>
  }

  const bar = (
    <div className="kr-bar">
      <button className="kr-btn" onClick={back} disabled={!trail.length}>← Tillbaka</button>
      <button className="kr-btn" onClick={restart}>↺ Börja om</button>
      {endId && !isEnd && <button className="kr-btn" onClick={() => move({ id: endId, page: 0 })}>Till slutet</button>}
      {isEnd && renderEnd && wide && (
        <button className="kr-btn" onClick={() => { setEndInBook(v => !v); setPos(p => ({ ...p, page: 0 })) }}>
          {endInBook ? 'Skriv vidare' : 'Läs i boken'}
        </button>
      )}
      <span className="kr-spacer" />
      <span className="kr-where">{t(mall.titel)}{vars.klass ? ` · ${vars.klass}` : ''}</span>
      <button className="kr-btn" onClick={smaller} aria-label="Mindre text">A−</button>
      <button className="kr-btn" onClick={bigger} aria-label="Större text">A+</button>
      {onClose && <button className="kr-btn" onClick={onClose}>Stäng ✕</button>}
    </div>
  )

  if (book) {
    const [left, right] = spreads[page] || ['', '']
    const onPageClick = e => {
      const b = e.target.closest?.('[data-choice]')
      if (b) choose(Number(b.dataset.choice))
    }
    return (
      <div className="kr-shell kb-shell" style={{ '--kr-scale': scale }}>
        {bar}
        <div className="kb-stage">
          <div className="kb-book" ref={bookRef}>
            <div className="kb-page kb-left" onClick={onPageClick} dangerouslySetInnerHTML={{ __html: left }} />
            <div className="kb-page kb-right" onClick={onPageClick} dangerouslySetInnerHTML={{ __html: right }} />
            <div className="kb-page kb-left kb-measure" ref={measureRef} aria-hidden="true" />
            {trail.length > 0 && <button className="kb-arrow kb-prev" onClick={back} aria-label="Tillbaka">←</button>}
            {canNext && <button className="kb-arrow kb-next" onClick={nextPage} aria-label="Vidare">→</button>}
            {count > 1 && <div className="kb-nr">{page + 1} / {count}</div>}
          </div>
        </div>
      </div>
    )
  }

  const paras = t(plainPages[page] || '').split(/\n{2,}/).filter(p => p.trim())

  return (
    <div className="kr-shell" style={{ '--kr-scale': scale }}>
      {bar}
      <article className="kr-page">
        {isCover ? (
          <>
            <h1 className="kr-title kr-cover">{t(mall.titel)}</h1>
            <p className="kr-by">{by}</p>
            <button className="kr-next" onClick={nextPage}>Börja →</button>
          </>
        ) : (
          <>
            {page === 0 && <h1 className="kr-title">{t(node.title)}</h1>}
            {isEnd ? (
              renderEnd ? renderEnd() : (
                slut.trim()
                  ? slut.split(/\n{2,}/).filter(p => p.trim()).map((p, i) => <p key={i}>{p}</p>)
                  : <p className="kr-empty">{EMPTY_END}</p>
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
            {count > 1 && !isEnd && (
              <div className="kr-dots" aria-hidden="true">
                {plainPages.map((_, i) => <span key={i} className={i === page ? 'on' : ''} />)}
              </div>
            )}
          </>
        )}
      </article>
    </div>
  )
}
