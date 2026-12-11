import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { type ProxyOptions, defineConfig } from 'vite'

// Proxy al backend local: mismo origen → las cookies httpOnly funcionan sin CORS.
// serverless-offline no soporta Set-Cookie con atributos, así que en local el backend
// las envía como X-Set-Cookie-N y aquí se convierten de vuelta en Set-Cookie.
const proxyTo = (port: number, prefix: string): ProxyOptions => ({
  target: `http://127.0.0.1:${port}`,
  changeOrigin: true,
  rewrite: (path: string) => path.replace(new RegExp(`^${prefix}`), ''),
  configure: (proxy) => {
    proxy.on('proxyRes', (proxyRes) => {
      const keys = Object.keys(proxyRes.headers).filter(key => key.startsWith('x-set-cookie-')).sort()
      if (keys.length === 0) return
      const cookies = keys.map((key) => {
        const value = String(proxyRes.headers[key])
        delete proxyRes.headers[key]
        return value
      })
      proxyRes.headers['set-cookie'] = [...(proxyRes.headers['set-cookie'] ?? []), ...cookies]
    })
  }
})

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) }
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api/core': proxyTo(3001, '/api/core'),
      '/api/copilot': proxyTo(3002, '/api/copilot'),
      '/api/billing': proxyTo(3003, '/api/billing')
    }
  }
})
