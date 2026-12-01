import test from 'node:test'
import assert from 'node:assert/strict'
import {
  getCandidateDocIdsForPathname,
  getPolicyPublicPath,
  isValidEmail,
  isValidPolicySlug,
  normalizeAppAdsContent,
  normalizeContactForm,
  normalizeCustomPath,
  normalizeGscHtmlFile,
  normalizeGscMetaToken,
  parseGscVerification,
  pathToDocId,
  sanitizeSlug,
  serializeGscVerification,
  validateCustomPath,
} from './validators.js'

test('sanitizeSlug normalizes titles into clean URL slugs', () => {
  assert.equal(sanitizeSlug('Sky Hopper 2!'), 'sky-hopper-2')
  assert.equal(sanitizeSlug('  ---Toro Game--1--- '), 'toro-game-1')
  assert.equal(sanitizeSlug('a'.repeat(80)).length, 64)
})

test('isValidPolicySlug validates unlisted game privacy policy slugs', () => {
  assert.equal(isValidPolicySlug('toro-game-1'), true)
  assert.equal(isValidPolicySlug('games__sky_hopper__privacy'), true)
  assert.equal(isValidPolicySlug('a'), false)
  assert.equal(isValidPolicySlug('../admin'), false)
  assert.equal(isValidPolicySlug('UpperCase'), false)
  assert.equal(isValidPolicySlug('-leading'), false)
})

test('normalizeCustomPath and validateCustomPath support flexible custom paths while protecting reserved studio routes', () => {
  assert.equal(normalizeCustomPath('/Sky Hopper/Privacy/'), 'sky-hopper/privacy')
  assert.equal(
    normalizeCustomPath('https://torostudio.online/games/runner/terms?ref=1'),
    'games/runner/terms'
  )

  const okNested = validateCustomPath('/games/sky-hopper/privacy')
  assert.equal(okNested.ok, true)
  assert.equal(okNested.path, 'games/sky-hopper/privacy')
  assert.equal(pathToDocId(okNested.path), 'games__sky-hopper__privacy')

  const okRoot = validateCustomPath('sky-hopper-terms')
  assert.equal(okRoot.ok, true)
  assert.equal(okRoot.path, 'sky-hopper-terms')

  assert.equal(validateCustomPath('/about').ok, false)
  assert.equal(validateCustomPath('/khorshed/admin').ok, false)
  assert.equal(validateCustomPath('/api/app-ads').ok, false)
  assert.equal(validateCustomPath('/p').ok, false)
})

test('getCandidateDocIdsForPathname and getPolicyPublicPath preserve legacy /p/slug and custom paths', () => {
  assert.deepEqual(getCandidateDocIdsForPathname('/p/toro-game-1'), [
    'p__toro-game-1',
    'toro-game-1',
  ])
  assert.deepEqual(getCandidateDocIdsForPathname('/games/sky/terms'), [
    'games__sky__terms',
  ])
  assert.equal(
    getPolicyPublicPath({ slug: 'games__sky__terms', customPath: 'games/sky/terms' }),
    '/games/sky/terms'
  )
  assert.equal(getPolicyPublicPath({ slug: 'toro-game-1' }), '/p/toro-game-1')
})

test('normalizeAppAdsContent normalizes line endings and trims trailing whitespace', () => {
  const result = normalizeAppAdsContent(
    '  google.com, pub-2184741900702782, DIRECT, f08c47fec0942fa0  \r\n# comment  \r\n'
  )
  assert.equal(
    result,
    'google.com, pub-2184741900702782, DIRECT, f08c47fec0942fa0\n# comment'
  )
})

test('isValidEmail validates studio and visitor email addresses', () => {
  assert.equal(isValidEmail('torostudio.official@gmail.com'), true)
  assert.equal(isValidEmail('player@example.co.uk'), true)
  assert.equal(isValidEmail('not-an-email'), false)
  assert.equal(isValidEmail('missing@domain'), false)
  assert.equal(isValidEmail(''), false)
})

test('normalizeContactForm enforces required fields and sanitizes topic', () => {
  const topics = ['Player Support', 'Game Feedback']

  const empty = normalizeContactForm(
    { name: '  ', email: 'a@b.com', topic: 'Player Support', message: 'Hi' },
    topics
  )
  assert.equal(empty.ok, false)

  const badEmail = normalizeContactForm(
    { name: 'Toro Player', email: 'bad', topic: 'Player Support', message: 'Hi' },
    topics
  )
  assert.equal(badEmail.ok, false)

  const valid = normalizeContactForm(
    {
      name: '  Khorshed  ',
      email: ' player@example.com ',
      topic: 'InjectedTopic',
      message: ' Great game! ',
    },
    topics
  )
  assert.equal(valid.ok, true)
  assert.deepEqual(valid.data, {
    name: 'Khorshed',
    email: 'player@example.com',
    topic: 'Player Support',
    message: 'Great game!',
  })
})

test('Google Search Console token and HTML file helpers parse snippets cleanly', () => {
  assert.equal(
    normalizeGscMetaToken('<meta name="google-site-verification" content="AbCdEfGh1234567890_xyz" />'),
    'AbCdEfGh1234567890_xyz'
  )
  assert.equal(normalizeGscMetaToken('AbCdEfGh1234567890_xyz'), 'AbCdEfGh1234567890_xyz')
  assert.equal(normalizeGscMetaToken('<script>alert(1)</script>'), '')

  assert.equal(
    normalizeGscHtmlFile('google-site-verification: google1a2b3c4d5e6f7890.html'),
    'google1a2b3c4d5e6f7890.html'
  )
  assert.equal(
    normalizeGscHtmlFile('https://torostudio.online/google1a2b3c4d5e6f7890.html'),
    'google1a2b3c4d5e6f7890.html'
  )
  assert.equal(normalizeGscHtmlFile('evil.html'), '')

  const serialized = serializeGscVerification({
    metaToken: 'AbCdEfGh1234567890_xyz',
    htmlFile: 'google1a2b3c4d5e6f7890.html',
  })
  assert.equal(serialized, 'AbCdEfGh1234567890_xyz|google1a2b3c4d5e6f7890.html')
  assert.deepEqual(parseGscVerification(serialized), {
    metaToken: 'AbCdEfGh1234567890_xyz',
    htmlFile: 'google1a2b3c4d5e6f7890.html',
  })
})

