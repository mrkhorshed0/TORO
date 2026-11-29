import { useEffect, useState } from 'react'
import { useLocation, useParams } from 'react-router-dom'
import { doc, getDoc } from 'firebase/firestore'
import {
  db,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
} from '../lib/firebase'
import { gamePolicies } from '../data/gamePolicies'
import {
  getCandidateDocIdsForPathname,
  isValidPolicySlug,
} from '../utils/validators'
import Navbar from '../components/Navbar'
import Footer from '../components/Footer'
import NotFound from './NotFound'
import toroLogo from '../assets/images/toro-logo.png'

function GamePolicy({ allowNotFound = false }) {
  const { slug } = useParams()
  const { pathname } = useLocation()
  const [policy, setPolicy] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true

    async function loadPolicy() {
      const candidates = []
      if (slug && isValidPolicySlug(slug)) {
        candidates.push(slug)
      }
      for (const candidate of getCandidateDocIdsForPathname(pathname)) {
        if (!candidates.includes(candidate)) {
          candidates.push(candidate)
        }
      }

      if (candidates.length === 0) {
        if (active) {
          setPolicy(null)
          setLoading(false)
        }
        return
      }

      const findStarter = () => {
        for (const id of candidates) {
          if (gamePolicies[id]) return gamePolicies[id]
        }
        return null
      }

      if (!isFirebaseConfigured || !db) {
        if (active) {
          setPolicy(findStarter())
          setLoading(false)
        }
        return
      }

      setLoading(true)
      try {
        let found = null
        for (const docId of candidates) {
          const snap = await getDoc(doc(db, 'gamePolicies', docId))
          if (!active) return
          if (snap.exists()) {
            found = snap.data()
            break
          }
        }

        if (!found) {
          found = findStarter()
        }

        if (active) {
          setPolicy(found)
        }
      } catch (err) {
        const starter = findStarter()
        if (starter) {
          if (active) setPolicy(starter)
        } else {
          try {
            handleFirestoreError(err, OperationType.GET, `gamePolicies/${candidates[0]}`)
          } catch {
            if (active) setPolicy(null)
          }
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    loadPolicy()
    return () => {
      active = false
    }
  }, [slug, pathname])

  const docType = policy?.docType === 'terms' ? 'terms' : 'privacy'
  const docLabel = docType === 'terms' ? 'Terms of Service' : 'Privacy Policy'

  useEffect(() => {
    if (allowNotFound && !loading && !policy) {
      return undefined
    }

    const previousTitle = document.title
    document.title = policy
      ? `${policy.gameTitle} — ${docLabel} | Toro`
      : 'Legal Document | Toro'

    let robotsMeta = document.querySelector('meta[name="robots"]')
    const createdMeta = !robotsMeta
    if (!robotsMeta) {
      robotsMeta = document.createElement('meta')
      robotsMeta.setAttribute('name', 'robots')
      document.head.appendChild(robotsMeta)
    }
    const previousContent = robotsMeta.getAttribute('content')
    robotsMeta.setAttribute('content', 'noindex, nofollow')

    return () => {
      document.title = previousTitle
      if (createdMeta && robotsMeta.parentNode) {
        robotsMeta.parentNode.removeChild(robotsMeta)
      } else if (previousContent !== null) {
        robotsMeta.setAttribute('content', previousContent)
      } else {
        robotsMeta.removeAttribute('content')
      }
    }
  }, [policy, loading, allowNotFound, docLabel])

  if (loading) {
    return (
      <div className="policy-shell">
        <header className="policy-topbar">
          <div className="container container-narrow policy-topbar-inner">
            <span className="policy-brand-lockup">
              <img src={toroLogo} alt="Toro Studio logo" className="policy-logo" />
              <span className="policy-brand">Toro</span>
            </span>
            <span className="policy-doc-label">Loading Document</span>
          </div>
        </header>
        <main className="policy-main">
          <div className="container container-narrow">
            <div className="prose-block">
              <div className="skeleton-line skeleton-sm" />
              <div className="skeleton-line skeleton-lg" />
              <div className="skeleton-line skeleton-md" />
              <div className="skeleton-line skeleton-md" />
            </div>
          </div>
        </main>
      </div>
    )
  }

  if (!policy) {
    if (allowNotFound) {
      return (
        <div className="app">
          <Navbar />
          <main className="main">
            <NotFound />
          </main>
          <Footer />
        </div>
      )
    }

    return (
      <div className="policy-shell">
        <header className="policy-topbar">
          <div className="container container-narrow policy-topbar-inner">
            <span className="policy-brand-lockup">
              <img src={toroLogo} alt="Toro Studio logo" className="policy-logo" />
              <span className="policy-brand">Toro</span>
            </span>
            <span className="policy-doc-label">Legal Document</span>
          </div>
        </header>

        <main className="policy-main">
          <div className="container container-narrow">
            <div className="prose-block">
              <h1 className="page-title" style={{ fontSize: '1.75rem' }}>
                Document unavailable
              </h1>
              <p>
                Please open the Privacy Policy or Terms link directly from inside the
                game or its official store listing.
              </p>
              <p>
                For assistance, contact{' '}
                <a href="mailto:torostudio.official@gmail.com">torostudio.official@gmail.com</a>.
              </p>
            </div>
          </div>
        </main>
      </div>
    )
  }

  if (policy.contentMode === 'html' && policy.htmlContent) {
    return (
      <div className="policy-html-shell">
        <iframe
          className="policy-html-frame"
          title={`${policy.gameTitle} — ${docLabel}`}
          sandbox="allow-scripts"
          srcDoc={policy.htmlContent}
        />
      </div>
    )
  }

  if (policy.contentMode === 'text' && policy.plainText) {
    const paragraphs = policy.plainText
      .replace(/\r\n/g, '\n')
      .split(/\n{2,}/)
      .map((block) => block.trim())
      .filter(Boolean)

    return (
      <div className="policy-shell">
        <header className="policy-topbar">
          <div className="container container-narrow policy-topbar-inner">
            <span className="policy-brand-lockup">
              <img src={toroLogo} alt="Toro Studio logo" className="policy-logo" />
              <span className="policy-brand">Toro</span>
            </span>
            <span className="policy-doc-label">
              {docLabel} · {policy.platforms}
            </span>
          </div>
        </header>

        <main className="policy-main">
          <div className="container container-narrow">
            <div className="prose-block">
              <p className="kicker-text">Last updated: {policy.lastUpdated}</p>
              <h1 className="page-title" style={{ marginBottom: '18px' }}>
                {docLabel} for {policy.gameTitle}
              </h1>

              {paragraphs.map((block, idx) => (
                <p key={idx} className="policy-plain-paragraph">
                  {block}
                </p>
              ))}

              <div className="policy-contact-box">
                <p>
                  <strong>Developer:</strong> Toro
                  <br />
                  <strong>Email:</strong>{' '}
                  <a href={`mailto:${policy.contactEmail}`}>{policy.contactEmail}</a>
                  <br />
                  <strong>Location:</strong> {policy.studioLocation}
                </p>
              </div>
            </div>
          </div>
        </main>

        <footer className="policy-footer">
          <div className="container container-narrow">
            <span>
              © {new Date().getFullYear()} Toro · {policy.gameTitle} {docLabel}
            </span>
          </div>
        </footer>
      </div>
    )
  }

  if (docType === 'terms') {
    return (
      <div className="policy-shell">
        <header className="policy-topbar">
          <div className="container container-narrow policy-topbar-inner">
            <span className="policy-brand-lockup">
              <img src={toroLogo} alt="Toro Studio logo" className="policy-logo" />
              <span className="policy-brand">Toro</span>
            </span>
            <span className="policy-doc-label">
              Terms of Service · {policy.platforms}
            </span>
          </div>
        </header>

        <main className="policy-main">
          <div className="container container-narrow">
            <div className="prose-block">
              <p className="kicker-text">Last updated: {policy.lastUpdated}</p>
              <h1 className="page-title" style={{ marginBottom: '16px' }}>
                Terms of Service for {policy.gameTitle}
              </h1>
              <p>{policy.summary}</p>

              <h2>1. Acceptance &amp; License</h2>
              <p>
                By downloading or playing <strong>{policy.gameTitle}</strong>, you agree to use
                the game solely for personal, non-commercial entertainment. You may not
                reverse engineer, decompile, redistribute, or exploit any game assets or mechanics.
              </p>

              <h2>2. Store Platforms &amp; Updates</h2>
              <p>
                Distributed for <strong>{policy.platforms}</strong>. Usage is also governed by
                the respective app marketplace&apos;s terms. Toro may release gameplay, security,
                or compatibility updates at any time.
              </p>

              {(policy.usesAdMob || policy.usesUnityAds) && (
                <>
                  <h2>3. In-Game Advertising</h2>
                  <p>
                    <strong>{policy.gameTitle}</strong> may display third-party advertisements
                    (including {policy.usesAdMob ? 'Google AdMob' : 'ad network partners'}) to
                    keep gameplay accessible. Toro is not responsible for external websites or
                    content shown within third-party ads.
                  </p>
                </>
              )}

              <h2>4. Intellectual Property</h2>
              <p>
                All code, artwork, audio, logos, and trademarks in{' '}
                <strong>{policy.gameTitle}</strong> remain the exclusive property of Toro or
                its licensors.
              </p>

              <h2>5. Limitation of Liability</h2>
              <p>
                The game is provided &quot;as is&quot; without warranties of any kind. To the
                fullest extent permitted by law, Toro is not liable for indirect or
                consequential damages arising from gameplay or temporary service interruptions.
              </p>

              <h2>6. Contact the Developer</h2>
              <p>
                Developer: Toro
                <br />
                Email:{' '}
                <a href={`mailto:${policy.contactEmail}`}>{policy.contactEmail}</a>
                <br />
                Location: {policy.studioLocation}
              </p>
            </div>
          </div>
        </main>

        <footer className="policy-footer">
          <div className="container container-narrow">
            <span>
              © {new Date().getFullYear()} Toro · {policy.gameTitle} Terms of Service
            </span>
          </div>
        </footer>
      </div>
    )
  }

  return (
    <div className="policy-shell">
      <header className="policy-topbar">
        <div className="container container-narrow policy-topbar-inner">
          <span className="policy-brand-lockup">
            <img src={toroLogo} alt="Toro Studio logo" className="policy-logo" />
            <span className="policy-brand">Toro</span>
          </span>
          <span className="policy-doc-label">
            Game Privacy Policy · {policy.platforms}
          </span>
        </div>
      </header>

      <main className="policy-main">
        <div className="container container-narrow">
          <div className="prose-block">
            <p className="kicker-text">Last updated: {policy.lastUpdated}</p>
            <h1 className="page-title" style={{ marginBottom: '16px' }}>
              Privacy Policy for {policy.gameTitle}
            </h1>
            <p>{policy.summary}</p>

            <h2>1. Information Processed</h2>
            <ul>
              {(policy.dataCollected || []).map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>

            <h2>2. How Data Is Used</h2>
            <p>
              Technical and gameplay diagnostic information is used only to keep{' '}
              <strong>{policy.gameTitle}</strong> stable, save local player
              preferences, prevent abuse, and serve advertisements where
              applicable.
            </p>

            <h2>3. Third-Party Services &amp; Advertising</h2>
            {policy.usesAdMob && (
              <p>
                This game uses Google AdMob (Google Mobile Ads SDK) to display
                advertisements. Google and its partners may use your device
                advertising ID and network information to provide and measure
                ads. Review Google&apos;s partner policy at{' '}
                <a
                  href="https://policies.google.com/technologies/partner-sites"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  policies.google.com/technologies/partner-sites
                </a>
                .
              </p>
            )}
            {policy.usesUnityAds && (
              <p>
                This game may display ads served by Unity Ads, which processes
                device identifiers and ad interaction metrics in accordance with
                Unity&apos;s Privacy Policy.
              </p>
            )}
            {policy.usesAnalytics && (
              <p>
                Anonymous crash reports and performance metrics may be collected
                by platform services (such as Google Play Services or Amazon
                Appstore) to improve stability across devices.
              </p>
            )}
            <p>
              You can limit or reset your advertising ID anytime inside your
              Android or FireOS device privacy settings.
            </p>

            <h2>4. Children&apos;s Privacy</h2>
            {policy.directedAtChildrenUnder13 ? (
              <p>
                This game follows applicable children&apos;s privacy safeguards
                and restricts personalized advertising in compliance with COPPA
                and store family policies.
              </p>
            ) : (
              <p>
                <strong>{policy.gameTitle}</strong> is not directed to children
                under the age of 13. We do not knowingly collect personal
                information from children. If you believe a child has submitted
                personal data, please email us for immediate removal.
              </p>
            )}

            <h2>5. Data Sharing &amp; Retention</h2>
            <p>
              Toro does not sell your personal information. Local save data
              stays on your device and is cleared when you uninstall the game.
              Diagnostic and ad data handled by third-party SDKs follow their
              respective retention policies.
            </p>

            <h2>6. Contact the Developer</h2>
            <p>
              Developer: Toro
              <br />
              Email:{' '}
              <a href={`mailto:${policy.contactEmail}`}>
                {policy.contactEmail}
              </a>
              <br />
              Location: {policy.studioLocation}
            </p>
          </div>
        </div>
      </main>

      <footer className="policy-footer">
        <div className="container container-narrow">
          <span>
            © {new Date().getFullYear()} Toro · {policy.gameTitle} Privacy
            Notice
          </span>
        </div>
      </footer>
    </div>
  )
}

export default GamePolicy
