import { useEffect, useState } from 'react'
import { doc, serverTimestamp, setDoc } from 'firebase/firestore'
import { db, handleFirestoreError, OperationType } from '../../lib/firebase'
import { useSiteContent } from '../../context/SiteContentContext'
import { copyTextToClipboard } from '../../utils/clipboard'
import {
  DEFAULT_APP_ADS_CONTENT,
  normalizeAppAdsContent,
} from '../../utils/validators'

function AdminAppAdsTab() {
  const { content } = useSiteContent()
  const currentRecord = content.appAds?.content || DEFAULT_APP_ADS_CONTENT

  const [textValue, setTextValue] = useState(currentRecord)
  const [publisherId, setPublisherId] = useState('')
  const [saving, setSaving] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [verifyResult, setVerifyResult] = useState(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [copiedPath, setCopiedPath] = useState('')

  useEffect(() => {
    setTextValue(currentRecord)
  }, [currentRecord])

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://torostudio.vercel.app'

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

    setSaving(true)
    const path = 'siteContent/appAds'
    try {
      await setDoc(doc(db, 'siteContent', 'appAds'), {
        sectionId: 'appAds',
        title: 'Google AdMob app-ads.txt',
        lead: 'Authorized Digital Sellers verification record served dynamically at /app-ads.txt and /ads.txt.',
        content: cleanContent,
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
      setSaving(false)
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
          <h2 className="admin-section-title">Google AdMob app-ads.txt &amp; ads.txt</h2>
          <p className="admin-section-sub">
            Changes saved here go live immediately at your website root URL so Google AdMob crawlers can verify your games without redeploying code.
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

      <div className="admin-panel-card">
        <div className="admin-panel-head">
          <h3>Live Root Endpoints</h3>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleVerifyLive}
            disabled={verifying}
          >
            {verifying ? 'Checking...' : 'Test Live /app-ads.txt'}
          </button>
        </div>

        <div className="appads-endpoints">
          <div className="appads-endpoint-row">
            <div>
              <span className="info-label">Mobile Games Crawler (AdMob)</span>
              <code className="slug-code">{origin}/app-ads.txt</code>
            </div>
            <div className="table-actions">
              <button
                type="button"
                className="btn btn-secondary btn-xs"
                onClick={() => handleCopy('/app-ads.txt')}
              >
                {copiedPath === '/app-ads.txt' ? 'Copied' : 'Copy URL'}
              </button>
              <a
                href="/app-ads.txt"
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary btn-xs"
              >
                Open
              </a>
            </div>
          </div>

          <div className="appads-endpoint-row">
            <div>
              <span className="info-label">Web Crawler Alias</span>
              <code className="slug-code">{origin}/ads.txt</code>
            </div>
            <div className="table-actions">
              <button
                type="button"
                className="btn btn-secondary btn-xs"
                onClick={() => handleCopy('/ads.txt')}
              >
                {copiedPath === '/ads.txt' ? 'Copied' : 'Copy URL'}
              </button>
              <a
                href="/ads.txt"
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary btn-xs"
              >
                Open
              </a>
            </div>
          </div>
        </div>

        {verifyResult && (
          <div className="appads-verify-box" role="status">
            <div className="appads-verify-meta">
              <span>HTTP {verifyResult.status}</span>
              <span className="meta-sep" aria-hidden="true">·</span>
              <span>{verifyResult.contentType}</span>
            </div>
            <pre className="appads-verify-pre">{verifyResult.body}</pre>
          </div>
        )}
      </div>

      <div className="admin-panel-card">
        <div className="admin-panel-head">
          <h3>Edit Authorized Seller Records</h3>
          <div className="file-upload-row">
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
              rows="8"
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
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Publishing...' : 'Save & Publish to Root'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default AdminAppAdsTab
