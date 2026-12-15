import { createHash } from 'crypto'

// Build step for the offline visit centre: lists every file /besok needs, so
// public/besok-sw.js can keep a complete copy on the computer.

/** Files reachable from the given chunks, without following lazy imports. */
export function filesFor(bundle, starts) {
  const files = new Set()
  const walk = name => {
    const chunk = bundle[name]
    if (!chunk || files.has(name)) return
    files.add(name)
    for (const f of chunk.viteMetadata?.importedCss || []) files.add(f)
    for (const f of chunk.viteMetadata?.importedAssets || []) files.add(f)
    for (const f of chunk.imports || []) walk(f)
  }
  starts.forEach(walk)
  return [...files].map(f => `/${f}`).sort()
}

/** The page without the links to Google Fonts: the visit centre does not use
 *  them, and on a poor network they would hold up the whole page. */
export function offlineHtml(html) {
  return html.replace(/\s*<link[^>]*fonts\.(googleapis|gstatic)\.com[^>]*>/g, '')
}

export default function besokOffline() {
  return {
    name: 'besok-offline',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const chunks = Object.values(bundle).filter(f => f.type === 'chunk')
        const entry = chunks.find(c => c.isEntry)
        const besok = chunks.find(c => c.facadeModuleId?.endsWith('/src/besok/BesokApp.jsx'))
        // The PDF maker is loaded when asked for, but must be there without a network.
        const pdf = chunks.find(c => Object.keys(c.modules).some(m => m.endsWith('/src/besok/pdf.js')))
        const page = bundle['index.html']
        if (!entry || !besok || !pdf || !page) this.error('besok-offline: hittar inte besöksdelen i bygget')
        const html = offlineHtml(String(page.source))
        const files = filesFor(bundle, [entry.fileName, besok.fileName, pdf.fileName])
        const version = createHash('sha256').update(html + files.join()).digest('hex').slice(0, 12)
        this.emitFile({ type: 'asset', fileName: 'besok-files.json', source: JSON.stringify({ version, files, html }) })
      },
    },
  }
}
