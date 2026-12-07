export function normalizeMusic(value) {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

const versionKinds = /\b(?:remix|cover|karaoke|instrumental|nightcore|sped up|slowed|live|acoustic|radio edit|remaster(?:ed)?|extended)\b/g
const titleKey = value => normalizeMusic(value.replace(/\s*\((?:official )?(?:music video|audio|lyrics|lyric video|visualizer)\)\s*$/i, ''))
const artistNames = value => value.split(/\s+(?:feat\.?|ft\.?|and)\s+|[,/&]/i).map(normalizeMusic).filter(Boolean)
const featured = /\s*\((?:feat\.?|ft\.?)\s+([^)]*)\)\s*$/i
const verifiedAudioTracks = new Map([['FWuEGWeTRu8', '7eQoMQdE4JqngwYDOqLBU0']])

export function embeddedAudioForVideo(videoId) {
  const trackId = verifiedAudioTracks.get(videoId)
  return trackId ? { provider: 'Spotify', trackId, audioOnly: true } : null
}

export function musicIdentity(value) {
  const separators = /^(.+?)\s+by\s+(.+)$/i.exec(value)
  return { title: separators?.[1] || value, artist: separators?.[2] || '' }
}

function oneEdit(a, b) {
  if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 5) return false
  if (a.length > b.length) [a, b] = [b, a]
  const offset = a.length === b.length ? 0 : 1
  const mismatch = [...a].findIndex((char, index) => char !== b[index])
  if (mismatch < 0) return true
  return a.slice(mismatch + (offset ? 0 : 1)) === b.slice(mismatch + 1)
}

function matchesArtist(actual, requested) {
  const candidates = artistNames(actual)
  return artistNames(requested).every(key => candidates.some(candidate => candidate === key || oneEdit(candidate, key)))
}

export function confirmedRelease(tracks, { title, artist }) {
  if (!artist) return null
  return tracks.find(track => {
    const guest = featured.exec(track.title)
    return titleKey(track.title.replace(featured, '')) === titleKey(title.replace(featured, '')) &&
      matchesArtist([track.artist, guest?.[1]].filter(Boolean).join(', '), artist)
  }) || null
}

export function rankMusic(tracks, query, identity = musicIdentity(query)) {
  const key = normalizeMusic(`${identity.title} ${identity.artist}`)
  const requestedTitle = titleKey(identity.title)
  const requestedVersions = new Set(requestedTitle.match(versionKinds) || [])
  const tokens = key.split(' ').filter(Boolean)
  return tracks.map(track => {
    const title = titleKey(track.title)
    const artist = normalizeMusic(track.artist || '')
    const combined = new Set(`${title} ${artist}`.split(' '))
    const hitCount = tokens.filter(token => combined.has(token)).length
    const explicitArtist = Boolean(identity.artist)
    const exact = explicitArtist ? title === requestedTitle && matchesArtist(track.artist || '', identity.artist)
      : key === title || key === `${artist} ${title}` || key === `${title} ${artist}`
    const candidateVersions = new Set(title.match(versionKinds) || [])
    const differentVersion = [...candidateVersions].some(version => !requestedVersions.has(version)) ||
      [...requestedVersions].some(version => !candidateVersions.has(version))
    const related = title.includes(requestedTitle) || (hitCount > 0 && tokens.some(token => title.split(' ').includes(token)))
    const score = (exact ? 120 : related ? 25 : 0) + hitCount * 4 - (differentVersion ? 24 : 0)
    return { track, confidence: exact && !differentVersion, score: related || exact ? score : 0 }
  }).sort((a, b) => b.score - a.score)
}

export function musicLink(input) {
  try {
    const url = new URL(input.startsWith('www.') ? `https://${input}` : input)
    if (url.protocol !== 'https:' || url.username || url.password) return null
    if (['audius.co', 'www.audius.co', 'api.audius.co'].includes(url.hostname)) return { provider: 'Audius', url: url.href }
    if (['www.youtube.com', 'youtube.com', 'music.youtube.com', 'm.youtube.com', 'youtu.be'].includes(url.hostname)) {
      const id = url.hostname === 'youtu.be' ? url.pathname.split('/')[1] :
        url.pathname === '/watch' ? url.searchParams.get('v') : /^\/(?:shorts|embed|live)\/([^/]+)/.exec(url.pathname)?.[1]
      return { provider: 'YouTube', url: url.href, videoId: /^[A-Za-z0-9_-]{11}$/.test(id || '') ? id : null }
    }
    if (url.hostname === 'open.spotify.com') {
      const trackId = /^\/(?:intl-[a-z-]+\/)?track\/([A-Za-z0-9]{22})\/?$/.exec(url.pathname)?.[1]
      return { provider: 'Spotify', url: url.href, trackId }
    }
    if (['music.apple.com', 'itunes.apple.com'].includes(url.hostname)) {
      const trackId = url.searchParams.get('i') || /\/song\/[^/]+\/(\d+)\/?$/.exec(url.pathname)?.[1]
      return { provider: 'Apple Music', url: url.href, trackId: /^\d{1,20}$/.test(trackId || '') ? trackId : undefined }
    }
    if (['soundcloud.com', 'www.soundcloud.com'].includes(url.hostname)) {
      const isTrack = /^\/[^/]+\/[^/]+\/?$/.test(url.pathname) && !/\/(?:sets|tracks|albums|reposts|likes)\/?$/.test(url.pathname)
      return { provider: 'SoundCloud', url: url.href, isTrack }
    }
    if (['audiomack.com', 'www.audiomack.com'].includes(url.hostname)) {
      const song = /^\/([a-z0-9-]+)\/song\/([a-z0-9-]+)\/?$/i.exec(url.pathname)
      return { provider: 'Audiomack', url: url.href, embedPath: song ? `/${song[1]}/song/${song[2]}` : undefined }
    }
    if (/\.(?:mp3|wav|ogg|oga|opus|flac|m4a|aac|weba)(?:$)/i.test(url.pathname) &&
        !url.port && /^[a-z0-9-]+(?:\.[a-z0-9-]+)+\.[a-z]{2,}$|^[a-z0-9-]+\.[a-z]{2,}$/i.test(url.hostname) &&
        !/\.(?:local|localhost|internal|test|invalid|example)$/i.test(url.hostname)) {
      let title = url.pathname.split('/').at(-1).replace(/\.[^.]+$/, '')
      try { title = decodeURIComponent(title) } catch {}
      return { provider: 'Direct audio', url: url.href, title: title.slice(0, 180) || 'Audio stream' }
    }
    return null
  } catch { return null }
}

export function youtubeSong({ title, artist }) {
  const cleaned = title.replace(/\s*[\[(](?:official\s+)?(?:music\s+video|lyric\s+video|lyrics|audio|video|visualizer|hd|4k)[\])]\s*$/i, '').trim()
  const channel = (artist || '').replace(/\s+-\s+Topic$/i, '').trim()
  const pair = /^(.+?)\s+[-–—]\s+(.+)$/.exec(cleaned)
  if (!pair) return { title: cleaned, artist: channel }
  const [, left, right] = pair
  const channelKey = normalizeMusic(channel).replaceAll(' ', '')
  const isChannel = part => part.split(/[,/&]/).some(name => {
    const key = normalizeMusic(name).replaceAll(' ', '')
    return key.length >= 3 && channelKey.includes(key)
  })
  return isChannel(right) && !isChannel(left) ? { title: left, artist: right } : { title: right, artist: left }
}
