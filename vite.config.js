import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { execSync } from 'child_process'
import { readFileSync } from 'fs'
import besokOffline from './besokOffline.build.js'

const pkg = JSON.parse(readFileSync('./package.json', 'utf-8'))
let gitHash = 'unknown'
try {
  gitHash = execSync('git rev-parse --short HEAD').toString().trim()
} catch { /* no git available in this environment */ }

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), besokOffline()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __GIT_HASH__: JSON.stringify(gitHash),
  },
})
