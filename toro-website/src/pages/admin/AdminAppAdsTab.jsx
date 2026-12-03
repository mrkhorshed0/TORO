import { useEffect, useState } from 'react'
import { doc, serverTimestamp, setDoc } from 'firebase/firestore'
import { db, handleFirestoreError, OperationType } from '../../lib/firebase'
import { useSiteContent } from '../../context/SiteContentContext'
import { copyTextToClipboard } from '../../utils/clipboard'
import {
  DEFAULT_APP_ADS_CONTENT,
  normalizeAppAdsContent,
  normalizeGscHtmlFile,
  normalizeGscMetaToken,
  parseGscVerification,
  serializeGscVerification,
} from '../../utils/validators'

const BASE_BOT_ENDPOINTS = [
  { label: 'Google Search Robots Rules', path: '/robots.txt', expect: 'text' },
  { label: 'Google Search XML Sitemap', path: '/sitemap.xml', expect: 'xml' },
  { label: 'Google Play Privacy Policy Page', path: '/privacy-policy', expect: 'html' },
  { label: 'Per-Game Play Console Policy URL', path: '/p/toro-game-1', expect: 'policy' },
  { label: 'AdMob App Crawler', path: '/app-ads.txt', expect: 'text' },
  { label: 'Authorized Web Sellers', path: '/ads.txt', expect: 'text' },
  { label: 'Studio Contact Verification (RFC 9116)', path: '/.well-known/security.txt', expect: 'text' },
  { label: 'Google Play App Links Verification', path: '/.well-known/assetlinks.json', expect: 'json' },
  { label: 'Web App Identity Manifest', path: '/site.webmanifest', expect: 'json' },
]

