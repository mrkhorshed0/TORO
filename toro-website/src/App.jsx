import { Suspense, lazy, useEffect } from 'react'
import { Routes, Route, useLocation } from 'react-router-dom'
import ErrorBoundary from './components/ErrorBoundary'
import { SiteContentProvider, useSiteContent } from './context/SiteContentContext'
import { parseGscVerification } from './utils/validators'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import Home from './pages/Home'

const About = lazy(() => import('./pages/About'))
const Publishing = lazy(() => import('./pages/Publishing'))
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy'))
const Terms = lazy(() => import('./pages/Terms'))
const Contact = lazy(() => import('./pages/Contact'))
const GamePolicy = lazy(() => import('./pages/GamePolicy'))
const Admin = lazy(() => import('./pages/Admin'))

function ScrollToTop() {
  const { pathname } = useLocation()

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return null
}

function GoogleVerificationMeta() {
  const { content } = useSiteContent()
  const { metaToken } = parseGscVerification(content.appAds?.ctaLabel || '')

  useEffect(() => {
    const existing = document.querySelector('meta[name="google-site-verification"]')
    if (!metaToken) {
      if (existing?.parentNode) {
        existing.parentNode.removeChild(existing)
      }
      return
    }

    const meta = existing || document.createElement('meta')
    meta.setAttribute('name', 'google-site-verification')
    meta.setAttribute('content', metaToken)
    if (!existing) {
      document.head.appendChild(meta)
    }
  }, [metaToken])

  return null
}

function StudioLayout({ children }) {
  return (
    <div className="app">
      <Navbar />
      <main className="main">{children}</main>
      <Footer />
    </div>
  )
}

function RouteFallback() {
  return (
    <div className="app">
      <Navbar />
      <main className="main">
        <section className="prose-section">
          <div className="container container-narrow">
            <div className="prose-block">
              <div className="skeleton-line skeleton-sm" />
              <div className="skeleton-line skeleton-lg" />
              <div className="skeleton-line skeleton-md" />
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  )
}

function App() {
  return (
    <ErrorBoundary>
      <SiteContentProvider>
        <GoogleVerificationMeta />
        <ScrollToTop />
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            {/* Public Indie Game Studio Pages */}
            <Route
              path="/"
              element={
                <StudioLayout>
                  <Home />
                </StudioLayout>
              }
            />
            <Route
              path="/about"
              element={
                <StudioLayout>
                  <About />
                </StudioLayout>
              }
            />
            <Route
              path="/publishing"
              element={
                <StudioLayout>
                  <Publishing />
                </StudioLayout>
              }
            />
            <Route
              path="/privacy-policy"
              element={
                <StudioLayout>
                  <PrivacyPolicy />
                </StudioLayout>
              }
            />
            <Route
              path="/terms"
              element={
                <StudioLayout>
                  <Terms />
                </StudioLayout>
              }
            />
            <Route
              path="/contact"
              element={
                <StudioLayout>
                  <Contact />
                </StudioLayout>
              }
            />

            {/* Unlisted Per-Game Privacy Policy & Terms Routes (Direct link only, noindex) */}
            <Route path="/p/:slug" element={<GamePolicy />} />
            <Route path="/policy/:slug" element={<GamePolicy />} />

            {/* Unlisted Studio Admin Console */}
            <Route path="/khorshed/admin" element={<Admin />} />

            {/* Custom Unlisted Policy & Terms URL Paths, with clean 404 fallback */}
            <Route path="*" element={<GamePolicy allowNotFound />} />
          </Routes>
        </Suspense>
      </SiteContentProvider>
    </ErrorBoundary>
  )
}

export default App
