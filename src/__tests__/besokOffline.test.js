import { filesFor, offlineHtml } from '../../besokOffline.build.js'
import { rememberUid, rememberedUid, forgetUid } from '../besok/offline.js'

const bundle = {
  'assets/index.js': { imports: [], dynamicImports: ['assets/App.js'], viteMetadata: { importedCss: new Set(['assets/index.css']), importedAssets: new Set() } },
  'assets/Besok.js': { imports: ['assets/index.js', 'assets/Reader.js'] },
  'assets/Reader.js': { imports: ['assets/index.js'], viteMetadata: { importedCss: new Set(['assets/Reader.css']), importedAssets: new Set(['assets/bok.jpg', 'assets/oswald.woff2']) } },
  'assets/App.js': { imports: ['assets/index.js'] },
}

test('lists every file the visit centre needs, and nothing from the main tool', () => {
  expect(filesFor(bundle, ['assets/index.js', 'assets/Besok.js'])).toEqual([
    '/assets/Besok.js', '/assets/Reader.css', '/assets/Reader.js', '/assets/bok.jpg',
    '/assets/index.css', '/assets/index.js', '/assets/oswald.woff2',
  ])
})

test('the offline page has no links to Google Fonts but keeps its own files', () => {
  const html = '<head>\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link href="https://fonts.googleapis.com/css2?family=Inter" rel="stylesheet">\n<link rel="stylesheet" href="/assets/index.css"></head>'
  expect(offlineHtml(html)).toBe('<head>\n<link rel="stylesheet" href="/assets/index.css"></head>')
})

test('remembers who has logged in on this computer', () => {
  localStorage.clear()
  expect(rememberedUid()).toBe('')
  rememberUid('abc')
  expect(rememberedUid()).toBe('abc')
  forgetUid()
  expect(rememberedUid()).toBe('')
  expect(rememberedUid({ getItem() { throw new Error('blocked') } })).toBe('')
})
