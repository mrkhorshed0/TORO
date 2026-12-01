const VERIFICATION_FILE_REGEX = /^google[a-zA-Z0-9_-]{4,64}\.html$/

function extractConfiguredFiles(rawValue, allowBareToken = false) {
  if (typeof rawValue !== 'string' || !rawValue.trim()) {
    return []
  }
  const parts = rawValue
    .split(/[\s,|]+/)
    .map((part) => part.trim())
    .filter(Boolean)

  const files = []
  for (const part of parts) {
    if (VERIFICATION_FILE_REGEX.test(part)) {
      files.push(part)
    } else if (allowBareToken && /^[a-zA-Z0-9_-]{8,64}$/.test(part)) {
      const asFile = part.startsWith('google') ? `${part}.html` : `google${part}.html`
      if (VERIFICATION_FILE_REGEX.test(asFile)) {
        files.push(asFile)
      }
    }
  }
  return files
}

async function fetchConfiguredVerificationFiles() {
  const configured = new Set(
    extractConfiguredFiles(process.env.GOOGLE_SITE_VERIFICATION || '', true)
  )

  const projectId =
    process.env.VITE_FIREBASE_PROJECT_ID ||
    process.env.FIREBASE_PROJECT_ID ||
    ''
  const databaseId =
    process.env.VITE_FIREBASE_DATABASE_ID ||
    process.env.FIREBASE_DATABASE_ID ||
    '(default)'

  if (!projectId) {
    return configured
  }

  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents/siteContent/appAds`

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 4000)

  try {
    const response = await fetch(endpoint, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })

    if (!response.ok) {
      return configured
    }

    const payload = await response.json()
    const rawSetting = payload?.fields?.ctaLabel?.stringValue
    for (const file of extractConfiguredFiles(rawSetting, false)) {
      configured.add(file)
    }
    return configured
  } catch {
    return configured
  } finally {
    clearTimeout(timer)
  }
}

function getRequestedFilename(req) {
  const queryFile = req?.query?.file
  if (typeof queryFile === 'string' && queryFile.trim()) {
    return queryFile.trim().replace(/^\/+/, '')
  }

  const rawUrl = req?.url || '/'
  const [pathname, search = ''] = rawUrl.split('?')
  if (search) {
    const params = new URLSearchParams(search)
    const paramFile = params.get('file')
    if (paramFile) {
      return paramFile.trim().replace(/^\/+/, '')
    }
  }
  return pathname.replace(/^\/+/, '')
}

function setCommonHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS')
  res.setHeader('X-Robots-Tag', 'all')
}

export default async function handler(req, res) {
  setCommonHeaders(res)

  if (req.method === 'OPTIONS') {
    res.status(204).end()
    return
  }

  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD, OPTIONS')
    res.status(405).send('Method Not Allowed')
    return
  }

  const requestedFile = getRequestedFilename(req)
  if (!VERIFICATION_FILE_REGEX.test(requestedFile)) {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.status(404).send('Not Found')
    return
  }

  const configuredFiles = await fetchConfiguredVerificationFiles()
  if (!configuredFiles.has(requestedFile)) {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    res.status(404).send('Verification file not configured')
    return
  }

  const body = `google-site-verification: ${requestedFile}\n`
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=60')

  if (req.method === 'HEAD') {
    res.status(200).end()
    return
  }

  if (typeof res.send === 'function') {
    res.status(200).send(body)
  } else {
    res.statusCode = 200
    res.end(body)
  }
}
