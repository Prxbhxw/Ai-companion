const path = require('node:path')
const { stat } = require('node:fs/promises')
const { pathToFileURL, fileURLToPath } = require('node:url')
const { setTimeout: delay } = require('node:timers/promises')

const audioExtensions = ['mp3', 'wav', 'ogg', 'opus', 'flac', 'm4a', 'aac', 'webm']
const audius = 'https://api.audius.co/v1'
const text = (value, limit = 180) => typeof value === 'string' ? value.trim().slice(0, limit) : ''

function supportedFile(file) {
  return typeof file === 'string' && path.isAbsolute(file) && !file.startsWith('\\\\') &&
    audioExtensions.includes(path.extname(file).toLowerCase().slice(1))
}

async function readTags(file, artwork = false) {
  try {
    const { parseFile, selectCover } = await import('music-metadata')
    const { common, format } = await parseFile(file, { skipCovers: !artwork, maxMemoryAllocation: 4 * 1024 * 1024 })
    const result = {
      title: text(common.title) || path.basename(file, path.extname(file)),
      artist: text(common.artist), album: text(common.album),
      year: Number.isInteger(common.year) ? common.year : undefined,
      duration: Number.isFinite(format.duration) ? format.duration : undefined
    }
    const cover = artwork && selectCover(common.picture)
    if (cover && /^image\/(?:jpeg|png|webp)$/i.test(cover.format) && cover.data.length <= 3 * 1024 * 1024) {
      result.artwork = `data:${cover.format};base64,${Buffer.from(cover.data).toString('base64')}`
    }
    return result
  } catch {
    return { title: path.basename(file, path.extname(file)) }
  }
}

async function trackDetails(url) {
  if (typeof url !== 'string' || !url.startsWith('file:')) return null
  try {
    const file = fileURLToPath(url)
    if (!supportedFile(file) || !(await stat(file)).isFile()) return null
    return await readTags(file, true)
  } catch { return null }
}

function coverUrl(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : ''
  } catch { return '' }
}

async function audioFiles(paths) {
  if (!Array.isArray(paths)) return []
  const checked = await Promise.all(paths.slice(0, 100).map(async file => {
    if (!supportedFile(file)) return null
    try {
      if (!(await stat(file)).isFile()) return null
      const url = pathToFileURL(file).href
      return { id: url, url, ...await readTags(file), source: 'offline' }
    } catch { return null }
  }))
  return checked.filter(Boolean)
}

async function catalog(endpoint, params = {}) {
  const query = new URLSearchParams({ ...params, app_name: 'DesktopCompanion' })
  const attempt = () => fetch(`${audius}${endpoint}?${query}`, {
    signal: AbortSignal.timeout(5000), redirect: endpoint === '/resolve' ? 'manual' : 'error'
  })
  let response = await attempt().catch(() => null)
  if (!response || response.status === 429 || response.status >= 500) {
    await response?.body?.cancel()
    await delay(400)
    response = await attempt()
  }
  if (endpoint === '/resolve' && response.status >= 300 && response.status < 400) {
    const location = new URL(response.headers.get('location') || '/', audius)
    const track = location.origin === new URL(audius).origin && /^\/v1\/tracks\/([A-Za-z0-9]{1,30})\/?$/.exec(location.pathname)
    return track ? catalog(`/tracks/${track[1]}`) : []
  }
  if (response.status === 404) return []
  if (!response.ok) throw Error('Audius search is currently unavailable.')
  const { data } = await response.json()
  return Array.isArray(data) ? data : data && typeof data === 'object' ? [data] : []
}

