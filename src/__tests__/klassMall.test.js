import fs from 'fs'
import path from 'path'
import { parseKlassMall, parseFrontmatter, endNodeId, mallVars, checkKlassMall } from '../besok/klassMall.js'
import { applyVars, listVars } from '../besok/storyVars.js'
import { parseRoute } from '../routing.js'

const MD = `---
titel: Prov
klass: 2C
larare: Moa
---

#300 Början

{{klass}} satt och ritade.

|||

– Snart rast, sa {{larare}}.

Tittar de ut? → [#302]

Frågar de {{larare}}? → [#302]

#302 Fönstret

Något hände i {{stad}}.

Vad gör klassen? → [#320]

#320 Slutet
`

describe('storyVars', () => {
  test('fills in known variables and leaves unknown ones visible', () => {
    expect(applyVars('{{klass}} och {{larare}} i {{stad}}', { klass: '4B', larare: 'Åsa' })).toBe('4B och Åsa i {{stad}}')
  })
  test('an empty value counts as missing', () => {
    expect(applyVars('{{klass}}', { klass: '  ' })).toBe('{{klass}}')
  })
  test('tolerates spaces and case, trims values', () => {
    expect(applyVars('{{ Klass }}', { klass: ' 4B ' })).toBe('4B')
  })
  test('lists variables once, in order', () => {
    expect(listVars('{{b}} {{a}} {{b}}')).toEqual(['b', 'a'])
  })
})

describe('parseKlassMall', () => {
  const mall = parseKlassMall(MD)
  test('reads frontmatter: title apart, the rest as defaults', () => {
    expect(mall.titel).toBe('Prov')
    expect(mall.defaults).toEqual({ klass: '2C', larare: 'Moa' })
    expect(parseFrontmatter('ingen frontmatter').meta).toEqual({})
  })
  test('splits scenes, pages and labelled choices', () => {
    expect(mall.nodes.map(n => n.id)).toEqual(['300', '302', '320'])
    expect(mall.nodes[0].pages).toEqual(['{{klass}} satt och ritade.', '– Snart rast, sa {{larare}}.'])
    expect(mall.nodes[0].choices).toEqual([
      { label: 'Tittar de ut?', to: '302' },
      { label: 'Frågar de {{larare}}?', to: '302' },
    ])
  })
  test('two choices may lead to the same scene', () => {
    expect(mall.nodes[0].choices.filter(c => c.to === '302')).toHaveLength(2)
  })
  test('the empty last scene is where the class writes', () => {
    expect(endNodeId(mall)).toBe('320')
    expect(mall.nodes[2].pages).toEqual([])
  })
  test('finds the variables the text uses, labels included', () => {
    expect(mallVars(mall)).toEqual(['klass', 'larare', 'stad'])
  })
  test('a sound story has no problems', () => {
    expect(checkKlassMall(mall)).toEqual([])
  })
  test('reports broken links, unreachable scenes and a missing end', () => {
    const bad = parseKlassMall('#300 A\n\nText\n\nVidare → [#999]\n\n#310 B\n\nText\n')
    const p = checkKlassMall(bad).join(' | ')
    expect(p).toMatch(/#999, som inte finns/)
    expect(p).toMatch(/#310 går inte att nå/)
    expect(p).toMatch(/ingen tom slutscen/)
  })
})

describe('the templates that ship with the app', () => {
  const dir = path.join(__dirname, '..', 'besok', 'mallar')
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.md'))
  test('there is at least one', () => { expect(files.length).toBeGreaterThan(0) })
  test.each(files)('%s is sound and its end scene is empty', file => {
    const mall = parseKlassMall(fs.readFileSync(path.join(dir, file), 'utf8'))
    expect(mall.titel).not.toBe('')
    expect(checkKlassMall(mall)).toEqual([])
    const end = mall.nodes.find(n => n.id === endNodeId(mall))
    expect(end.pages).toEqual([]) // one class's ending must never ship in a template
    // no class's own names in the text: only variables
    const text = JSON.stringify(mall.nodes)
    // (plats and gata can be everyday words such as "Matsalen", so they are not checked)
    for (const k of ['klass', 'larare', 'skola', 'stad']) {
      if (mall.defaults[k]) expect(text.includes(mall.defaults[k])).toBe(false)
    }
  })
})

test('/besok is its own route', () => {
  expect(parseRoute('/besok')).toEqual({ name: 'besok' })
  expect(parseRoute('/besok/', 'verkstaden.olabelin.se')).toEqual({ name: 'besok' })
})
