const SITE_ORIGIN = 'https://torostudio.online'

const STARTER_GAME_POLICIES = {
  'toro-game-1': {
    slug: 'toro-game-1',
    docType: 'privacy',
    contentMode: 'structured',
    gameTitle: 'Toro Mobile Game',
    platforms: 'Google Play Store · Amazon Appstore',
    lastUpdated: 'November 2026',
    contactEmail: 'torostudio.official@gmail.com',
    studioLocation: 'Rangpur, Bangladesh',
    usesAdMob: true,
    usesUnityAds: false,
    usesAnalytics: true,
    directedAtChildrenUnder13: false,
    dataCollected: [
      'Device model, operating system version, and screen resolution',
      'Advertising ID (Google AAID / Amazon Advertising ID) for ad delivery and frequency capping',
      'Approximate region derived from IP address and anonymized crash or performance diagnostics',
      'Local game progress and settings saved on your device',
    ],
    summary:
      'This Privacy Policy applies exclusively to this game published by Toro. We collect only the technical and advertising identifiers required to run gameplay smoothly, prevent fraud, and support free access through third-party ad networks.',
  },
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function normalizeCustomPath(value) {
  if (typeof value !== 'string') return ''
  const withoutOrigin = value.trim().replace(/^https?:\/\/[^/]+/i, '')
  const withoutQuery = withoutOrigin.split(/[?#]/)[0]
  const segments = withoutQuery
    .toLowerCase()
    .split('/')
    .map((segment) =>
      segment
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/-{2,}/g, '-')
        .replace(/^-+|-+$/g, '')
    )
    .filter(Boolean)

  return segments.join('/').slice(0, 120)
}

function isValidPolicySlug(slug) {
  return (
    typeof slug === 'string' &&
    slug.length >= 2 &&
    slug.length <= 120 &&
    /^[a-z0-9_-]+$/.test(slug) &&
    !slug.startsWith('-') &&
    !slug.endsWith('-')
  )
}

function getCandidateDocIds(pathname) {
  const cleanPath = normalizeCustomPath(pathname)
  if (!cleanPath) return []

  const candidates = []
  const directDocId = cleanPath.replace(/\//g, '__').slice(0, 120)
  if (isValidPolicySlug(directDocId)) {
    candidates.push(directDocId)
  }

  if (cleanPath.startsWith('p/') || cleanPath.startsWith('policy/')) {
    const legacySlug = cleanPath.replace(/^(p|policy)\//, '').replace(/\//g, '-')
    if (isValidPolicySlug(legacySlug) && !candidates.includes(legacySlug)) {
      candidates.push(legacySlug)
    }
  }

  return candidates
}

function decodeFirestoreValue(val) {
  if (!val || typeof val !== 'object') return undefined
  if ('stringValue' in val) return val.stringValue
  if ('booleanValue' in val) return Boolean(val.booleanValue)
  if ('integerValue' in val) return Number(val.integerValue)
  if ('doubleValue' in val) return Number(val.doubleValue)
  if ('arrayValue' in val) {
    const values = val.arrayValue?.values || []
    return values.map(decodeFirestoreValue).filter((item) => item !== undefined)
  }
  return undefined
}

function decodeFirestoreDocument(fields = {}) {
  const result = {}
  for (const [key, rawVal] of Object.entries(fields)) {
    const decoded = decodeFirestoreValue(rawVal)
    if (decoded !== undefined) {
      result[key] = decoded
    }
  }
  return result
}

async function fetchPolicyByCandidates(candidates) {
  const projectId =
    process.env.VITE_FIREBASE_PROJECT_ID ||
    process.env.FIREBASE_PROJECT_ID ||
    ''
  const databaseId =
    process.env.VITE_FIREBASE_DATABASE_ID ||
    process.env.FIREBASE_DATABASE_ID ||
    '(default)'

  if (projectId) {
    for (const docId of candidates) {
      const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        projectId
      )}/databases/${encodeURIComponent(databaseId)}/documents/gamePolicies/${encodeURIComponent(
        docId
      )}`

      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 4500)

      try {
        const response = await fetch(endpoint, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        })
        if (response.ok) {
          const payload = await response.json()
          if (payload?.fields) {
            return {
              policy: decodeFirestoreDocument(payload.fields),
              envConfigured: true,
            }
          }
        }
      } catch {
        // Fall through to starter registry if available
      } finally {
        clearTimeout(timer)
      }
    }
  }

  for (const docId of candidates) {
    if (STARTER_GAME_POLICIES[docId]) {
      return {
        policy: STARTER_GAME_POLICIES[docId],
        envConfigured: Boolean(projectId),
      }
    }
  }

  return { policy: null, envConfigured: Boolean(projectId) }
}

function renderPolicyShell({ title, description, canonicalUrl, docLabel, bodyHtml }) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#FAFBF9" />
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <meta name="robots" content="noindex, nofollow" />
    <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
    <link rel="icon" type="image/png" href="/toro-logo.png" />
    <style>
      :root { color-scheme: light; }
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body {
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        background: #FAFBF9;
        color: #466166;
        line-height: 1.7;
      }
      .shell { min-height: 100vh; display: flex; flex-direction: column; }
      .topbar {
        background: #FFFFFF;
        border-bottom: 1px solid #E2EAE6;
        padding: 16px 24px;
      }
      .container { max-width: 780px; margin: 0 auto; width: 100%; }
      .topbar-inner {
        display: flex; align-items: center; justify-content: space-between;
        gap: 16px; flex-wrap: wrap;
      }
      .brand {
        display: inline-flex; align-items: center; gap: 10px;
        text-decoration: none; color: #223B40; font-weight: 700; font-size: 1.05rem;
      }
      .brand img { height: 34px; width: auto; }
      .doc-label { font-size: 0.875rem; font-weight: 500; color: #678085; }
      main { flex: 1; padding: 40px 24px 64px; }
      .card {
        background: #FFFFFF;
        border: 1px solid #E2EAE6;
        border-radius: 14px;
        padding: 36px;
      }
      .kicker {
        font-size: 0.8125rem; font-weight: 600; color: #158068;
        letter-spacing: 0.04em; text-transform: uppercase; margin-bottom: 8px;
      }
      h1 {
        font-size: 1.9rem; line-height: 1.25; color: #223B40;
        margin-bottom: 16px; font-weight: 700;
      }
      h2 {
        font-size: 1.15rem; color: #223B40; margin-top: 28px;
        margin-bottom: 10px; font-weight: 700;
      }
      p { margin-bottom: 14px; }
      ul { margin: 0 0 16px 22px; }
      li { margin-bottom: 8px; }
      a { color: #158068; font-weight: 500; }
      .plain-p { white-space: pre-line; }
      .contact-box {
        margin-top: 28px; padding-top: 20px; border-top: 1px solid #E2EAE6;
      }
      .nav-links {
        display: flex; gap: 16px; flex-wrap: wrap; margin-top: 20px;
      }
      footer {
        background: #EFF6F4; border-top: 1px solid #E2EAE6;
        padding: 18px 24px; font-size: 0.875rem; color: #678085;
      }
      @media (max-width: 640px) {
        .card { padding: 24px 20px; }
        h1 { font-size: 1.55rem; }
      }
    </style>
  </head>
  <body>
    <div class="shell">
      <header class="topbar">
        <div class="container topbar-inner">
          <a href="/" class="brand">
            <img src="/toro-logo.png" alt="Toro Studio logo" />
            <span>Toro</span>
          </a>
          <span class="doc-label">${escapeHtml(docLabel)}</span>
        </div>
      </header>
      <main>
        <div class="container">
          <article class="card">
            ${bodyHtml}
          </article>
        </div>
      </main>
      <footer>
        <div class="container">
          <span>&copy; ${new Date().getFullYear()} Toro Studio &middot; Rangpur, Bangladesh</span>
        </div>
      </footer>
    </div>
  </body>
</html>`
}

function renderPolicyHtml(policy, canonicalPath) {
  const docType = policy.docType === 'terms' ? 'terms' : 'privacy'
  const docLabel = docType === 'terms' ? 'Terms of Service' : 'Privacy Policy'
  const gameTitle = policy.gameTitle || 'Toro Mobile Game'
  const platforms = policy.platforms || 'Google Play Store · Amazon Appstore'
  const lastUpdated = policy.lastUpdated || 'November 2026'
  const contactEmail = policy.contactEmail || 'torostudio.official@gmail.com'
  const studioLocation = policy.studioLocation || 'Rangpur, Bangladesh'
  const canonicalUrl = `${SITE_ORIGIN}${canonicalPath}`

  if (policy.contentMode === 'html' && policy.htmlContent) {
    return policy.htmlContent
  }

  if (policy.contentMode === 'text' && policy.plainText) {
    const paragraphs = String(policy.plainText)
      .replace(/\r\n/g, '\n')
      .split(/\n{2,}/)
      .map((block) => block.trim())
      .filter(Boolean)

    const bodyHtml = `
      <p class="kicker">Last updated: ${escapeHtml(lastUpdated)}</p>
      <h1>${escapeHtml(docLabel)} for ${escapeHtml(gameTitle)}</h1>
      ${paragraphs.map((p) => `<p class="plain-p">${escapeHtml(p)}</p>`).join('\n')}
      <div class="contact-box">
        <p>
          <strong>Developer:</strong> Toro<br />
          <strong>Email:</strong> <a href="mailto:${escapeHtml(contactEmail)}">${escapeHtml(contactEmail)}</a><br />
          <strong>Location:</strong> ${escapeHtml(studioLocation)}
        </p>
      </div>
    `
    return renderPolicyShell({
      title: `${gameTitle} — ${docLabel} | Toro`,
      description: `${docLabel} for ${gameTitle} published by Toro Studio.`,
      canonicalUrl,
      docLabel: `${docLabel} · ${platforms}`,
      bodyHtml,
    })
  }

  if (docType === 'terms') {
    const adsSection =
      policy.usesAdMob || policy.usesUnityAds
        ? `
          <h2>3. In-Game Advertising</h2>
          <p><strong>${escapeHtml(gameTitle)}</strong> may display third-party advertisements (including ${
            policy.usesAdMob ? 'Google AdMob' : 'ad network partners'
          }) to keep gameplay accessible. Toro is not responsible for external websites or content shown within third-party ads.</p>
        `
        : ''

    const bodyHtml = `
      <p class="kicker">Last updated: ${escapeHtml(lastUpdated)}</p>
      <h1>Terms of Service for ${escapeHtml(gameTitle)}</h1>
      <p>${escapeHtml(policy.summary || '')}</p>
      <h2>1. Acceptance &amp; License</h2>
      <p>By downloading or playing <strong>${escapeHtml(gameTitle)}</strong>, you agree to use the game solely for personal, non-commercial entertainment. You may not reverse engineer, decompile, redistribute, or exploit any game assets or mechanics.</p>
      <h2>2. Store Platforms &amp; Updates</h2>
      <p>Distributed for <strong>${escapeHtml(platforms)}</strong>. Usage is also governed by the respective app marketplace's terms. Toro may release gameplay, security, or compatibility updates at any time.</p>
      ${adsSection}
      <h2>4. Intellectual Property</h2>
      <p>All code, artwork, audio, logos, and trademarks in <strong>${escapeHtml(gameTitle)}</strong> remain the exclusive property of Toro or its licensors.</p>
      <h2>5. Limitation of Liability</h2>
      <p>The game is provided "as is" without warranties of any kind. To the fullest extent permitted by law, Toro is not liable for indirect or consequential damages arising from gameplay or temporary service interruptions.</p>
      <h2>6. Contact the Developer</h2>
      <p>
        Developer: Toro<br />
        Email: <a href="mailto:${escapeHtml(contactEmail)}">${escapeHtml(contactEmail)}</a><br />
        Location: ${escapeHtml(studioLocation)}
      </p>
    `
    return renderPolicyShell({
      title: `${gameTitle} — Terms of Service | Toro`,
      description: `Terms of Service for ${gameTitle} published by Toro Studio.`,
      canonicalUrl,
      docLabel: `Terms of Service · ${platforms}`,
      bodyHtml,
    })
  }

  const dataItems = Array.isArray(policy.dataCollected) ? policy.dataCollected : []
  const adMobHtml = policy.usesAdMob
    ? `<p>This game uses Google AdMob (Google Mobile Ads SDK) to display advertisements. Google and its partners may use your device advertising ID and network information to provide and measure ads. Review Google's partner policy at <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener noreferrer">policies.google.com/technologies/partner-sites</a>.</p>`
    : ''
  const unityAdsHtml = policy.usesUnityAds
    ? `<p>This game may display ads served by Unity Ads, which processes device identifiers and ad interaction metrics in accordance with Unity's Privacy Policy.</p>`
    : ''
  const analyticsHtml = policy.usesAnalytics
    ? `<p>Anonymous crash reports and performance metrics may be collected by platform services (such as Google Play Services or Amazon Appstore) to improve stability across devices.</p>`
    : ''
  const childrenHtml = policy.directedAtChildrenUnder13
    ? `<p>This game follows applicable children's privacy safeguards and restricts personalized advertising in compliance with COPPA and store family policies.</p>`
    : `<p><strong>${escapeHtml(gameTitle)}</strong> is not directed to children under the age of 13. We do not knowingly collect personal information from children. If you believe a child has submitted personal data, please email us for immediate removal.</p>`

  const bodyHtml = `
    <p class="kicker">Last updated: ${escapeHtml(lastUpdated)}</p>
    <h1>Privacy Policy for ${escapeHtml(gameTitle)}</h1>
    <p>${escapeHtml(policy.summary || '')}</p>
    <h2>1. Information Processed</h2>
    <ul>
      ${dataItems.map((item) => `<li>${escapeHtml(item)}</li>`).join('\n')}
    </ul>
    <h2>2. How Data Is Used</h2>
    <p>Technical and gameplay diagnostic information is used only to keep <strong>${escapeHtml(gameTitle)}</strong> stable, save local player preferences, prevent abuse, and serve advertisements where applicable.</p>
    <h2>3. Third-Party Services &amp; Advertising</h2>
    ${adMobHtml}
    ${unityAdsHtml}
    ${analyticsHtml}
    <p>You can limit or reset your advertising ID anytime inside your Android or FireOS device privacy settings.</p>
    <h2>4. Children's Privacy</h2>
    ${childrenHtml}
    <h2>5. Data Sharing &amp; Retention</h2>
    <p>Toro does not sell your personal information. Local save data stays on your device and is cleared when you uninstall the game. Diagnostic and ad data handled by third-party SDKs follow their respective retention policies.</p>
    <h2>6. Contact the Developer</h2>
    <p>
      Developer: Toro<br />
      Email: <a href="mailto:${escapeHtml(contactEmail)}">${escapeHtml(contactEmail)}</a><br />
      Location: ${escapeHtml(studioLocation)}
    </p>
  `
  return renderPolicyShell({
    title: `${gameTitle} — Privacy Policy | Toro`,
    description: `Privacy Policy for ${gameTitle} published by Toro Studio.`,
    canonicalUrl,
    docLabel: `Game Privacy Policy · ${platforms}`,
    bodyHtml,
  })
}

function renderNotFoundHtml(canonicalPath) {
  const bodyHtml = `
    <p class="kicker">404 · Page Not Found</p>
    <h1>Page not found</h1>
    <p>The page you requested does not exist on Toro Studio. If you are looking for our studio policies or game support, choose one of the links below.</p>
    <div class="nav-links">
      <a href="/">Home</a>
      <a href="/about">About Studio</a>
      <a href="/publishing">Publishing</a>
      <a href="/privacy-policy">Studio Privacy Policy</a>
      <a href="/terms">Terms &amp; Conditions</a>
      <a href="/contact">Contact Studio</a>
    </div>
  `
  return renderPolicyShell({
    title: 'Page Not Found — Toro Studio',
    description: 'The requested URL could not be found on Toro Studio.',
    canonicalUrl: `${SITE_ORIGIN}${canonicalPath}`,
    docLabel: 'Toro Studio',
    bodyHtml,
  })
}

function getRequestedPath(req) {
  const queryPath = req?.query?.path
  if (typeof queryPath === 'string' && queryPath.trim()) {
    return queryPath.trim()
  }
  const rawUrl = req?.url || '/'
  const [pathname, search = ''] = rawUrl.split('?')
  if (search) {
    const params = new URLSearchParams(search)
    const paramPath = params.get('path')
    if (paramPath) return paramPath.trim()
  }
  return pathname || '/'
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS')
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')

  if (req.method === 'OPTIONS') {
    res.status(204).end()
    return
  }

  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD, OPTIONS')
    res.status(405).send('Method Not Allowed')
    return
  }

  const rawPath = getRequestedPath(req)
  const cleanPath = normalizeCustomPath(rawPath)
  const canonicalPath = cleanPath ? `/${cleanPath}` : '/'
  const candidates = getCandidateDocIds(rawPath)

  const { policy, envConfigured } =
    candidates.length > 0
      ? await fetchPolicyByCandidates(candidates)
      : { policy: null, envConfigured: false }

  res.setHeader('X-Toro-Firebase', envConfigured ? 'configured' : 'missing')
  res.setHeader('Content-Type', 'text/html; charset=utf-8')

  if (!policy) {
    res.setHeader('Cache-Control', 'no-store')
    const notFoundHtml = renderNotFoundHtml(canonicalPath)
    if (req.method === 'HEAD') {
      res.status(404).end()
      return
    }
    if (typeof res.send === 'function') {
      res.status(404).send(notFoundHtml)
    } else {
      res.statusCode = 404
      res.end(notFoundHtml)
    }
    return
  }

  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=60, stale-while-revalidate=300')
  const html = renderPolicyHtml(policy, canonicalPath)

  if (req.method === 'HEAD') {
    res.status(200).end()
    return
  }

  if (typeof res.send === 'function') {
    res.status(200).send(html)
  } else {
    res.statusCode = 200
    res.end(html)
  }
}
