import fs from 'node:fs'
import path from 'node:path'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import appAdsHandler from './api/app-ads.js'
import verifyHandler from './api/verify.js'
import policyHandler from './api/policy.js'
import { defaultSiteContent } from './src/data/defaultSiteContent.js'

const SITE_ORIGIN = 'https://torostudio.online'
const GOOGLE_VERIFY_PATH_REGEX = /^\/google[a-zA-Z0-9_-]{4,64}\.html$/
const POLICY_ROUTE_REGEX = /^\/(p|policy)\/.+$/

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function normalizeGscToken(raw) {
  if (typeof raw !== 'string') return ''
  const trimmed = raw.trim()
  if (!trimmed || /^google.*\.html$/i.test(trimmed)) return ''
  const contentMatch = trimmed.match(/content\s*=\s*["']([^"']+)["']/i)
  const candidate = (contentMatch ? contentMatch[1] : trimmed)
    .replace(/^google-site-verification\s*[:=]\s*/i, '')
    .trim()
  return /^[a-zA-Z0-9_-]{8,64}$/.test(candidate) ? candidate : ''
}

function buildRouteSpecs() {
  const { home, about, publishing, contact, privacyPolicy, terms } = defaultSiteContent

  const navHtml = `
    <nav aria-label="Toro Studio navigation" style="margin-top:24px;padding-top:16px;border-top:1px solid #E2EAE6;display:flex;gap:16px;flex-wrap:wrap;">
      <a href="/">Home</a>
      <a href="/about">About</a>
      <a href="/publishing">Publishing</a>
      <a href="/contact">Contact</a>
      <a href="/privacy-policy">Privacy Policy</a>
      <a href="/terms">Terms &amp; Conditions</a>
      <a href="/app-ads.txt">app-ads.txt</a>
    </nav>
  `

  return [
    {
      path: '/',
      title: 'Toro — Indie Mobile Game Studio in Bangladesh',
      description:
        'Toro is an independent game studio in Bangladesh crafting lightweight Android and FireOS games for Google Play and Amazon Appstore. Explore our studio.',
      bodyHtml: `
        <main style="max-width:780px;margin:48px auto;padding:0 24px;font-family:system-ui,-apple-system,sans-serif;line-height:1.7;color:#223B40;">
          <p>${escapeHtml(home.kicker)}</p>
          <h1>${escapeHtml(home.title)}</h1>
          <p>${escapeHtml(home.lead)}</p>
          ${(home.bodyParagraphs || []).map((p) => `<p>${escapeHtml(p)}</p>`).join('\n')}
          <p><strong>Location:</strong> ${escapeHtml(home.location)} &middot; <strong>Platforms:</strong> ${escapeHtml(home.platforms)} &middot; <strong>Email:</strong> <a href="mailto:${escapeHtml(home.email)}">${escapeHtml(home.email)}</a></p>
          ${navHtml}
        </main>
      `,
    },
    {
      path: '/about',
      title: 'About Toro — Independent Mobile Game Studio',
      description:
        'Learn how Toro builds accessible, responsive mobile games from Rangpur, Bangladesh for global players on Google Play Store and Amazon Appstore.',
      bodyHtml: `
        <main style="max-width:780px;margin:48px auto;padding:0 24px;font-family:system-ui,-apple-system,sans-serif;line-height:1.7;color:#223B40;">
          <p>${escapeHtml(about.kicker)}</p>
          <h1>${escapeHtml(about.title)}</h1>
          <p>${escapeHtml(about.lead)}</p>
          ${(about.bodyParagraphs || []).map((p) => `<p>${escapeHtml(p)}</p>`).join('\n')}
          ${navHtml}
        </main>
      `,
    },
    {
      path: '/publishing',
      title: 'Publishing Standards — Toro Indie Game Studio',
      description:
        "Discover Toro's mobile game engineering standards, fast 60fps performance practices, and store compliance for Google Play and Amazon Appstore.",
      bodyHtml: `
        <main style="max-width:780px;margin:48px auto;padding:0 24px;font-family:system-ui,-apple-system,sans-serif;line-height:1.7;color:#223B40;">
          <p>${escapeHtml(publishing.kicker)}</p>
          <h1>${escapeHtml(publishing.title)}</h1>
          <p>${escapeHtml(publishing.lead)}</p>
          ${(publishing.bodyParagraphs || []).map((p) => `<p>${escapeHtml(p)}</p>`).join('\n')}
          ${navHtml}
        </main>
      `,
    },
    {
      path: '/contact',
      title: 'Contact Toro Studio — Player & Store Support',
      description:
        'Contact Toro Studio in Rangpur, Bangladesh for mobile game player support, feedback, privacy inquiries, or publishing partnership questions.',
      bodyHtml: `
        <main style="max-width:780px;margin:48px auto;padding:0 24px;font-family:system-ui,-apple-system,sans-serif;line-height:1.7;color:#223B40;">
          <p>${escapeHtml(contact.kicker)}</p>
          <h1>${escapeHtml(contact.title)}</h1>
          <p>${escapeHtml(contact.lead)}</p>
          <p><strong>Studio Email:</strong> <a href="mailto:${escapeHtml(contact.email)}">${escapeHtml(contact.email)}</a></p>
          <p><strong>Location:</strong> ${escapeHtml(contact.location)}</p>
          <p><strong>Storefronts:</strong> ${escapeHtml(contact.platforms)}</p>
          ${navHtml}
        </main>
      `,
    },
    {
      path: '/privacy-policy',
      title: 'Studio Privacy Policy — Toro Mobile Games',
      description:
        'Read the official Studio Privacy Policy for Toro mobile games on Google Play Store and Amazon Appstore, including Google AdMob data practices.',
      bodyHtml: `
        <main style="max-width:780px;margin:48px auto;padding:0 24px;font-family:system-ui,-apple-system,sans-serif;line-height:1.7;color:#223B40;">
          <p>${escapeHtml(privacyPolicy.kicker)} &middot; Last updated: ${escapeHtml(privacyPolicy.lastUpdated)}</p>
          <h1>${escapeHtml(privacyPolicy.title)}</h1>
          <p>${escapeHtml(privacyPolicy.lead)}</p>
          ${(privacyPolicy.bodyParagraphs || []).map((p) => `<p>${escapeHtml(p)}</p>`).join('\n')}
          <p>Google Partner Data Policy: <a href="https://policies.google.com/technologies/partner-sites">policies.google.com/technologies/partner-sites</a></p>
          <p><strong>Contact Email:</strong> <a href="mailto:${escapeHtml(contact.email)}">${escapeHtml(contact.email)}</a> &middot; <strong>Location:</strong> ${escapeHtml(contact.location)}</p>
          ${navHtml}
        </main>
      `,
    },
    {
      path: '/terms',
      title: 'Terms & Conditions — Toro Mobile Game Studio',
      description:
        'Review the Terms and Conditions governing your use of Toro mobile games, Android releases, Amazon Appstore titles, and studio services.',
      bodyHtml: `
        <main style="max-width:780px;margin:48px auto;padding:0 24px;font-family:system-ui,-apple-system,sans-serif;line-height:1.7;color:#223B40;">
          <p>${escapeHtml(terms.kicker)} &middot; Last updated: ${escapeHtml(terms.lastUpdated)}</p>
          <h1>${escapeHtml(terms.title)}</h1>
          <p>${escapeHtml(terms.lead)}</p>
          ${(terms.bodyParagraphs || []).map((p) => `<p>${escapeHtml(p)}</p>`).join('\n')}
          <p><strong>Contact Email:</strong> <a href="mailto:${escapeHtml(contact.email)}">${escapeHtml(contact.email)}</a> &middot; <strong>Location:</strong> ${escapeHtml(contact.location)}</p>
          ${navHtml}
        </main>
      `,
    },
  ]
}

