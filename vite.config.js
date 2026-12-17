import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

function policeApi() {
  return {
    name: 'police-api',
    configureServer(server) {
      server.middlewares.use('/api/police-notices', async (req, res) => {
        const href = pathToFileURL(resolve(server.config.root, 'api/police-notices.js')).href
        const { default: handler } = await import(href)
        await handler(req, res)
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), policeApi()],
})
