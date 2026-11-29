import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import appAdsHandler from './api/app-ads.js'

function serveAppAdsMiddleware(mode) {
  const env = loadEnv(mode, process.cwd(), '')
  if (env.VITE_FIREBASE_PROJECT_ID && !process.env.VITE_FIREBASE_PROJECT_ID) {
    process.env.VITE_FIREBASE_PROJECT_ID = env.VITE_FIREBASE_PROJECT_ID
  }
  if (env.VITE_FIREBASE_DATABASE_ID && !process.env.VITE_FIREBASE_DATABASE_ID) {
    process.env.VITE_FIREBASE_DATABASE_ID = env.VITE_FIREBASE_DATABASE_ID
  }

  return async (req, res, next) => {
    const reqPath = (req.url || '').split('?')[0]
    if (reqPath !== '/app-ads.txt' && reqPath !== '/ads.txt') {
      next()
      return
    }
    const compatRes = {
      status(code) {
        res.statusCode = code
        return compatRes
      },
      setHeader(name, value) {
        res.setHeader(name, value)
      },
      send(body) {
        res.end(body)
      },
      end(body) {
        res.end(body)
      },
    }
    await appAdsHandler(req, compatRes)
  }
}

function appAdsPlugin(mode) {
  return {
    name: 'toro-app-ads-txt',
    configureServer(server) {
      server.middlewares.use(serveAppAdsMiddleware(mode))
    },
    configurePreviewServer(server) {
      server.middlewares.use(serveAppAdsMiddleware(mode))
    },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), appAdsPlugin(mode)],
  build: {
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('@firebase/auth') || id.includes('firebase/auth')) {
            return 'vendor-firebase-auth'
          }
          if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) {
            return 'vendor-firebase'
          }
          if (
            id.includes('node_modules/react/') ||
            id.includes('node_modules/react-dom/') ||
            id.includes('node_modules/react-router')
          ) {
            return 'vendor-react'
          }
          return undefined
        },
      },
    },
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
    fs: {
      allow: ['..'],
    },
  },
}))
