import { useEffect } from 'react'

export const SITE_ORIGIN = 'https://torostudio.online'
export const SITE_NAME = 'Toro'
export const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/toro-logo.png`

function upsertMeta(attrName, attrValue, content) {
  let el = document.querySelector(`meta[${attrName}="${attrValue}"]`)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attrName, attrValue)
    document.head.appendChild(el)
  }
  el.setAttribute('content', content)
}

function upsertCanonical(href) {
  let link = document.querySelector('link[rel="canonical"]')
  if (!link) {
    link = document.createElement('link')
    link.setAttribute('rel', 'canonical')
    document.head.appendChild(link)
  }
  link.setAttribute('href', href)
}

export function usePageSeo({ title, description, path = '/', noIndex = false }) {
  useEffect(() => {
    const cleanPath = path.startsWith('/') ? path : `/${path}`
    const canonicalUrl = `${SITE_ORIGIN}${cleanPath}`

    document.title = title
    upsertMeta('name', 'description', description)
    upsertCanonical(canonicalUrl)

    upsertMeta('property', 'og:type', 'website')
    upsertMeta('property', 'og:site_name', SITE_NAME)
    upsertMeta('property', 'og:title', title)
    upsertMeta('property', 'og:description', description)
    upsertMeta('property', 'og:url', canonicalUrl)
    upsertMeta('property', 'og:image', DEFAULT_OG_IMAGE)

    upsertMeta('name', 'twitter:card', 'summary_large_image')
    upsertMeta('name', 'twitter:title', title)
    upsertMeta('name', 'twitter:description', description)
    upsertMeta('name', 'twitter:image', DEFAULT_OG_IMAGE)

    const existingRobots = document.querySelector('meta[name="robots"]')
    if (noIndex) {
      upsertMeta('name', 'robots', 'noindex, nofollow')
    } else if (existingRobots) {
      existingRobots.setAttribute('content', 'index, follow')
    }
  }, [title, description, path, noIndex])
}
