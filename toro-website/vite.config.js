import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import appAdsHandler from './api/app-ads.js'
import verifyHandler from './api/verify.js'

const GOOGLE_VERIFY_PATH_REGEX = /^\/google[a-zA-Z0-9_-]{4,64}\.html$/

function serveVerificationMiddleware(mode) {
  const env = loadEnv(mode, process.cwd(), '')
  if (env.VITE_FIREBASE_PROJECT_ID && !process.env.VITE_FIREBASE_PROJECT_ID) {
    process.env.VITE_FIREBASE_PROJECT_ID = env.VITE_FIREBASE_PROJECT_ID
  }
  if (env.VITE_FIREBASE_DATABASE_ID && !process.env.VITE_FIREBASE_DATABASE_ID) {
    process.env.VITE_FIREBASE_DATABASE_ID = env.VITE_FIREBASE_DATABASE_ID
  }
  if (env.GOOGLE_SITE_VERIFICATION && !process.env.GOOGLE_SITE_VERIFICATION) {
    process.env.GOOGLE_SITE_VERIFICATION = env.GOOGLE_SITE_VERIFICATION
  }

  return async (req, res, next) => {
    const reqPath = (req.url || '').split('?')[0]
    const isAppAds = reqPath === '/app-ads.txt' || reqPath === '/ads.txt'
    const isGoogleVerify = GOOGLE_VERIFY_PATH_REGEX.test(reqPath)

    if (!isAppAds && !isGoogleVerify) {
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

    if (isAppAds) {
      await appAdsHandler(req, compatRes)
      return
    }
    await verifyHandler(req, compatRes)
  }
}

function appAdsPlugin(mode) {
  return {
    name: 'toro-verification-endpoints',
    configureServer(server) {
      server.middlewares.use(serveVerificationMiddleware(mode))
    },
    configurePreviewServer(server) {
      server.middlewares.use(serveVerificationMiddleware(mode))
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
