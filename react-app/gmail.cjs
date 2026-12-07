const { createHash, randomBytes } = require('node:crypto')
const { createServer } = require('node:http')
const { readFile, writeFile, rename, unlink } = require('node:fs/promises')
const { join } = require('node:path')

const scope = 'https://www.googleapis.com/auth/gmail.readonly'
const tokenUrl = 'https://oauth2.googleapis.com/token'
const api = 'https://gmail.googleapis.com/gmail/v1/users/me'

async function json(url, options = {}) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(12000), redirect: 'error' })
  if (!response.ok) {
    const error = Error(response.status === 401 ? 'Gmail authorization expired. Reconnect your account.'
      : response.status === 403 ? 'Google denied Gmail access. Check that Gmail API is enabled and your account is allowed.'
        : `Google returned an error (HTTP ${response.status}).`)
    error.status = response.status
    throw error
  }
  return response.json()
}

async function authorize(client, openBrowser) {
  const verifier = randomBytes(48).toString('base64url')
  const state = randomBytes(32).toString('base64url')
  let complete
  let fail
  const result = new Promise((resolve, reject) => { complete = resolve; fail = reject })
  const server = createServer((request, response) => {
    if (!request.url?.startsWith('/oauth/callback?')) {
      response.writeHead(404).end()
      return
    }
    const callback = new URL(request.url, 'http://127.0.0.1')
    const { searchParams } = callback
    if (request.method !== 'GET' || callback.pathname !== '/oauth/callback' || searchParams.get('state') !== state) {
      response.writeHead(404).end()
      return
    }
    const code = searchParams.get('code')
    response.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' })
      .end(code ? 'Return to Desktop Companion to finish connecting Gmail.' : 'Gmail authorization was canceled. You can close this tab.')
    if (code && !searchParams.has('error')) complete(code)
    else fail(Error('Gmail authorization was canceled or denied.'))
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const redirect_uri = `http://127.0.0.1:${server.address().port}/oauth/callback`
  const params = new URLSearchParams({
    client_id: client.client_id, redirect_uri, response_type: 'code', scope, state,
    access_type: 'offline', prompt: 'consent', code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(verifier).digest('base64url')
  })
  const timer = setTimeout(() => fail(Error('Google sign-in timed out. Try connecting again.')), 180000)
  try {
    void openBrowser(`https://accounts.google.com/o/oauth2/v2/auth?${params}`).catch(fail)
    const code = await result
    return exchange(client, { grant_type: 'authorization_code', code, redirect_uri, code_verifier: verifier })
  } finally { clearTimeout(timer); server.close(); server.closeAllConnections() }
}

function exchange(client, data) {
  return json(tokenUrl, { method: 'POST', body: new URLSearchParams({ ...client, ...data }) })
}

function emailContent(message) {
  const header = name => String(message.payload?.headers?.find(item => item.name.toLowerCase() === name)?.value || '').slice(0, 300)
  const parts = []
  function collect(part) {
    if (!part || part.filename) return
    if (['text/plain', 'text/html'].includes(part.mimeType) && typeof part.body?.data === 'string') parts.push(part)
    for (const child of part.parts || []) collect(child)
  }
  collect(message.payload)
  const part = parts.find(item => item.mimeType === 'text/plain') || parts[0]
  let body = part ? Buffer.from(part.body.data.slice(0, 18000), 'base64url').toString('utf8') : message.snippet || ''
  if (part?.mimeType === 'text/html') body = body.replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\/(?:div|li|p)>|<br\b[^>]*>/gi, '\n').replace(/<[^>]*>/g, ' ')
  return { id: message.id, subject: header('subject') || '(No subject)', from: header('from') || 'Unknown sender',
    date: Number(message.internalDate) || 0, body: body.trim().slice(0, 8000),
    snippet: String(message.snippet || '').slice(0, 360) }
}

function createGmail({ app, safeStorage, dialog, shell, summarize }) {
  const file = () => join(app.getPath('userData'), 'gmail-private.bin')
  let busy = false
  let access
  let nextPage

  async function get() {
    let encrypted
    try { encrypted = await readFile(file()) } catch (error) { if (error.code === 'ENOENT') return null; throw error }
    const { result } = await safeStorage.decryptStringAsync(encrypted)
    return JSON.parse(result)
  }
  async function save(data) {
    if (!await safeStorage.isAsyncEncryptionAvailable()) throw Error('Windows credential encryption is unavailable.')
    const encrypted = await safeStorage.encryptStringAsync(JSON.stringify(data))
    await writeFile(file() + '.tmp', encrypted)
    await rename(file() + '.tmp', file())
  }
  const view = data => ({ account: data?.account || '', messages: data?.messages || [], syncedAt: data?.syncedAt || null })
  async function exclusive(action) {
    if (busy) throw Error('Gmail is already syncing or connecting.')
    busy = true
    try { return await action() } finally { busy = false }
  }
  function gmail(endpoint, accessToken) {
    return json(api + endpoint, { headers: { Authorization: `Bearer ${accessToken}` } })
  }

  return {
    status: async () => view(await get()),
    connect: owner => exclusive(async () => {
      if (await get()) throw Error('Disconnect the current Gmail account before switching.')
      if (!await safeStorage.isAsyncEncryptionAvailable()) throw Error('Windows credential encryption is unavailable.')
      const selection = await dialog.showOpenDialog(owner, { properties: ['openFile'], filters: [{ name: 'Desktop OAuth credentials', extensions: ['json'] }] })
      if (selection.canceled) return view(null)
      let installed
      try { installed = JSON.parse(await readFile(selection.filePaths[0], 'utf8')).installed } catch {}
      if (typeof installed?.client_id !== 'string' || !installed.client_id.endsWith('.apps.googleusercontent.com') ||
          typeof installed.client_secret !== 'string') throw Error('Choose the JSON for a Google Desktop app OAuth client.')
      const client = { client_id: installed.client_id, client_secret: installed.client_secret }
      const tokens = await authorize(client, url => shell.openExternal(url))
      if (!tokens.refresh_token) throw Error('Google did not grant ongoing access. Try connecting again.')
      const profile = await gmail('/profile', tokens.access_token)
      const data = { client, refresh: tokens.refresh_token, account: profile.emailAddress, messages: [], syncedAt: null }
      await save(data)
      return view(data)
    }),
    disconnect: () => exclusive(async () => {
      const data = await get()
      if (!data) return view(null)
      const response = await fetch('https://oauth2.googleapis.com/revoke', {
        method: 'POST', body: new URLSearchParams({ token: data.refresh }), signal: AbortSignal.timeout(12000), redirect: 'error'
      })
      if (!response.ok && response.status !== 400) throw Error('Google could not revoke access. Try again.')
      await unlink(file())
      access = nextPage = undefined
      return view(null)
    }),
    sync: model => exclusive(async () => {
      const data = await get()
      if (!data) return view(null)
      if (!access || access.expires < Date.now()) {
        const refreshed = await exchange(data.client, { grant_type: 'refresh_token', refresh_token: data.refresh }).catch(error => {
          if (error.status === 400) throw Error('Google sign-in expired. Disconnect and reconnect Gmail.')
          throw error
        })
        access = { token: refreshed.access_token, expires: Date.now() + Math.max(0, refreshed.expires_in - 60) * 1000 }
      }
      const query = new URLSearchParams({ q: 'is:important in:inbox newer_than:7d', maxResults: '25' })
      if (nextPage) query.set('pageToken', nextPage)
      const listed = await gmail('/messages?' + query, access.token)
      const byId = new Map(data.messages.map(item => [item.id, item]))
      const missing = (listed.messages || []).filter(item => {
        const existing = byId.get(item.id)
        return !existing || (model && !existing.generated && (existing.attemptModel !== model || Date.now() - existing.attemptAt > 30 * 60000))
      })
      for (const item of missing.slice(0, 6)) {
        const { body, ...email } = emailContent(await gmail('/messages/' + encodeURIComponent(item.id) + '?format=full', access.token))
        const summary = model && body ? await summarize(model, { subject: email.subject, from: email.from, date: email.date, body }).catch(() => null) : null
        byId.set(item.id, { ...email, ...summary, generated: Boolean(summary), attemptModel: model, attemptAt: Date.now() })
        data.messages = [...byId.values()].sort((a, b) => b.date - a.date).slice(0, 150)
        await save(data)
      }
      if (missing.length <= 6) nextPage = listed.nextPageToken
      data.syncedAt = Date.now()
      await save(data)
      return view(data)
    })
  }
}
module.exports = { createGmail, emailContent }
