const DEFAULT_APP_ADS_TEXT =
  'google.com, pub-2184741900702782, DIRECT, f08c47fec0942fa0'

async function fetchLiveAppAdsContent() {
  const projectId =
    process.env.VITE_FIREBASE_PROJECT_ID ||
    process.env.FIREBASE_PROJECT_ID ||
    ''
  const databaseId =
    process.env.VITE_FIREBASE_DATABASE_ID ||
    process.env.FIREBASE_DATABASE_ID ||
    '(default)'

  if (!projectId) {
    return { text: DEFAULT_APP_ADS_TEXT, envConfigured: false }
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
      return { text: DEFAULT_APP_ADS_TEXT, envConfigured: true }
    }

    const payload = await response.json()
    const content = payload?.fields?.content?.stringValue
    if (typeof content === 'string' && content.trim().length > 0) {
      return { text: content.replace(/\r\n/g, '\n').trim(), envConfigured: true }
    }
    return { text: DEFAULT_APP_ADS_TEXT, envConfigured: true }
  } catch {
    return { text: DEFAULT_APP_ADS_TEXT, envConfigured: true }
  } finally {
    clearTimeout(timer)
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS')
  res.setHeader('X-Robots-Tag', 'all')

  if (req.method === 'OPTIONS') {
    res.status(204).end()
    return
  }

  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD, OPTIONS')
    res.status(405).send('Method Not Allowed')
    return
  }

  const { text: rawText, envConfigured } = await fetchLiveAppAdsContent()
  const body = rawText.endsWith('\n') ? rawText : `${rawText}\n`

  res.setHeader('X-Toro-Firebase', envConfigured ? 'configured' : 'missing')
  res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  res.setHeader(
    'Cache-Control',
    'public, max-age=60, s-maxage=60, stale-while-revalidate=300'
  )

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
