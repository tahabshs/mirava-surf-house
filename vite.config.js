import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

/** `npm run dev` runs the booking server inside Vite, so one command starts everything. */
const bookingServer = () => ({
  name: 'booking-server',
  apply: 'serve',
  async configureServer(server) {
    process.env.LOCAL_PORT ||= String(server.config.server.port || 5173) // links in test e-mails open this server
    const { createApp, startJobs } = await import('./server/app.js')
    const app = createApp()
    const stop = startJobs()
    server.httpServer?.once('close', stop)
    server.middlewares.use((req, res, next) => (/^\/(api|uploads|calendar)\//.test(req.url) ? app(req, res, next) : next()))
  },
  async transformIndexHtml(html, { originalUrl, path }) {
    const { renderHtml } = await import('./server/site.js')
    return renderHtml(html, originalUrl || path, 'http://localhost:5173')
  },
})

export default defineConfig({
  plugins: [react(), bookingServer()],
  server: { watch: { ignored: ['**/data/**'] } },
})
