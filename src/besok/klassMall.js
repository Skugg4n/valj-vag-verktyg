// Class story templates ("klassberättelser"), the format Ola writes them in:
//
//   ---
//   titel: Super
//   klass: 2C
//   ---
//   #300 Teckningarna
//   Text ...
//   |||                      <- page break
//   More text ...
//   Tittar de ut? → [#302]   <- a choice with its own label
//   #320 Slutet              <- empty: written together with the class
//
// Unlike the workshop format a choice carries its own label, and two choices
// may lead to the same scene. That is why class stories have their own
// parser and reader instead of going through sceneRefs.

import { listVars } from './storyVars.js'

const HEAD_RE = /^#(\d{3})\s+(.*)$/
const CHOICE_RE = /^(.*?)\s*(?:→|->)\s*\[#(\d{3})\]\s*$/
const PAGE_BREAK = '|||'

export function parseFrontmatter(md) {
  const src = String(md || '').replace(/^\uFEFF/, '')
  const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/)
  if (!m) return { meta: {}, body: src }
  const meta = {}
  for (const line of m[1].split(/\r?\n/)) {
    const i = line.indexOf(':')
    if (i > 0) meta[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim()
  }
  return { meta, body: src.slice(m[0].length) }
}

function tidy(lines) {
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

/** md -> { titel, defaults, nodes: [{ id, title, pages: [text], choices: [{ label, to }] }] } */
export function parseKlassMall(md) {
  const { meta, body } = parseFrontmatter(md)
  const { titel = '', ...defaults } = meta
  const nodes = []
  let node = null
  let page = []
  const closePage = () => {
    if (!node) return
    const text = tidy(page)
    if (text) node.pages.push(text)
    page = []
  }
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.replace(/\s+$/, '')
    const head = line.match(HEAD_RE)
    if (head) {
      closePage()
      node = { id: head[1], title: head[2].trim(), pages: [], choices: [] }
      nodes.push(node)
      continue
    }
    if (!node) continue
    if (line.trim() === PAGE_BREAK) { closePage(); continue }
    const choice = line.match(CHOICE_RE)
    if (choice) { node.choices.push({ label: choice[1].trim() || 'Fortsätt', to: choice[2] }); continue }
    page.push(line)
  }
  closePage()
  return { titel, defaults, nodes }
}

/** The scene the class writes: the last scene without text and without choices. */
export function endNodeId(mall) {
  const empty = (mall.nodes || []).filter(n => n.pages.length === 0 && n.choices.length === 0)
  return empty.length ? empty[empty.length - 1].id : null
}

/** Every variable the story text uses. */
export function mallVars(mall) {
  const all = (mall.nodes || []).map(n => [n.title, ...n.pages, ...n.choices.map(c => c.label)].join('\n')).join('\n')
  return listVars(all)
}

/** Problems worth knowing before standing in front of a class. */
export function checkKlassMall(mall) {
  const problems = []
  const ids = new Set()
  for (const n of mall.nodes || []) {
    if (ids.has(n.id)) problems.push(`Scen #${n.id} finns två gånger.`)
    ids.add(n.id)
  }
  for (const n of mall.nodes || []) {
    for (const c of n.choices) {
      if (!ids.has(c.to)) problems.push(`Valet "${c.label}" i #${n.id} leder till #${c.to}, som inte finns.`)
    }
  }
  if (!(mall.nodes || []).length) problems.push('Berättelsen har inga scener.')
  const end = endNodeId(mall)
  if (!end) problems.push('Det finns ingen tom slutscen att skriva i.')
  const reached = new Set()
  const start = mall.nodes?.[0]?.id
  const walk = id => {
    if (!id || reached.has(id)) return
    reached.add(id)
    const n = mall.nodes.find(x => x.id === id)
    if (n) n.choices.forEach(c => walk(c.to))
  }
  walk(start)
  for (const n of mall.nodes || []) {
    if (!reached.has(n.id)) problems.push(`Scen #${n.id} går inte att nå från början.`)
    if (n.id !== end && n.pages.length && n.choices.length === 0) problems.push(`Scen #${n.id} har text men inget val vidare.`)
  }
  return problems
}
