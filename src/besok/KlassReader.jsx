import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { applyVars } from './storyVars.js'
import { endNodeId } from './klassMall.js'
import { vagFrom, vagOk } from './vag.js'
import { sceneBlocks, paginate, toSpreads, pageHTML } from './bokSidor.js'
import './besok.css'

// Reads a class story on a projector. On a wide screen it is an open book:
// the text is cut into pages by measuring, shown two at a time, over as many
// spreads as it needs. On a narrow screen (a phone) it is one plain page at a
// time. Keys: right/space = next, left = back, 1 2 3 = choose, + − = text size.
//
// The end scene is a slot (`renderEnd`) so that how a visit finishes can
// differ: written live today, something else on a library visit tomorrow.
// On a wide screen the ending is written inside the book itself (`onSlut`).
// `onVag` is told the way taken when the ending is reached through the choices,
// and `endAction(vag)` is what is offered below a finished ending (the PDF).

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

// The ending, written straight into the book. The text flows in columns the
// size of a page; the clip shows two of them and is moved one whole spread at
// a time, always to the spread the caret is in, so page and counter stay in step.
function BokSkriv({ title, value, onChange, onBack, onDone, navRef }) {
  const clip = useRef(null)
  const ed = useRef(null)
  const [nr, setNr] = useState({ n: 0, of: 1 })
  const step = () => {
    const c = clip.current
    const g = getComputedStyle(c).columnGap
    const gap = (parseFloat(g) || 0) * (g.endsWith('%') ? c.clientWidth / 100 : 1)
    return c.clientWidth + gap
  }
  const go = n => {
    const c = clip.current
    if (!c) return
    const st = step()
    const of = Math.max(1, Math.round((c.scrollWidth + (st - c.clientWidth)) / st))
    const to = Math.max(0, Math.min(of - 1, n))
    if (Math.abs(c.scrollLeft - to * st) > 0.5) c.scrollLeft = to * st
    setNr(prev => (prev.n === to && prev.of === of ? prev : { n: to, of }))
  }
  const current = () => Math.round(clip.current.scrollLeft / step())
  const follow = () => {
    const c = clip.current
    if (!c) return
    const sel = window.getSelection()
    let rect = null
    if (sel && sel.rangeCount && ed.current.contains(sel.anchorNode)) {
      const r = sel.getRangeAt(0).cloneRange()
      r.collapse(false)
      rect = r.getClientRects()[0] || null
    }
    if (rect) go(Math.floor((rect.left - c.getBoundingClientRect().left + c.scrollLeft + 1) / step()))
    else {
      // No caret box (an empty line): trust where the browser scrolled to.
      const at = c.scrollLeft / step()
      go(at > nr.n ? Math.ceil(at - 0.01) : Math.floor(at + 0.01))
    }
  }
  useLayoutEffect(() => {
    const e = ed.current
    e.textContent = value || ''
    e.focus()
    const sel = window.getSelection()
    sel.selectAllChildren(e)
    sel.collapseToEnd()
    follow()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => go(current())) : null
    ro?.observe(clip.current)
    return () => ro?.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // The page itself is the control: the reader calls this for a click beside the text.
  navRef.current = dir => {
    if (dir > 0) return nr.n < nr.of - 1 ? go(nr.n + 1) : onDone?.()
    return nr.n > 0 ? go(nr.n - 1) : onBack()
  }
  const editable = typeof CSS !== 'undefined' && CSS.supports?.('-webkit-user-modify', 'read-write-plaintext-only') ? 'plaintext-only' : 'true'
  return (
    <>
      <div className="kb-write kb-fade" ref={clip} onScroll={() => go(current())}>
        <h1 className="kb-title">{title}</h1>
        <div
          ref={ed}
          className="kb-edit"
          contentEditable={editable}
          suppressContentEditableWarning
          spellCheck={false}
          data-placeholder="Börja skriv här..."
          onInput={() => { onChange(ed.current.innerText.replace(/\n$/, '')); follow() }}
          onKeyUp={follow}
          onKeyDown={e => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); onDone?.() }
            else if (e.key === 'PageDown') { e.preventDefault(); navRef.current(1) }
            else if (e.key === 'PageUp') { e.preventDefault(); navRef.current(-1) }
          }}
          onClick={follow}
          onPaste={e => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')) }}
        />
      </div>
    </>
  )
}

