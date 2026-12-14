import { sceneBlocks, paginate, toSpreads, blockHTML, pageHTML } from '../besok/bokSidor.js'

// A fake page: every block costs lines, a page holds `max`.
const cost = b => (b.type === 'title' ? 2 : b.type === 'choices' ? b.choices.length : Math.ceil(b.text.split(/\s+/).length / 5))
const fitsIn = max => blocks => blocks.reduce((n, b) => n + cost(b), 0) <= max

describe('sceneBlocks', () => {
  test('title, paragraphs, a break per ||| and the choices last', () => {
    const b = sceneBlocks({ title: 'Hålet', pages: ['Ett.\n\nTvå.', 'Tre.'], choices: [{ label: 'Ja', to: '302' }] })
    expect(b.map(x => x.type)).toEqual(['title', 'p', 'p', 'break', 'p', 'choices'])
  })
  test('an empty scene gets the placeholder text', () => {
    expect(sceneBlocks({ title: 'Slutet', pages: [], emptyText: 'Här skriver vi.' }).map(x => x.type)).toEqual(['title', 'empty'])
  })
})

describe('paginate', () => {
  test('a break forces a new page', () => {
    const pages = paginate(sceneBlocks({ title: 'A', pages: ['ett', 'två'] }), fitsIn(99))
    expect(pages.length).toBe(2)
    expect(pages[1][0].text).toBe('två')
  })
  test('text runs over as many pages as it needs and nothing is lost', () => {
    const text = Array.from({ length: 30 }, (_, i) => `Stycke ${i} med några ord till här.`).join('\n\n')
    const pages = paginate(sceneBlocks({ title: 'Slutet', pages: [text] }), fitsIn(6))
    expect(pages.length).toBeGreaterThan(4)
    expect(pages.flat().filter(b => b.type === 'p').length).toBe(30)
    for (const p of pages) expect(fitsIn(6)(p)).toBe(true)
  })
  test('a paragraph taller than a page is split between words, in order', () => {
    const words = Array.from({ length: 100 }, (_, i) => `ord${i}`)
    const pages = paginate([{ type: 'p', text: words.join(' ') }], fitsIn(4))
    expect(pages.length).toBe(5)
    expect(pages.flat().map(b => b.text).join(' ')).toBe(words.join(' '))
    expect(pages[1][0].cont).toBe(true)
  })
  test('a long paragraph starts under the title and goes on overleaf', () => {
    const ws = Array.from({ length: 60 }, (_, i) => `ord${i}`)
    const pages = paginate(sceneBlocks({ title: 'Slutet', pages: [ws.join(' ')] }), fitsIn(6))
    expect(pages[0].map(b => b.type)).toEqual(['title', 'p'])
    expect(pages.flat().filter(b => b.type === 'p').map(b => b.text).join(' ')).toBe(ws.join(' '))
  })
  test('a short paragraph is never cut in two', () => {
    const pages = paginate([{ type: 'p', text: 'a b c d e f g h i j k l m n o' }, { type: 'p', text: 'ett två tre fyra fem sex sju åtta nio tio' }], fitsIn(4))
    expect(pages.map(p => p.length)).toEqual([1, 1])
  })
  test('choices that do not fit move to the next page together', () => {
    const blocks = sceneBlocks({ title: 'A', pages: ['ett två tre fyra fem sex sju åtta nio tio'], choices: [{ label: 'x', to: '1' }, { label: 'y', to: '2' }] })
    const pages = paginate(blocks, fitsIn(5))
    expect(pages[pages.length - 1][0].type).toBe('choices')
  })
  test('a block that can never fit still gets a page', () => {
    expect(paginate([{ type: 'title', text: 'Lång' }], () => false)).toEqual([[{ type: 'title', text: 'Lång' }]])
  })
})

describe('toSpreads and html', () => {
  test('pages pair up, an odd last page gets an empty right side', () => {
    expect(toSpreads([[1], [2], [3]])).toEqual([[[1], [2]], [[3], []]])
    expect(toSpreads([])).toEqual([[[], []]])
  })
  test('text is escaped and choices carry their index', () => {
    expect(blockHTML({ type: 'p', text: '<b>Åsa</b>\nny rad' })).toBe('<p>&lt;b&gt;Åsa&lt;/b&gt;<br>ny rad</p>')
    expect(pageHTML([{ type: 'choices', choices: [{ label: 'Ut "nu"?', to: '302' }] }])).toContain('data-choice="0"><span>1</span>Ut &quot;nu&quot;?')
  })
})
