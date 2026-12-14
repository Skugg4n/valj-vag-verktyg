// The class story templates that ship with the app. Add a .md file in
// ./mallar and it shows up here. (Vite only: tests read the files directly.)
import { parseKlassMall } from './klassMall.js'

const files = import.meta.glob('./mallar/*.md', { query: '?raw', import: 'default', eager: true })

export const MALLAR = Object.entries(files)
  .map(([path, md]) => ({ id: path.replace(/^.*\/|\.md$/g, ''), md, ...parseKlassMall(md) }))
  .sort((a, b) => a.titel.localeCompare(b.titel, 'sv'))
