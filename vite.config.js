import { statSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

function policeApi() {
  let loaded = null
  return {
    name: 'police-api',
    configureServer(server) {
      server.middlewares.use('/api/police-notices', async (req, res) => {
        const file = resolve(server.config.root, 'api/police-notices.js')
        const mtime = statSync(file).mtimeMs
        if (!loaded || loaded.mtime !== mtime) {
          const imported = await import(`${pathToFileURL(file).href}?v=${mtime}`)
          loaded = { mtime, handler: imported.default }
        }
        await loaded.handler(req, res)
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), policeApi()],
})