function tracksFrom(data) {
  const unique = new Map(data.filter(track => track?.is_streamable === true && track.is_available !== false &&
    typeof track.id === 'string' && /^[A-Za-z0-9]{1,30}$/.test(track.id) && typeof track.title === 'string')
    .map(track => [track.id, {
      id: `audius:${track.id}`,
      title: track.title.slice(0, 180),
      artist: typeof track.user?.name === 'string' ? track.user.name.slice(0, 100) : '',
      album: text(track.album?.name || track.album?.title || track.album),
      genre: text(track.genre),
      year: /^\d{4}-/.test(track.release_date || '') ? Number(track.release_date.slice(0, 4)) : undefined,
      duration: Number.isFinite(track.duration) ? track.duration : undefined,
      artwork: coverUrl(track.artwork?.['480x480'] || track.artwork?.['150x150']),
      downloadable: track.is_downloadable === true,
      url: `${audius}/tracks/${track.id}/stream?app_name=DesktopCompanion`,
      source: 'online'
    }]))
  return [...unique.values()]
}

async function searchMusic(value, discover = false) {
  if (discover === true) return tracksFrom(await catalog('/tracks/trending', { limit: '12' }))
  const query = text(value, 500)
  if (!query) return []
  if (/^https:\/\//i.test(query)) {
    const link = new URL(query)
    if (link.username || link.password) return []
    const id = link.hostname === 'api.audius.co' && /^\/v1\/tracks\/([A-Za-z0-9]+)(?:\/stream)?\/?$/.exec(link.pathname)?.[1]
    if (id) return tracksFrom(await catalog(`/tracks/${id}`))
    if (!['audius.co', 'www.audius.co'].includes(link.hostname)) return []
    link.search = ''
    link.hash = ''
    return tracksFrom(await catalog('/resolve', { url: link.href }))
  }
  const plain = query.replace(/[“”"]/g, '').replace(/\s+(?:official (?:video|audio)|lyrics|lyric video)\s*$/i, '').trim()
  const titles = plain.split(/\s+(?:[-–—]|by)\s+/i).map(part => part.trim()).filter(Boolean)
  const variants = [...new Set([plain, ...titles])].slice(0, 3)
  const attempts = await Promise.allSettled(variants.map(value => catalog('/tracks/search', { query: value, limit: '50' })))
  if (attempts.every(attempt => attempt.status === 'rejected')) throw Error('Audius search is currently unavailable.')
  return tracksFrom(attempts.flatMap(attempt => attempt.status === 'fulfilled' ? attempt.value : []))
}

async function downloadUrl(id) {
  if (typeof id !== 'string' || !/^audius:[A-Za-z0-9]{1,30}$/.test(id)) return null
  const trackId = id.slice(7)
  const [track] = await catalog(`/tracks/${trackId}`)
  if (track?.is_downloadable !== true) return null
  return `${audius}/tracks/${trackId}/download?app_name=DesktopCompanion`
}

async function appleTrackMetadata(value, lookup = false) {
  const query = text(value, 500)
  if (!query) return []
  const params = new URLSearchParams({ entity: 'song', limit: '12', country: 'IN' })
  if (lookup) {
    const url = new URL(query)
    if (url.protocol !== 'https:' || !['music.apple.com', 'itunes.apple.com'].includes(url.hostname) ||
        url.username || url.password) return []
    const id = url.searchParams.get('i') || /\/song\/[^/]+\/(\d+)\/?$/.exec(url.pathname)?.[1]
    if (!/^\d{1,20}$/.test(id || '')) return []
    params.set('id', id)
    const region = /^\/([a-z]{2})\//i.exec(url.pathname)?.[1]
    if (region) params.set('country', region.toUpperCase())
  } else {
    params.set('term', query.replace(/\s+by\s+/i, ' '))
    params.set('media', 'music')
  }
  const response = await fetch(`https://itunes.apple.com/${lookup ? 'lookup' : 'search'}?${params}`, {
    signal: AbortSignal.timeout(5500), redirect: 'error'
  })
  if (!response.ok) throw Error('Apple Music metadata is unavailable.')
  const { results } = await response.json()
  return (Array.isArray(results) ? results : []).filter(row => row.kind === 'song' && (!lookup || String(row.trackId) === params.get('id')))
    .map(row => ({ title: text(row.trackName), artist: text(row.artistName), album: text(row.collectionName),
      url: coverUrl(row.trackViewUrl) })).filter(row => row.title && row.url).slice(0, 12)
}

module.exports = { audioExtensions, audioFiles, searchMusic, trackDetails, downloadUrl, appleTrackMetadata }
