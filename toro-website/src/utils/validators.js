const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const VALID_SLUG_REGEX = /^[a-z0-9_-]+$/
const VALID_CUSTOM_PATH_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$/

export const DEFAULT_APP_ADS_CONTENT =
  'google.com, pub-2184741900702782, DIRECT, f08c47fec0942fa0'

const RESERVED_CUSTOM_PATHS = new Set([
  'about',
  'publishing',
  'contact',
  'privacy-policy',
  'terms',
  'khorshed',
  'khorshed/admin',
  'app-ads.txt',
  'ads.txt',
  'api',
  'assets',
  'p',
  'policy',
])

export function isValidEmail(email) {
  if (typeof email !== 'string') return false
  return EMAIL_REGEX.test(email.trim())
}

export function sanitizeSlug(value) {
  if (typeof value !== 'string') return ''
  return value
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
}

export function isValidPolicySlug(slug) {
  if (typeof slug !== 'string') return false
  return (
    slug.length >= 2 &&
    slug.length <= 120 &&
    VALID_SLUG_REGEX.test(slug) &&
    !slug.startsWith('-') &&
    !slug.endsWith('-')
  )
}

export function normalizeCustomPath(value) {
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

export function validateCustomPath(rawPath) {
  const clean = normalizeCustomPath(rawPath)
  if (!clean || clean.length < 2 || clean.length > 120) {
    return {
      ok: false,
      path: clean,
      error: 'URL path must be 2 to 120 characters using lowercase letters, numbers, hyphens, or slashes.',
    }
  }

  if (!VALID_CUSTOM_PATH_REGEX.test(clean)) {
    return {
      ok: false,
      path: clean,
      error: 'URL path may only contain lowercase letters, numbers, hyphens, and "/" separators.',
    }
  }

  if (
    RESERVED_CUSTOM_PATHS.has(clean) ||
    clean.startsWith('api/') ||
    clean.startsWith('assets/') ||
    clean.startsWith('khorshed/')
  ) {
    return {
      ok: false,
      path: clean,
      error: `The path "/${clean}" is reserved by the studio site. Choose another path (e.g. p/${clean} or games/${clean}).`,
    }
  }

  return { ok: true, path: clean }
}

export function pathToDocId(customPath) {
  const clean = normalizeCustomPath(customPath)
  if (!clean) return ''
  return clean.replace(/\//g, '__').slice(0, 120)
}

export function getCandidateDocIdsForPathname(pathname) {
  const cleanPath = normalizeCustomPath(pathname)
  if (!cleanPath) return []

  const candidates = []
  const directDocId = pathToDocId(cleanPath)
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

export function getPolicyPublicPath(policy) {
  if (!policy) return '/p/unknown'
  if (policy.customPath) {
    const clean = normalizeCustomPath(policy.customPath)
    if (clean) return `/${clean}`
  }
  const slug = String(policy.slug || '')
  if (slug.includes('__')) {
    return `/${slug.replace(/__/g, '/')}`
  }
  return `/p/${slug}`
}

export function normalizeAppAdsContent(rawText) {
  if (typeof rawText !== 'string') return ''
  return rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trim()
    .slice(0, 20000)
}

export function normalizeContactForm({ name, email, topic, message }, allowedTopics) {
  const trimmedName = (name || '').trim().slice(0, 100)
  const trimmedEmail = (email || '').trim().slice(0, 140)
  const trimmedMessage = (message || '').trim().slice(0, 3000)

  if (!trimmedName || !trimmedEmail || !trimmedMessage) {
    return {
      ok: false,
      error: 'Please complete your name, email address, and message.',
    }
  }

  if (!isValidEmail(trimmedEmail)) {
    return {
      ok: false,
      error: 'Please enter a valid email address.',
    }
  }

  const safeTopic =
    Array.isArray(allowedTopics) && allowedTopics.includes(topic)
      ? topic
      : allowedTopics?.[0] || 'Player Support'

  return {
    ok: true,
    data: {
      name: trimmedName,
      email: trimmedEmail,
      topic: safeTopic,
      message: trimmedMessage,
    },
  }
}

const GSC_HTML_FILE_REGEX = /^google[a-zA-Z0-9_-]{4,64}\.html$/
const GSC_META_TOKEN_REGEX = /^[a-zA-Z0-9_-]{8,64}$/

export function normalizeGscMetaToken(raw) {
  if (typeof raw !== 'string') return ''
  const trimmed = raw.trim()
  if (!trimmed) return ''
  const contentMatch = trimmed.match(/content\s*=\s*["']([^"']+)["']/i)
  const candidate = (contentMatch ? contentMatch[1] : trimmed)
    .replace(/^google-site-verification\s*[:=]\s*/i, '')
    .trim()
  if (!GSC_META_TOKEN_REGEX.test(candidate)) return ''
  return candidate
}

export function normalizeGscHtmlFile(raw) {
  if (typeof raw !== 'string') return ''
  const trimmed = raw.trim()
  if (!trimmed) return ''
  const fileMatch = trimmed.match(/(google[a-zA-Z0-9_-]{4,64}\.html)/)
  if (!fileMatch) return ''
  return GSC_HTML_FILE_REGEX.test(fileMatch[1]) ? fileMatch[1] : ''
}

export function parseGscVerification(raw) {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { metaToken: '', htmlFile: '' }
  }
  const parts = raw
    .split('|')
    .map((p) => p.trim())
    .filter(Boolean)

  let metaToken = ''
  let htmlFile = ''

  for (const part of parts) {
    if (GSC_HTML_FILE_REGEX.test(part)) {
      if (!htmlFile) htmlFile = part
    } else if (GSC_META_TOKEN_REGEX.test(part)) {
      if (!metaToken) metaToken = part
    }
  }
  return { metaToken, htmlFile }
}

export function serializeGscVerification({ metaToken = '', htmlFile = '' }) {
  const parts = []
  if (metaToken) parts.push(metaToken)
  if (htmlFile) parts.push(htmlFile)
  return parts.join('|')
}