function AdminAppAdsTab() {
  const { content } = useSiteContent()
  const currentRecord = content.appAds?.content || DEFAULT_APP_ADS_CONTENT
  const currentCtaLabel = content.appAds?.ctaLabel || ''
  const parsedCurrentGsc = parseGscVerification(currentCtaLabel)

  const [textValue, setTextValue] = useState(currentRecord)
  const [publisherId, setPublisherId] = useState('')
  const [gscMetaInput, setGscMetaInput] = useState(parsedCurrentGsc.metaToken)
  const [gscFileInput, setGscFileInput] = useState(parsedCurrentGsc.htmlFile)

  const [savingAppAds, setSavingAppAds] = useState(false)
  const [savingGsc, setSavingGsc] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [verifyResult, setVerifyResult] = useState(null)
  const [checkingBots, setCheckingBots] = useState(false)
  const [botResults, setBotResults] = useState([])
  const [serverEnvStatus, setServerEnvStatus] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [copiedPath, setCopiedPath] = useState('')

  useEffect(() => {
    setTextValue(currentRecord)
  }, [currentRecord])

  useEffect(() => {
    const parsed = parseGscVerification(currentCtaLabel)
    setGscMetaInput(parsed.metaToken)
    setGscFileInput(parsed.htmlFile)
  }, [currentCtaLabel])

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://torostudio.online'

  const handleUploadTxt = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setError('')
    try {
      const raw = await file.text()
      const clean = normalizeAppAdsContent(raw)
      if (!clean) {
        setError('The uploaded file is empty.')
        return
      }
      setTextValue(clean)
      setNotice(`Loaded ${file.name}. Click "Save & Publish to Root" to push live.`)
    } catch {
      setError('Unable to read the uploaded .txt file.')
    } finally {
      e.target.value = ''
    }
  }

  const handleUploadGscHtml = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setError('')
    try {
      const fromName = normalizeGscHtmlFile(file.name)
      const raw = await file.text()
      const fromBody = normalizeGscHtmlFile(raw)
      const resolved = fromName || fromBody
      if (!resolved) {
        setError('Selected file does not match a Google Search Console file (googleXXXX.html).')
        return
      }
      setGscFileInput(resolved)
      setNotice(`Loaded ${resolved}. Click "Save Verification Settings" to publish live at domain root.`)
    } catch {
      setError('Unable to read the uploaded HTML verification file.')
    } finally {
      e.target.value = ''
    }
  }

  const handleAddAdMobLine = () => {
    setError('')
    const cleanId = publisherId.trim().replace(/^pub-/i, '')
    if (!/^\d{10,24}$/.test(cleanId)) {
      setError('Enter a valid Google AdMob Publisher ID (example: pub-2184741900702782).')
      return
    }
    const line = `google.com, pub-${cleanId}, DIRECT, f08c47fec0942fa0`
    const existingLines = textValue
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
    if (!existingLines.includes(line)) {
      setTextValue([...existingLines, line].join('\n'))
    }
    setPublisherId('')
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setError('')
    setNotice('')

    const cleanContent = normalizeAppAdsContent(textValue)
    if (!cleanContent) {
      setError('Please enter at least one authorized seller line for app-ads.txt.')
      return
    }

    if (!db) {
      setError('Database is not connected.')
      return
    }

    setSavingAppAds(true)
    const path = 'siteContent/appAds'
    try {
      await setDoc(doc(db, 'siteContent', 'appAds'), {
        sectionId: 'appAds',
        title: 'Google AdMob app-ads.txt',
        lead: 'Authorized Digital Sellers verification record served dynamically at /app-ads.txt and /ads.txt.',
        content: cleanContent,
        ctaLabel: currentCtaLabel,
        updatedAt: serverTimestamp(),
      })
      setNotice('Published! /app-ads.txt and /ads.txt are now live at the domain root.')
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, path)
      } catch {
        setError(
          'Unable to publish app-ads.txt. Make sure updated firestore.rules are published in Firebase Console.'
        )
      }
    } finally {
      setSavingAppAds(false)
    }
  }

  const handleSaveGsc = async (e) => {
    e.preventDefault()
    setError('')
    setNotice('')

    const rawMeta = gscMetaInput.trim()
    const rawFile = gscFileInput.trim()

    const cleanMeta = rawMeta ? normalizeGscMetaToken(rawMeta) : ''
    if (rawMeta && !cleanMeta) {
      setError(
        'Invalid Google HTML meta verification code. Paste either the content token or the full <meta name="google-site-verification" ...> tag.'
      )
      return
    }

    const cleanFile = rawFile ? normalizeGscHtmlFile(rawFile) : ''
    if (rawFile && !cleanFile) {
      setError(
        'Invalid Google HTML verification filename. Example format: google1a2b3c4d5e6f7890.html'
      )
      return
    }

    const serialized = serializeGscVerification({
      metaToken: cleanMeta,
      htmlFile: cleanFile,
    })

    if (serialized.length > 80) {
      setError(
        'Combined meta token and HTML filename exceed 80 characters. Save one verification method at a time.'
      )
      return
    }

    if (!db) {
      setError('Database is not connected.')
      return
    }

    setSavingGsc(true)
    const path = 'siteContent/appAds'
    try {
      await setDoc(doc(db, 'siteContent', 'appAds'), {
        sectionId: 'appAds',
        title: 'Google AdMob app-ads.txt',
        lead: 'Authorized Digital Sellers verification record served dynamically at /app-ads.txt and /ads.txt.',
        content: normalizeAppAdsContent(textValue) || DEFAULT_APP_ADS_CONTENT,
        ctaLabel: serialized,
        updatedAt: serverTimestamp(),
      })
      setGscMetaInput(cleanMeta)
      setGscFileInput(cleanFile)
      setNotice(
        serialized
          ? 'Google Search Console verification settings saved and published live!'
          : 'Google Search Console verification tokens cleared.'
      )
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, path)
      } catch {
        setError(
          'Unable to save Google Search Console verification settings. Check your Firebase permissions.'
        )
      }
    } finally {
      setSavingGsc(false)
    }
  }

  const handleVerifyLive = async () => {
    setVerifying(true)
    setVerifyResult(null)
    try {
      const response = await fetch('/app-ads.txt', { cache: 'no-store' })
      const body = await response.text()
      setVerifyResult({
        status: response.status,
        contentType: response.headers.get('content-type') || 'unknown',
        body: body.trim(),
      })
    } catch {
      setVerifyResult({
        status: 0,
        contentType: 'error',
        body: 'Could not reach /app-ads.txt from this browser session.',
      })
    } finally {
      setVerifying(false)
    }
  }

  const handleRunBotDiagnostics = async () => {
    setCheckingBots(true)
    setServerEnvStatus('')
    const targets = [...BASE_BOT_ENDPOINTS]
    if (parsedCurrentGsc.htmlFile) {
      targets.push({
        label: 'Google Search Console Verification File',
        path: `/${parsedCurrentGsc.htmlFile}`,
        expect: 'gsc',
      })
    }

    const checks = await Promise.all(
      targets.map(async (item) => {
        try {
          const response = await fetch(item.path, { cache: 'no-store' })
          const contentType = response.headers.get('content-type') || 'unknown'
          const firebaseHeader = response.headers.get('x-toro-firebase')
          if (firebaseHeader) {
            setServerEnvStatus(firebaseHeader)
          }
          const bodyText = await response.text()
          let validFormat = response.ok
          if (item.expect === 'xml') {
            validFormat = response.ok && bodyText.includes('<urlset')
          } else if (item.expect === 'text') {
            validFormat = response.ok && !/<!doctype html/i.test(bodyText)
          } else if (item.expect === 'policy') {
            validFormat = response.ok && /Privacy Policy|Terms of Service/i.test(bodyText)
          } else if (item.expect === 'gsc') {
            validFormat = response.ok && bodyText.includes('google-site-verification:')
          }
          return {
            ...item,
            status: response.status,
            contentType,
            ok: validFormat,
          }
        } catch {
          return {
            ...item,
            status: 0,
            contentType: 'unreachable',
            ok: false,
          }
        }
      })
    )
    setBotResults(checks)
    setCheckingBots(false)
  }

  const handleCopy = async (path) => {
    const ok = await copyTextToClipboard(`${origin}${path}`)
    if (ok) {
      setCopiedPath(path)
      setTimeout(() => setCopiedPath(''), 2500)
    }
  }

  return (
    <div className="admin-section">
      <div className="admin-toolbar">
        <div>
          <h2 className="admin-section-title">Search Console, Bot Access &amp; AdMob</h2>
          <p className="admin-section-sub">
            Manage Google Search Console verification, test crawler-accessible root files, and publish live <code>app-ads.txt</code> records for Google AdMob.
          </p>
        </div>
      </div>

      {notice && (
        <div className="form-feedback" role="status">
          {notice}
        </div>
      )}
      {error && (
        <div className="form-error" role="alert">
          {error}
        </div>
      )}

      {/* Google Search Console Verification */}
      <div className="admin-panel-card">
        <div className="admin-panel-head">
          <h3>Google Search Console Ownership Verification</h3>
          <div className="file-upload-row" style={{ marginBottom: 0 }}>
            <label className="btn btn-secondary btn-sm" htmlFor="gsc-html-upload">
              Upload google*.html
            </label>
            <input
              id="gsc-html-upload"
              type="file"
              accept=".html,text/html"
              className="file-input-hidden"
              onChange={handleUploadGscHtml}
            />
          </div>
        </div>

        <form className="form" onSubmit={handleSaveGsc}>
          <div className="admin-form-grid">
            <div className="form-group">
              <label htmlFor="gsc-meta-input">
                HTML Tag Token (<code>&lt;meta name=&quot;google-site-verification&quot;&gt;</code>)
              </label>
              <input
                id="gsc-meta-input"
                type="text"
                placeholder='Paste token or full <meta ... content="..."> tag'
                value={gscMetaInput}
                onChange={(e) => setGscMetaInput(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label htmlFor="gsc-file-input">HTML Verification Filename (Optional)</label>
              <input
                id="gsc-file-input"
                type="text"
                placeholder="google1a2b3c4d5e6f7890.html"
                value={gscFileInput}
                onChange={(e) => setGscFileInput(e.target.value)}
              />
            </div>
          </div>

          {parsedCurrentGsc.htmlFile && (
            <div className="appads-endpoint-row">
              <div>
                <span className="info-label">Active Verification File URL</span>
                <code className="slug-code">{origin}/{parsedCurrentGsc.htmlFile}</code>
              </div>
              <div className="table-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  onClick={() => handleCopy(`/${parsedCurrentGsc.htmlFile}`)}
                >
                  {copiedPath === `/${parsedCurrentGsc.htmlFile}` ? 'Copied' : 'Copy URL'}
                </button>
                <a
                  href={`/${parsedCurrentGsc.htmlFile}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary btn-xs"
                >
                  Open
                </a>
              </div>
            </div>
          )}

          <div className="admin-form-footer">
            <span className="admin-url-preview">
              Vercel tip: keep <strong>Attack Challenge Mode OFF</strong> in Vercel Security settings so automated verification bots are never challenged.
            </span>
            <button type="submit" className="btn btn-primary" disabled={savingGsc}>
              {savingGsc ? 'Saving...' : 'Save Verification Settings'}
            </button>
          </div>
        </form>
      </div>

      {/* Live Search & Company Bot Diagnostics */}
      <div className="admin-panel-card">
        <div className="admin-panel-head">
          <h3>Search &amp; Company Bot Endpoints</h3>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleRunBotDiagnostics}
            disabled={checkingBots}
          >
            {checkingBots ? 'Checking Endpoints...' : 'Run Bot & Search Check'}
          </button>
        </div>

        <div className="appads-endpoints">
          {BASE_BOT_ENDPOINTS.map((item) => (
            <div className="appads-endpoint-row" key={item.path}>
              <div>
                <span className="info-label">{item.label}</span>
                <code className="slug-code">{origin}{item.path}</code>
              </div>
              <div className="table-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  onClick={() => handleCopy(item.path)}
                >
                  {copiedPath === item.path ? 'Copied' : 'Copy URL'}
                </button>
                <a
                  href={item.path}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary btn-xs"
                >
                  Open
                </a>
              </div>
            </div>
          ))}
        </div>

        {serverEnvStatus === 'missing' && (
          <div className="form-error" role="alert" style={{ marginTop: '16px' }}>
            Vercel Serverless Functions could not read <code>VITE_FIREBASE_PROJECT_ID</code>. Add your <code>VITE_FIREBASE_*</code> variables to Vercel Project Settings (Production) and redeploy so dynamic policies, <code>google*.html</code>, and <code>app-ads.txt</code> sync live for non-JS crawlers.
          </div>
        )}

        {botResults.length > 0 && (
          <div className="admin-table-wrap" style={{ marginTop: '16px' }}>
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Endpoint</th>
                  <th>HTTP Status</th>
                  <th>Content Type</th>
                  <th>Crawler Access</th>
                </tr>
              </thead>
              <tbody>
                {botResults.map((row) => (
                  <tr key={row.path}>
                    <td>
                      <code className="slug-code">{row.path}</code>
                    </td>
                    <td className="tabular-nums">{row.status || 'Error'}</td>
                    <td>{row.contentType}</td>
                    <td>
                      <span className={`state-label ${row.ok ? 'state-unread' : 'state-archived'}`}>
                        {row.ok ? 'Accessible (200 OK)' : 'Check Failed'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Live app-ads.txt & ads.txt Verification */}
      <div className="admin-panel-card">
        <div className="admin-panel-head">
          <h3>Google AdMob app-ads.txt &amp; ads.txt</h3>
          <div className="table-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleVerifyLive}
              disabled={verifying}
            >
              {verifying ? 'Checking...' : 'Test Live /app-ads.txt'}
            </button>
            <label className="btn btn-secondary btn-sm" htmlFor="appads-file-upload">
              Upload .txt File
            </label>
            <input
              id="appads-file-upload"
              type="file"
              accept=".txt,text/plain"
              className="file-input-hidden"
              onChange={handleUploadTxt}
            />
          </div>
        </div>

        {verifyResult && (
          <div className="appads-verify-box" role="status" style={{ marginBottom: '16px', marginTop: 0 }}>
            <div className="appads-verify-meta">
              <span className="tabular-nums">HTTP {verifyResult.status}</span>
              <span className="meta-sep" aria-hidden="true">·</span>
              <span>{verifyResult.contentType}</span>
            </div>
            <pre className="appads-verify-pre">{verifyResult.body}</pre>
          </div>
        )}

        <form className="form" onSubmit={handleSave}>
          <div className="appads-helper-row">
            <div className="form-group" style={{ flex: 1 }}>
              <label htmlFor="admob-pub-id">Quick Add Google AdMob Publisher ID</label>
              <input
                id="admob-pub-id"
                type="text"
                placeholder="pub-2184741900702782"
                value={publisherId}
                onChange={(e) => setPublisherId(e.target.value)}
              />
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleAddAdMobLine}
            >
              Append AdMob Line
            </button>
          </div>

          <div className="form-group">
            <label htmlFor="appads-editor">app-ads.txt Content (Plain Text, one line per entry)</label>
            <textarea
              id="appads-editor"
              className="code-textarea"
              rows="7"
              maxLength={20000}
              value={textValue}
              onChange={(e) => setTextValue(e.target.value)}
              required
            />
            <span className="char-counter tabular-nums">
              {textValue.length.toLocaleString()} / 20,000 characters
            </span>
          </div>

          <div className="admin-form-footer">
            <span className="admin-url-preview">
              Served live as <code>text/plain; charset=utf-8</code>
            </span>
            <button type="submit" className="btn btn-primary" disabled={savingAppAds}>
              {savingAppAds ? 'Publishing...' : 'Save & Publish to Root'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default AdminAppAdsTab