function renderHtmlForRoute(baseHtml, route, gscToken) {
  const canonicalUrl = `${SITE_ORIGIN}${route.path}`
  const safeTitle = escapeHtml(route.title)
  const safeDescription = escapeHtml(route.description)

  let html = baseHtml
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(
      /<meta\s+name="description"[\s\S]*?\/>/i,
      `<meta name="description" content="${safeDescription}" />`
    )
    .replace(
      /<link\s+rel="canonical"[\s\S]*?\/>/i,
      `<link rel="canonical" href="${canonicalUrl}" />`
    )
    .replace(
      /<meta\s+property="og:url"[\s\S]*?\/>/i,
      `<meta property="og:url" content="${canonicalUrl}" />`
    )
    .replace(
      /<meta\s+property="og:title"[\s\S]*?\/>/i,
      `<meta property="og:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+property="og:description"[\s\S]*?\/>/i,
      `<meta property="og:description" content="${safeDescription}" />`
    )
    .replace(
      /<meta\s+name="twitter:title"[\s\S]*?\/>/i,
      `<meta name="twitter:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+name="twitter:description"[\s\S]*?\/>/i,
      `<meta name="twitter:description" content="${safeDescription}" />`
    )
    .replace(/<noscript>[\s\S]*?<\/noscript>/gi, '')
    .replace('<div id="root"></div>', `<div id="root">${route.bodyHtml}</div>`)

  if (gscToken && !html.includes('name="google-site-verification"')) {
    html = html.replace(
      '</head>',
      `    <meta name="google-site-verification" content="${escapeHtml(gscToken)}" />\n  </head>`
    )
  }

  return html
}

function toroSeoPrerenderPlugin(mode) {
  const env = loadEnv(mode, process.cwd(), '')
  const gscToken = normalizeGscToken(
    process.env.GOOGLE_SITE_VERIFICATION || env.GOOGLE_SITE_VERIFICATION || ''
  )
  let outDir = 'dist'

  return {
    name: 'toro-seo-prerender',
    configResolved(config) {
      outDir = config.build.outDir || 'dist'
    },
    closeBundle() {
      const resolvedOutDir = path.resolve(process.cwd(), outDir)
      const indexFile = path.join(resolvedOutDir, 'index.html')
      if (!fs.existsSync(indexFile)) return

      const baseHtml = fs.readFileSync(indexFile, 'utf8')
      const routes = buildRouteSpecs()

      for (const route of routes) {
        const rendered = renderHtmlForRoute(baseHtml, route, gscToken)
        if (route.path === '/') {
          fs.writeFileSync(indexFile, rendered, 'utf8')
        } else {
          const cleanDir = route.path.replace(/^\/+/, '')
          const targetDir = path.join(resolvedOutDir, cleanDir)
          fs.mkdirSync(targetDir, { recursive: true })
          fs.writeFileSync(path.join(targetDir, 'index.html'), rendered, 'utf8')
        }
      }
    },
  }
}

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
    const isPolicyRoute = POLICY_ROUTE_REGEX.test(reqPath)

    if (!isAppAds && !isGoogleVerify && !isPolicyRoute) {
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
    if (isGoogleVerify) {
      await verifyHandler(req, compatRes)
      return
    }
    await policyHandler(req, compatRes)
  }
}

function verificationEndpointsPlugin(mode) {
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
  plugins: [react(), verificationEndpointsPlugin(mode), toroSeoPrerenderPlugin(mode)],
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
