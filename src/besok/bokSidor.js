// The book look of the class reader: a scene is turned into blocks, and the
// blocks are cut into pages by measuring. Nothing here touches the DOM itself:
// `fits(blocks)` is handed in by the reader, which measures a hidden page.

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const paras = text => String(text || '').split(/\n{2,}/).map(p => p.trim()).filter(Boolean)

/** A scene -> blocks. `pages` are the template's own pages (split at |||). */
export function sceneBlocks({ title, pages = [], choices = [], emptyText = '' }) {
  const blocks = []
  if (title) blocks.push({ type: 'title', text: title })
  pages.forEach((page, i) => {
    if (i > 0) blocks.push({ type: 'break' })
    for (const p of paras(page)) blocks.push({ type: 'p', text: p })
  })
  if (!pages.some(p => paras(p).length) && emptyText) blocks.push({ type: 'empty', text: emptyText })
  if (choices.length) blocks.push({ type: 'choices', choices })
  return blocks
}

export function blockHTML(b) {
  if (b.type === 'title') return `<h1 class="kb-title">${esc(b.text)}</h1>`
  if (b.type === 'p') return `<p${b.cont ? ' class="kb-cont"' : ''}>${esc(b.text).replace(/\n/g, '<br>')}</p>`
  if (b.type === 'empty') return `<p class="kb-empty">${esc(b.text)}</p>`
  if (b.type === 'cover') return `<div class="kb-cover"><h1>${esc(b.title)}</h1>${b.by ? `<div>${esc(b.by)}</div>` : ''}</div>`
  if (b.type === 'choices') {
    return `<div class="kb-choices">${b.choices.map((c, i) =>
      `<button type="button" data-choice="${i}"><span>${i + 1}</span>${esc(c.label)}</button>`).join('')}</div>`
  }
  return ''
}

export const pageHTML = blocks => blocks.map(blockHTML).join('')

const words = s => s.split(/\s+/).filter(Boolean).length
const MIN_SPLIT = 8 // words on each side when a paragraph is shared between two pages

/** The longest run of words from the start of `text` that fits after `before`. */
function splitToFit(block, fits, before = []) {
  const tokens = block.text.split(/(\s+)/)
  let lo = 1, hi = tokens.length - 1, best = 0
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (fits([...before, { ...block, text: tokens.slice(0, mid).join('').trimEnd() }])) { best = mid; lo = mid + 1 } else hi = mid - 1
  }
  const head = tokens.slice(0, best).join('').trimEnd()
  const tail = tokens.slice(best).join('').trimStart()
  return head && tail ? [head, tail] : null
}

/**
 * blocks -> pages (arrays of blocks). A block that does not fit moves to the
 * next page; a long paragraph is shared between the pages, split between words.
 */
export function paginate(blocks, fits) {
  const pages = []
  let cur = []
  const close = () => { if (cur.length) { pages.push(cur); cur = [] } }
  const queue = [...blocks]
  let guard = 0
  while (queue.length && guard++ < 5000) {
    const b = queue.shift()
    if (b.type === 'break') { close(); continue }
    if (fits([...cur, b])) { cur.push(b); continue }
    if (cur.length) {
      // Like a printed book: a long paragraph starts here and goes on overleaf.
      const share = b.type === 'p' ? splitToFit(b, fits, cur) : null
      if (share && words(share[0]) >= MIN_SPLIT && words(share[1]) >= MIN_SPLIT) {
        cur.push({ ...b, text: share[0] })
        close()
        queue.unshift({ ...b, text: share[1], cont: true })
      } else { close(); queue.unshift(b) }
      continue
    }
    const parts = b.type === 'p' ? splitToFit(b, fits) : null
    if (parts) {
      pages.push([{ ...b, text: parts[0] }])
      queue.unshift({ ...b, text: parts[1], cont: true })
      continue
    }
    pages.push([b]) // cannot be made smaller: it gets a page of its own
  }
  close()
  return pages
}

/** pages -> spreads of [left, right]. */
export function toSpreads(pages) {
  const out = []
  for (let i = 0; i < pages.length; i += 2) out.push([pages[i] || [], pages[i + 1] || []])
  return out.length ? out : [[[], []]]
}
