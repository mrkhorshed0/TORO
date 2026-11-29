import { useEffect, useMemo, useState } from 'react'
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore'
import { db, handleFirestoreError, OperationType } from '../../lib/firebase'
import { gamePolicies as starterPolicies } from '../../data/gamePolicies'
import { copyTextToClipboard } from '../../utils/clipboard'
import {
  getPolicyPublicPath,
  isValidEmail,
  normalizeCustomPath,
  pathToDocId,
  sanitizeSlug,
  validateCustomPath,
} from '../../utils/validators'

const MAX_PLAIN_TEXT_LENGTH = 50000
const MAX_HTML_LENGTH = 400000

const DEFAULT_SUMMARY =
  'This document applies exclusively to this game published by Toro. Technical and advertising identifiers are processed strictly to operate gameplay smoothly, prevent fraud, and support ads where enabled.'

const DEFAULT_DATA_COLLECTED =
  'Device model, operating system version, and screen resolution\nAdvertising ID (Google AAID / Amazon Advertising ID) for ad delivery and frequency capping\nApproximate region derived from IP address and anonymized crash or performance diagnostics\nLocal game progress and settings saved on your device'

const EMPTY_FORM = {
  docType: 'privacy',
  contentMode: 'structured',
  customPath: '',
  gameTitle: '',
  platforms: 'Google Play Store · Amazon Appstore',
  lastUpdated: 'November 2026',
  summary: DEFAULT_SUMMARY,
  dataCollectedText: DEFAULT_DATA_COLLECTED,
  plainText: '',
  htmlContent: '',
  usesAdMob: true,
  usesUnityAds: false,
  usesAnalytics: true,
  directedAtChildrenUnder13: false,
  contactEmail: 'torostudio.official@gmail.com',
  studioLocation: 'Rangpur, Bangladesh',
}

function getDefaultPathForTitle(title, docType) {
  const base = sanitizeSlug(title)
  if (!base) return ''
  const suffix = docType === 'terms' ? 'terms' : 'privacy'
  return `${base}-${suffix}`
}