export default function KlassReader({ mall, vars: varsIn, slut = '', renderEnd, onSlut, endBar, endCard, onVag, endAction, startAtEnd = false, onClose }) {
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
  const [card, setCard] = useState(false) // the class code, shown over the book
  const skrivNav = useRef(null)
  const inBook = isEnd && wide && !!onSlut // the ending is written inside the book
  const writing = isEnd && !!renderEnd && !inBook
  const book = wide && !writing
  useEffect(() => { if (!isEnd) setCard(false) }, [isEnd])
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
  useEffect(() => { document.fonts?.load?.('700 1em Oswald').catch(() => {}).then(() => document.fonts.ready).then(() => setFonts(1)) }, [])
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

  // The way here, if the story was read from the beginning without jumping.
  const gatt = isEnd ? vagFrom(trail, pos.id, COVER) : null
  const vag = gatt && vagOk(mall, gatt) ? gatt : null
  const vagKey = vag ? vag.join() : ''
  useEffect(() => {
    if (vagKey) onVag?.(vagKey.split(','))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vagKey])
  const efter = isEnd && lastPage && slut.trim() && endAction ? endAction(vag) : null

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
      {inBook && endCard && (
        <button className="kr-btn" onClick={() => setCard(v => !v)}>{card ? 'Skriv vidare' : 'Klassens kod'}</button>
      )}
      {inBook && endBar}
      <span className="kr-spacer" />
      <span className="kr-where">{t(mall.titel)}{vars.klass ? ` · ${vars.klass}` : ''}</span>
      <button className="kr-btn" onClick={smaller} aria-label="Mindre text">A−</button>
      <button className="kr-btn" onClick={bigger} aria-label="Större text">A+</button>
      {onClose && <button className="kr-btn" onClick={onClose}>Stäng ✕</button>}
    </div>
  )

  if (book) {
    const [left, right] = spreads[page] || ['', '']
    // No buttons on the page: a choice is clicked, everything else turns the
    // page, forward on the right-hand side and back on the left.
    const onStageClick = e => {
      if (card) return
      const b = e.target.closest?.('[data-choice]')
      if (b) return choose(Number(b.dataset.choice))
      if (e.target.closest?.('.kb-write, .kb-vidare')) return
      const r = bookRef.current.getBoundingClientRect()
      const dir = e.clientX > r.left + r.width * 0.498 ? 1 : -1
      if (inBook) skrivNav.current?.(dir)
      else if (dir > 0) nextPage()
      else back()
    }
    return (
      <div className="kr-shell kb-shell" style={{ '--kr-scale': scale }}>
        {bar}
        <div className="kb-stage" onClick={onStageClick}>
          <div className="kb-book" ref={bookRef}>
            {inBook ? (
              <BokSkriv key={pos.id} title={t(node.title)} value={slut} onChange={onSlut} onBack={back} onDone={endCard ? () => setCard(true) : undefined} navRef={skrivNav} />
            ) : (
              <>
                <div key={`l-${pos.id}-${page}`} className="kb-page kb-left kb-fade" dangerouslySetInnerHTML={{ __html: left }} />
                <div key={`r-${pos.id}-${page}`} className="kb-page kb-right kb-fade" dangerouslySetInnerHTML={{ __html: right }} />
              </>
            )}
            {inBook && endCard && (
              <button className="kb-vidare" onClick={e => { e.stopPropagation(); setCard(true) }}>Visa klassens kod</button>
            )}
            {efter && <div className="kb-efter">{efter}</div>}
            <div className="kb-page kb-left kb-measure" ref={measureRef} aria-hidden="true" />
          </div>
        </div>
        {inBook && card && endCard && <div className="kb-card" onClick={() => setCard(false)}>{endCard}</div>}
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
            {efter}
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