function AdminPoliciesTab() {
  const [policies, setPolicies] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [editingDocId, setEditingDocId] = useState(null)
  const [pathTouched, setPathTouched] = useState(false)
  const [showEditor, setShowEditor] = useState(false)
  const [showHtmlPreview, setShowHtmlPreview] = useState(false)
  const [uploadedFileName, setUploadedFileName] = useState('')
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [copiedId, setCopiedId] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState('')

  useEffect(() => {
    if (!db) {
      setLoading(false)
      return undefined
    }

    const path = 'gamePolicies'
    const unsubscribe = onSnapshot(
      collection(db, path),
      (snapshot) => {
        const rows = []
        snapshot.forEach((docSnap) => {
          rows.push({ id: docSnap.id, ...docSnap.data() })
        })
        rows.sort((a, b) => (a.gameTitle || '').localeCompare(b.gameTitle || ''))
        setPolicies(rows)
        setLoading(false)
      },
      (err) => {
        setLoading(false)
        try {
          handleFirestoreError(err, OperationType.LIST, path)
        } catch {
          setError('Could not load legal documents. Please verify your admin permissions.')
        }
      }
    )

    return () => unsubscribe()
  }, [])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return policies
    return policies.filter((item) => {
      const publicPath = getPolicyPublicPath(item).toLowerCase()
      return (
        (item.gameTitle || '').toLowerCase().includes(q) ||
        (item.slug || '').toLowerCase().includes(q) ||
        publicPath.includes(q) ||
        (item.docType || '').toLowerCase().includes(q)
      )
    })
  }, [policies, search])

  const openCreate = (presetDocType = 'privacy') => {
    setEditingDocId(null)
    setPathTouched(false)
    setShowHtmlPreview(false)
    setUploadedFileName('')
    setForm({
      ...EMPTY_FORM,
      docType: presetDocType,
    })
    setError('')
    setNotice('')
    setShowEditor(true)
  }

  const openEdit = (item) => {
    const resolvedPublic = getPolicyPublicPath(item).replace(/^\/+/, '')
    setEditingDocId(item.id || item.slug)
    setPathTouched(true)
    setShowHtmlPreview(false)
    setUploadedFileName('')
    setForm({
      docType: item.docType === 'terms' ? 'terms' : 'privacy',
      contentMode:
        item.contentMode === 'text' || item.contentMode === 'html'
          ? item.contentMode
          : 'structured',
      customPath: resolvedPublic,
      gameTitle: item.gameTitle || '',
      platforms: item.platforms || 'Google Play Store · Amazon Appstore',
      lastUpdated: item.lastUpdated || 'November 2026',
      summary: item.summary || DEFAULT_SUMMARY,
      dataCollectedText: (item.dataCollected || []).join('\n') || DEFAULT_DATA_COLLECTED,
      plainText: item.plainText || '',
      htmlContent: item.htmlContent || '',
      usesAdMob: Boolean(item.usesAdMob),
      usesUnityAds: Boolean(item.usesUnityAds),
      usesAnalytics: Boolean(item.usesAnalytics),
      directedAtChildrenUnder13: Boolean(item.directedAtChildrenUnder13),
      contactEmail: item.contactEmail || 'torostudio.official@gmail.com',
      studioLocation: item.studioLocation || 'Rangpur, Bangladesh',
    })
    setError('')
    setNotice('')
    setShowEditor(true)
  }

  const handleHtmlFileUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setError('')

    try {
      const text = await file.text()
      if (text.length > MAX_HTML_LENGTH) {
        setError(
          `Uploaded HTML file is too large (${text.length.toLocaleString()} characters). Maximum allowed is ${MAX_HTML_LENGTH.toLocaleString()} characters.`
        )
        return
      }
      setUploadedFileName(file.name)
      setForm((prev) => {
        const baseName = file.name.replace(/\.(html?|txt)$/i, '')
        const nextTitle = prev.gameTitle || baseName
        const nextPath =
          prev.customPath ||
          getDefaultPathForTitle(nextTitle, prev.docType)
        return {
          ...prev,
          contentMode: 'html',
          gameTitle: nextTitle.slice(0, 120),
          customPath: prev.customPath || nextPath,
          htmlContent: text,
        }
      })
      setShowHtmlPreview(true)
    } catch {
      setError('Could not read the selected file. Please upload a valid .html file.')
    } finally {
      e.target.value = ''
    }
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setError('')
    setNotice('')

    const pathCheck = validateCustomPath(form.customPath)
    if (!pathCheck.ok) {
      setError(pathCheck.error)
      return
    }

    const cleanCustomPath = pathCheck.path
    const targetDocId = pathToDocId(cleanCustomPath)
    if (!targetDocId || targetDocId.length < 2 || targetDocId.length > 120) {
      setError('Custom URL path generated an invalid document key. Please shorten or simplify the path.')
      return
    }

    const gameTitle = form.gameTitle.trim().slice(0, 120)
    const platforms = form.platforms.trim().slice(0, 120) || 'Google Play Store · Amazon Appstore'
    const lastUpdated = form.lastUpdated.trim().slice(0, 60) || 'November 2026'
    const contactEmail = form.contactEmail.trim().slice(0, 120) || 'torostudio.official@gmail.com'
    const studioLocation = form.studioLocation.trim().slice(0, 120) || 'Rangpur, Bangladesh'

    if (!gameTitle) {
      setError('Please enter a Game / Document Title.')
      return
    }

    if (!isValidEmail(contactEmail)) {
      setError('Please enter a valid developer contact email address.')
      return
    }

    let summary = form.summary.trim().slice(0, 2000)
    let dataCollected = form.dataCollectedText
      .split('\n')
      .map((line) => line.trim().slice(0, 300))
      .filter(Boolean)
      .slice(0, 20)

    const plainText = form.plainText.trim()
    const htmlContent = form.htmlContent.trim()

    if (form.contentMode === 'structured') {
      if (!summary || dataCollected.length === 0) {
        setError('Please complete Opening Summary and at least one Data Collected item.')
        return
      }
    } else if (form.contentMode === 'text') {
      if (!plainText) {
        setError('Please enter the Privacy Policy or Terms text content.')
        return
      }
      if (plainText.length > MAX_PLAIN_TEXT_LENGTH) {
        setError(`Plain text exceeds ${MAX_PLAIN_TEXT_LENGTH.toLocaleString()} characters.`)
        return
      }
      if (!summary) {
        summary = plainText.slice(0, 400)
      }
      if (dataCollected.length === 0) {
        dataCollected = ['See full document text']
      }
    } else if (form.contentMode === 'html') {
      if (!htmlContent) {
        setError('Please upload an .html file or paste your single-file HTML/CSS/JS code.')
        return
      }
      if (htmlContent.length > MAX_HTML_LENGTH) {
        setError(`HTML file exceeds ${MAX_HTML_LENGTH.toLocaleString()} characters.`)
        return
      }
      if (!summary) {
        summary = `Custom HTML ${form.docType === 'terms' ? 'Terms of Service' : 'Privacy Policy'} for ${gameTitle}.`
      }
      if (dataCollected.length === 0) {
        dataCollected = ['See custom HTML document']
      }
    }

    if (!db) {
      setError('Database is not connected.')
      return
    }

    setSaving(true)
    const firestorePath = `gamePolicies/${targetDocId}`

    const payload = {
      slug: targetDocId,
      customPath: cleanCustomPath,
      docType: form.docType === 'terms' ? 'terms' : 'privacy',
      contentMode: form.contentMode,
      plainText: form.contentMode === 'text' ? plainText : '',
      htmlContent: form.contentMode === 'html' ? htmlContent : '',
      gameTitle,
      platforms,
      summary,
      dataCollected,
      usesAdMob: Boolean(form.usesAdMob),
      usesUnityAds: Boolean(form.usesUnityAds),
      usesAnalytics: Boolean(form.usesAnalytics),
      directedAtChildrenUnder13: Boolean(form.directedAtChildrenUnder13),
      contactEmail,
      studioLocation,
      lastUpdated,
      updatedAt: serverTimestamp(),
    }

    try {
      await setDoc(doc(db, 'gamePolicies', targetDocId), payload)

      // If admin changed the custom URL path during edit, remove old doc cleanly
      if (editingDocId && editingDocId !== targetDocId) {
        await deleteDoc(doc(db, 'gamePolicies', editingDocId))
      }

      setNotice(
        `Saved ${payload.docType === 'terms' ? 'Terms of Service' : 'Privacy Policy'} live at /${cleanCustomPath}`
      )
      setShowEditor(false)
      setEditingDocId(null)
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, firestorePath)
      } catch {
        setError(
          'Unable to save document. Make sure updated firestore.rules are published in Firebase Console.'
        )
      }
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (docId, publicPath) => {
    if (!db) return
    const path = `gamePolicies/${docId}`
    try {
      await deleteDoc(doc(db, 'gamePolicies', docId))
      setConfirmDeleteId('')
      setNotice(`Removed document ${publicPath}`)
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, path)
      } catch {
        setError('Unable to delete document right now.')
      }
    }
  }

  const handleImportStarter = async () => {
    const starter = starterPolicies['toro-game-1']
    if (!starter || !db) return
    setSaving(true)
    setError('')
    const path = 'gamePolicies/toro-game-1'
    try {
      await setDoc(doc(db, 'gamePolicies', 'toro-game-1'), {
        slug: 'toro-game-1',
        customPath: 'p/toro-game-1',
        docType: 'privacy',
        contentMode: 'structured',
        plainText: '',
        htmlContent: '',
        gameTitle: starter.gameTitle,
        platforms: starter.platforms,
        summary: starter.summary,
        dataCollected: starter.dataCollected,
        usesAdMob: starter.usesAdMob,
        usesUnityAds: starter.usesUnityAds,
        usesAnalytics: starter.usesAnalytics,
        directedAtChildrenUnder13: starter.directedAtChildrenUnder13,
        contactEmail: starter.contactEmail,
        studioLocation: starter.studioLocation,
        lastUpdated: starter.lastUpdated,
        updatedAt: serverTimestamp(),
      })
      setNotice('Imported starter policy /p/toro-game-1 into Firestore.')
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, path)
      } catch {
        setError('Unable to import starter policy right now.')
      }
    } finally {
      setSaving(false)
    }
  }

  const handleCopyUrl = async (item) => {
    const publicPath = getPolicyPublicPath(item)
    const url = `${window.location.origin}${publicPath}`
    const ok = await copyTextToClipboard(url)
    if (ok) {
      setCopiedId(item.id || item.slug)
      setTimeout(() => setCopiedId(''), 2500)
    } else {
      setCopiedId('')
    }
  }

  const previewPath = normalizeCustomPath(form.customPath) || 'your-custom-url'
  const originHost =
    typeof window !== 'undefined' ? window.location.origin : 'https://torostudio.vercel.app'

  return (
    <div className="admin-section">
      <div className="admin-toolbar">
        <div>
          <h2 className="admin-section-title">Unlisted Policies &amp; Terms of Service</h2>
          <p className="admin-section-sub">
            Create unlisted Privacy Policies or Terms of Service using structured fields,
            plain text, or a single HTML/CSS/JS file at any custom URL path.
          </p>
        </div>
        <div className="admin-toolbar-actions">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => openCreate('privacy')}
          >
            + New Privacy Policy
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => openCreate('terms')}
          >
            + New Terms of Service
          </button>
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

      {showEditor && (
        <div className="admin-panel-card">
          <div className="admin-panel-head">
            <h3>
              {editingDocId
                ? `Edit Document: /${normalizeCustomPath(form.customPath)}`
                : `Create ${form.docType === 'terms' ? 'Terms of Service' : 'Privacy Policy'}`}
            </h3>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowEditor(false)}
            >
              Cancel
            </button>
          </div>

          <form className="form" onSubmit={handleSave}>
            {/* Document Type & Content Mode Switchers */}
            <div className="admin-form-grid">
              <div className="form-group">
                <label>Document Type</label>
                <div className="segmented-tabs" role="group" aria-label="Document type">
                  <button
                    type="button"
                    className={`segmented-tab ${form.docType === 'privacy' ? 'active' : ''}`}
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        docType: 'privacy',
                        customPath: pathTouched
                          ? prev.customPath
                          : getDefaultPathForTitle(prev.gameTitle, 'privacy'),
                      }))
                    }
                  >
                    Privacy Policy
                  </button>
                  <button
                    type="button"
                    className={`segmented-tab ${form.docType === 'terms' ? 'active' : ''}`}
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        docType: 'terms',
                        customPath: pathTouched
                          ? prev.customPath
                          : getDefaultPathForTitle(prev.gameTitle, 'terms'),
                      }))
                    }
                  >
                    Terms of Service
                  </button>
                </div>
              </div>

              <div className="form-group">
                <label>Format Mode</label>
                <div className="segmented-tabs" role="group" aria-label="Content format mode">
                  <button
                    type="button"
                    className={`segmented-tab ${form.contentMode === 'structured' ? 'active' : ''}`}
                    onClick={() => setForm((prev) => ({ ...prev, contentMode: 'structured' }))}
                  >
                    Structured
                  </button>
                  <button
                    type="button"
                    className={`segmented-tab ${form.contentMode === 'text' ? 'active' : ''}`}
                    onClick={() => setForm((prev) => ({ ...prev, contentMode: 'text' }))}
                  >
                    Plain Text
                  </button>
                  <button
                    type="button"
                    className={`segmented-tab ${form.contentMode === 'html' ? 'active' : ''}`}
                    onClick={() => setForm((prev) => ({ ...prev, contentMode: 'html' }))}
                  >
                    HTML / CSS / JS File
                  </button>
                </div>
              </div>
            </div>

            <div className="admin-form-grid">
              <div className="form-group">
                <label htmlFor="policy-title">Game / App Name</label>
                <input
                  id="policy-title"
                  type="text"
                  maxLength={120}
                  placeholder="e.g. Sky Hopper"
                  value={form.gameTitle}
                  onChange={(e) => {
                    const nextTitle = e.target.value
                    setForm((prev) => ({
                      ...prev,
                      gameTitle: nextTitle,
                      customPath: pathTouched
                        ? prev.customPath
                        : getDefaultPathForTitle(nextTitle, prev.docType),
                    }))
                  }}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="policy-custom-path">Custom URL Path</label>
                <div className="url-input-group">
                  <span className="url-origin-prefix">{originHost}/</span>
                  <input
                    id="policy-custom-path"
                    type="text"
                    maxLength={120}
                    placeholder="e.g. sky-hopper-privacy or games/sky/terms"
                    value={form.customPath}
                    onChange={(e) => {
                      setPathTouched(true)
                      setForm((prev) => ({
                        ...prev,
                        customPath: e.target.value
                          .toLowerCase()
                          .replace(/\s+/g, '-')
                          .replace(/[^a-z0-9-/]/g, ''),
                      }))
                    }}
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="policy-platforms">Store Platforms</label>
                <input
                  id="policy-platforms"
                  type="text"
                  maxLength={120}
                  value={form.platforms}
                  onChange={(e) => setForm({ ...form, platforms: e.target.value })}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="policy-updated">Effective Date Label</label>
                <input
                  id="policy-updated"
                  type="text"
                  maxLength={60}
                  value={form.lastUpdated}
                  onChange={(e) => setForm({ ...form, lastUpdated: e.target.value })}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="policy-email">Developer Contact Email</label>
                <input
                  id="policy-email"
                  type="email"
                  maxLength={120}
                  value={form.contactEmail}
                  onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="policy-location">Studio Location</label>
                <input
                  id="policy-location"
                  type="text"
                  maxLength={120}
                  value={form.studioLocation}
                  onChange={(e) => setForm({ ...form, studioLocation: e.target.value })}
                  required
                />
              </div>
            </div>

            {form.contentMode === 'structured' && (
              <>
                <div className="form-group">
                  <label htmlFor="policy-summary">Opening Summary</label>
                  <textarea
                    id="policy-summary"
                    rows="3"
                    maxLength={2000}
                    value={form.summary}
                    onChange={(e) => setForm({ ...form, summary: e.target.value })}
                    required
                  />
                </div>

                {form.docType === 'privacy' && (
                  <div className="form-group">
                    <label htmlFor="policy-data">Data Categories Collected (one per line)</label>
                    <textarea
                      id="policy-data"
                      rows="4"
                      value={form.dataCollectedText}
                      onChange={(e) => setForm({ ...form, dataCollectedText: e.target.value })}
                      required
                    />
                  </div>
                )}

                <div className="admin-checkbox-grid">
                  <label className="checkbox-item">
                    <input
                      type="checkbox"
                      checked={form.usesAdMob}
                      onChange={(e) => setForm({ ...form, usesAdMob: e.target.checked })}
                    />
                    <span>Uses Google AdMob</span>
                  </label>

                  <label className="checkbox-item">
                    <input
                      type="checkbox"
                      checked={form.usesUnityAds}
                      onChange={(e) => setForm({ ...form, usesUnityAds: e.target.checked })}
                    />
                    <span>Uses Unity Ads</span>
                  </label>

                  <label className="checkbox-item">
                    <input
                      type="checkbox"
                      checked={form.usesAnalytics}
                      onChange={(e) => setForm({ ...form, usesAnalytics: e.target.checked })}
                    />
                    <span>Platform Crash &amp; Performance Analytics</span>
                  </label>

                  <label className="checkbox-item">
                    <input
                      type="checkbox"
                      checked={form.directedAtChildrenUnder13}
                      onChange={(e) =>
                        setForm({ ...form, directedAtChildrenUnder13: e.target.checked })
                      }
                    />
                    <span>Directed at Children Under 13 (COPPA)</span>
                  </label>
                </div>
              </>
            )}

            {form.contentMode === 'text' && (
              <div className="form-group">
                <label htmlFor="policy-plain-text">
                  Full {form.docType === 'terms' ? 'Terms of Service' : 'Privacy Policy'} Text
                </label>
                <textarea
                  id="policy-plain-text"
                  rows="12"
                  maxLength={MAX_PLAIN_TEXT_LENGTH}
                  placeholder="Write or paste your complete Privacy Policy or Terms of Service text here. Separate paragraphs with blank lines."
                  value={form.plainText}
                  onChange={(e) => setForm({ ...form, plainText: e.target.value })}
                  required
                />
                <span className="char-counter tabular-nums">
                  {form.plainText.length.toLocaleString()} / {MAX_PLAIN_TEXT_LENGTH.toLocaleString()} characters
                </span>
              </div>
            )}

            {form.contentMode === 'html' && (
              <div className="form-group">
                <div className="file-upload-row">
                  <label className="btn btn-secondary btn-sm" htmlFor="policy-html-upload">
                    Upload Single .html File
                  </label>
                  <input
                    id="policy-html-upload"
                    type="file"
                    accept=".html,.htm,text/html"
                    className="file-input-hidden"
                    onChange={handleHtmlFileUpload}
                  />
                  {uploadedFileName && (
                    <span className="meta-tag-text">Loaded: {uploadedFileName}</span>
                  )}
                  {form.htmlContent && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setShowHtmlPreview((prev) => !prev)}
                    >
                      {showHtmlPreview ? 'Hide Live Preview' : 'Preview HTML Page'}
                    </button>
                  )}
                </div>

                <label htmlFor="policy-html-code">
                  Single-File HTML / CSS / JS Source
                </label>
                <textarea
                  id="policy-html-code"
                  className="code-textarea"
                  rows="12"
                  maxLength={MAX_HTML_LENGTH}
                  placeholder="<!doctype html><html><head><style>...</style></head><body>...<script>...</script></body></html>"
                  value={form.htmlContent}
                  onChange={(e) => setForm({ ...form, htmlContent: e.target.value })}
                  required
                />
                <span className="char-counter tabular-nums">
                  {form.htmlContent.length.toLocaleString()} / {MAX_HTML_LENGTH.toLocaleString()} characters
                </span>

                {showHtmlPreview && form.htmlContent && (
                  <div className="preview-iframe-wrap">
                    <div className="preview-iframe-bar">
                      <span>Sandboxed Preview</span>
                      <span className="meta-tag-text">Isolated from studio admin session</span>
                    </div>
                    <iframe
                      className="preview-iframe"
                      title="Uploaded HTML Preview"
                      sandbox="allow-scripts"
                      srcDoc={form.htmlContent}
                    />
                  </div>
                )}
              </div>
            )}

            <div className="admin-form-footer">
              <span className="admin-url-preview">
                Live URL: <code>{originHost}/{previewPath}</code>
              </span>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving...' : 'Save & Publish Document'}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="admin-filter-bar">
        <input
          type="search"
          className="admin-search"
          placeholder="Filter by game title, custom URL, or type..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <span className="admin-count tabular-nums">
          {filtered.length} {filtered.length === 1 ? 'document' : 'documents'}
        </span>
      </div>

      {loading ? (
        <div className="admin-panel-card">
          <div className="skeleton-line skeleton-md" />
          <div className="skeleton-line skeleton-lg" />
          <div className="skeleton-line skeleton-md" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="admin-empty-state">
          <h3>No unlisted legal documents saved yet</h3>
          <p>
            Create a Privacy Policy or Terms of Service using structured fields,
            plain text, or a single HTML/CSS/JS file at any custom URL path.
          </p>
          <div className="admin-empty-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => openCreate('privacy')}
            >
              Create Privacy Policy
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => openCreate('terms')}
            >
              Create Terms of Service
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleImportStarter}
              disabled={saving}
            >
              Import Starter Policy (/p/toro-game-1)
            </button>
          </div>
        </div>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Type &amp; Format</th>
                <th>Custom URL</th>
                <th>Updated</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => {
                const docId = item.id || item.slug
                const publicPath = getPolicyPublicPath(item)
                const typeLabel = item.docType === 'terms' ? 'Terms of Service' : 'Privacy Policy'
                const modeLabel =
                  item.contentMode === 'html'
                    ? 'HTML File'
                    : item.contentMode === 'text'
                    ? 'Plain Text'
                    : 'Structured'

                return (
                  <tr key={docId}>
                    <td className="font-semibold text-heading">{item.gameTitle}</td>
                    <td>
                      <span className="meta-tag-text">
                        {typeLabel} · {modeLabel}
                      </span>
                    </td>
                    <td>
                      <code className="slug-code">{publicPath}</code>
                    </td>
                    <td className="tabular-nums">{item.lastUpdated}</td>
                    <td className="text-right">
                      <div className="table-actions">
                        <button
                          type="button"
                          className="btn btn-secondary btn-xs"
                          onClick={() => handleCopyUrl(item)}
                        >
                          {copiedId === docId ? 'Copied' : 'Copy Link'}
                        </button>
                        <a
                          href={publicPath}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-secondary btn-xs"
                        >
                          Open
                        </a>
                        <button
                          type="button"
                          className="btn btn-secondary btn-xs"
                          onClick={() => openEdit(item)}
                        >
                          Edit
                        </button>
                        {confirmDeleteId === docId ? (
                          <>
                            <button
                              type="button"
                              className="btn btn-danger btn-xs"
                              onClick={() => handleDelete(docId, publicPath)}
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-xs"
                              onClick={() => setConfirmDeleteId('')}
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-secondary btn-xs"
                            onClick={() => setConfirmDeleteId(docId)}
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export default AdminPoliciesTab
