import { useEffect, useRef, useState } from 'react'
import { confirmedRelease, musicIdentity, musicLink, normalizeMusic, rankMusic } from './music-search.js'
import { canEmbed } from './MusicProviderPlayer.jsx'
import { playlistOrder, shuffleTracks } from './music-queue.js'

const titleOf = track => track.artist ? `${track.title} — ${track.artist}` : track.title

export function useMusicPlayer(library, saveLibrary, savedPlaylists = []) {
  const audio = useRef(null)
  const playlist = useRef([])
  const playlistId = useRef(null)
  const request = useRef(0)
  const active = useRef(null)
  const manuallyPaused = useRef(false)
  const youtubeTime = useRef(0)
  const [track, setTrack] = useState(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [volume, setVolume] = useState(.8)
  const [status, setStatus] = useState('')
  const [onlineResults, setOnlineResults] = useState([])
  const [external, setExternal] = useState(null)
  const [embed, setEmbed] = useState(null)
  const [searching, setSearching] = useState(false)
  const [shuffle, setShuffle] = useState(false)
  const [autoplay, setAutoplay] = useState(true)
  const [downloading, setDownloading] = useState(false)

  function pausePlayback() {
    const interrupted = active.current || !audio.current?.paused
    manuallyPaused.current = true
    request.current++
    audio.current?.pause()
    void window.companion?.closeMusicProviderWindow?.()
    setPlaying(false)
    setSearching(false)
    setEmbed(null)
    const message = active.current ? `Paused ${active.current.title}.` : 'No song is loaded.'
    if (interrupted) setStatus(message)
    return message
  }
  useEffect(() => window.companion?.onPauseOnHide?.(pausePlayback), [])
  useEffect(() => window.companion?.onMinimizeVideo?.(minimizeYouTube), [])

  useEffect(() => {
    if (!playlistId.current) return
    const saved = savedPlaylists.find(item => item.id === playlistId.current)
    const tracks = Array.isArray(saved?.tracks) ? saved.tracks : []
    const nowPlaying = active.current
    const previous = playlist.current
    if (!nowPlaying || !previous.length) return
    const valid = new Set(tracks.map(item => item.id))
    const order = previous.filter(item => item.id === nowPlaying.id || valid.has(item.id))
    const seen = new Set(order.map(item => item.id))
    const newTracks = tracks.filter(item => !seen.has(item.id))
    playlist.current = [...order, ...(shuffle ? shuffleTracks(newTracks) : newTracks)]
  }, [savedPlaylists, shuffle])

  async function play(item, list, requestId = ++request.current, savedId = null) {
    if (requestId !== request.current) return ''
    void window.companion?.closeMusicProviderWindow?.()
    setSearching(false)
    setEmbed(null)
    manuallyPaused.current = false
    const player = audio.current
    playlist.current = list
    playlistId.current = savedId
    active.current = item
    setTrack(item)
    setPlaying(false)
    setTime(0)
    setDuration(0)
    if (item.source === 'youtube') {
      const source = musicLink(item.url)
      player.pause()
      player.removeAttribute('src')
      player.load()
      if (!source?.videoId) {
        setStatus('This saved YouTube link does not point to a video.')
        return 'This saved YouTube link does not point to a video.'
      }
      youtubeTime.current = 0
      setEmbed({ ...source, title: item.title, requestId, start: 0, minimized: false })
      const message = 'Opened the YouTube player in Music.'
      setStatus(message)
      if (!item.artist && window.companion) {
        window.companion.youtubeDetails(source.videoId).then(details => {
          if (!details || requestId !== request.current) return
          active.current = { ...item, ...details }
          setTrack(active.current)
        }).catch(() => {})
      }
      return message
    }
    setStatus(`Loading ${item.title}…`)
    player.src = item.url
    if (item.source === 'offline' && item.url.startsWith('file:') && window.companion) {
      window.companion.musicDetails(item.url).then(details => {
        if (!details || active.current?.id !== item.id) return
        const enriched = { ...item, ...details }
        active.current = enriched
        setTrack(enriched)
      }).catch(() => {})
    }
    let timeout
    try {
      await Promise.race([player.play(), new Promise((_, reject) => {
        timeout = setTimeout(() => reject(Error('Music took too long to load.')), 12000)
      })])
      if (requestId !== request.current) return ''
      const message = `Playing ${titleOf(item)}.`
      setStatus(message)
      return message
    } catch {
      if (requestId !== request.current) return ''
      player.pause()
      const message = item.source === 'offline'
        ? 'Could not play this file. Check that it still exists and has a supported audio format.'
        : item.source === 'direct' ? 'This audio link could not stream. Check that it is public and points directly to an audio file.'
          : 'This Audius track could not stream. Try another result.'
      setStatus(message)
      return message
    } finally { clearTimeout(timeout) }
  }

  async function openAudioRelease(release) {
    pausePlayback()
    try {
      await window.companion.openMusicProviderWindow(release.url)
      const message = `Opened the official audio release${release.title ? ` for “${release.title}”` : ''}. Press Play in the Audiomack player.`
      setStatus(message)
      return message
    } catch {
      const message = 'The Audiomack window could not load. Use Open Audiomack to open the official release.'
      setStatus(message)
      return message
    }
  }

  async function findLinkedAudio(item, requestId, onChoices, onSource) {
    setSearching(true)
    setOnlineResults([])
    setExternal(item)
    onSource?.(item)
    setStatus('Looking for an audio match…')
    let message
    try {
      const details = (await window.companion.musicReference(item.url, true))[0]
      if (requestId !== request.current) return ''
      if (!details?.title) {
        message = 'Could not read the song title from this link. Search by song and artist.'
      } else {
        const { title, artist } = details
        const identity = { title, artist }
        const local = artist && rankMusic(library, title, identity).find(entry => entry.confidence)?.track
        const results = local ? [local] : await window.companion.searchMusic(artist ? `${title} by ${artist}` : title)
        if (requestId !== request.current) return ''
        const ranked = rankMusic(results, title, identity)
        const match = artist && ranked.find(entry => entry.confidence)?.track
        if (match) {
          return play(match, [match], requestId)
        }
        const candidates = ranked.filter(entry => entry.score > 0).slice(0, 10).map(({ track }) => track)
        setOnlineResults(candidates)
        if (candidates.length) onChoices?.(candidates.slice(0, 4))
        message = candidates.length ? 'No confirmed audio match for this version. Choose an alternative if it matches the recording you want.'
          : `No matching audio stream for “${title}” was found. You can import the audio file in Downloads.`
      }
    } catch {
      message = 'Audio search is unavailable. Try again or play a file from Downloads.'
    } finally {
      if (requestId === request.current) setSearching(false)
    }
    if (requestId !== request.current) return ''
    setStatus(message)
    return message
  }

  async function playByName(value, onlineOnly = false, onChoices, onSource) {
    const query = value.trim().replace(/^(["“])(.+)(["”])$/, '$2')
    const key = normalizeMusic(query)
    if (!key) return 'Enter a song title or artist.'
    const requestId = ++request.current
    const discover = /^(?:any(?:\s+song|\s+track|\s+music)?|anything|something|some music|some songs|music|a song)$/.test(key)
    const saved = [...new Map([...library, ...savedPlaylists.flatMap(list => list.tracks)].map(item => [item.id, item])).values()]
    const exact = rankMusic(saved, query).find(item => item.confidence)?.track
    setSearching(false)
    setOnlineResults([])
    setExternal(null)
    if (!onlineOnly && (exact || (discover && saved[0]))) return play(exact || saved[0], saved, requestId)
    if (!window.companion) return 'Use Desktop Companion to stream from Audius.'
    const link = musicLink(query)
    const audiusLink = link?.provider === 'Audius' || /^https:\/\/api\.audius\.co\/v1\/tracks\//i.test(query)
    if (link?.provider === 'Direct audio') {
      const item = { id: link.url, url: link.url, title: link.title, source: 'direct' }
      return play(item, [item], requestId)
    }
    if (link?.provider === 'YouTube' && link.videoId) {
      const item = { id: `youtube:${link.videoId}`, url: link.url, title: 'YouTube video', source: 'youtube' }
      return play(item, [item], requestId)
    }
    if (link?.provider === 'Apple Music' && link.trackId) {
      return findLinkedAudio(link, requestId, onChoices, onSource)
    }
    if (link && !audiusLink) {
      setExternal(link)
      onSource?.(link)
      const inline = canEmbed(link)
      const message = inline ? `Open the ${link.provider} player in Music to play this exact link. Playback depends on the provider.`
        : `Open this link in ${link.provider}.`
      setStatus(message)
      return message
    }
    if (/^(?:https?:\/\/|www\.)/i.test(query) && !audiusLink) {
      const message = 'Paste an Audius track link, a YouTube or Spotify link, or enter a song name.'
      setStatus(message)
      return message
    }
    setStatus('Searching Audius…')
    setSearching(true)
    async function offerSource() {
      const references = await window.companion.musicReference(query, false).catch(() => [])
      if (requestId !== request.current) return
      const reference = confirmedRelease(references, musicIdentity(query)) ||
        rankMusic(references, query).find(item => item.confidence)?.track
      const source = reference ? { provider: 'Apple Music', url: reference.url }
        : { provider: 'YouTube', url: `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}` }
      setExternal(source)
      onSource?.(source)
    }
    try {
      const results = await window.companion.searchMusic(query, discover)
      if (requestId !== request.current) return ''
      if (discover && results.length) {
        setOnlineResults(results)
        return play(results[0], results, requestId)
      }
      const ranked = rankMusic(results, query)
      const matches = ranked.filter(item => audiusLink || item.score > 0).slice(0, 15)
      setOnlineResults(matches.map(item => item.track))
      if (audiusLink && link) setExternal(link)
      if (audiusLink && results.length) return play(results[0], results, requestId)
      const verified = matches.filter(item => item.confidence)
      const artist = musicIdentity(query).artist
      const versions = new Set(verified.map(item => normalizeMusic(item.track.artist || '')))
      if (verified.length && (artist || versions.size === 1)) {
        for (const { track: candidate } of verified.slice(0, 2)) {
          const message = await play(candidate, [candidate], requestId)
          if (requestId !== request.current || !message.startsWith('This Audius track')) return message
        }
      }
      if (!audiusLink) {
        await offerSource()
        if (requestId !== request.current) return ''
      }
      if (matches.length) onChoices?.(matches.slice(0, 4).map(item => item.track))
      const message = matches.length ? 'No confirmed version played. Pick an alternative or open the source link.' :
        audiusLink ? 'This Audius link did not resolve to a streamable track.' : `Audius has no playable match for “${query}”. Use the source link to look for the recording.`
      setStatus(message)
      return message
    } catch {
      if (requestId !== request.current) return ''
      if (!audiusLink) await offerSource()
      if (requestId !== request.current) return ''
      setStatus('Audius is unavailable. Your offline files are still available.')
      return 'Audius is unavailable. Your offline files are still available.'
    } finally { if (requestId === request.current) setSearching(false) }
  }

  async function addFiles(files) {
    try {
      let tracks
      if (window.companion) {
        tracks = files ? await window.companion.dropMusic(files) : await window.companion.pickMusic()
      } else {
        tracks = (files || []).filter(file => /\.(mp3|wav|ogg|opus|flac|m4a|aac|webm)$/i.test(file.name))
          .map(file => ({ id: `browser:${file.name}:${file.size}:${file.lastModified}`,
            url: URL.createObjectURL(file), title: file.name.replace(/\.[^.]+$/, ''), source: 'offline' }))
      }
      if (!tracks.length) {
        if (files?.length) setStatus('No supported audio files were found in that drop.')
        return
      }
      saveLibrary(current => {
        const merged = new Map(current.map(item => [item.id, item]))
        for (const item of tracks) {
          if (merged.has(item.id) && item.url.startsWith('blob:')) URL.revokeObjectURL(item.url)
          else merged.set(item.id, item)
        }
        return [...merged.values()]
      })
      setStatus(`Added ${tracks.length} file${tracks.length === 1 ? '' : 's'} to the offline library.`)
    } catch {
      setStatus('Could not add those audio files.')
    }
  }

  function removeFile(item) {
    saveLibrary(current => current.filter(track => track.id !== item.id))
    if (!playlistId.current) playlist.current = playlist.current.filter(track => track.id !== item.id || track.id === active.current?.id)
    if (item.url.startsWith('blob:') && active.current?.id !== item.id) URL.revokeObjectURL(item.url)
  }

  async function toggle() {
    const player = audio.current
    if (!active.current) return 'No song is loaded.'
    if (active.current.source === 'youtube') {
      if (playing) { minimizeYouTube(); return 'YouTube paused.' }
      restoreYouTube()
      return 'Use Play on the YouTube player in Music.'
    }
    if (!player.paused) return pausePlayback()
    manuallyPaused.current = false
    try { await player.play(); return `Playing ${active.current.title}.` }
    catch { return 'Could not resume this song.' }
  }

  function skip(delta) {
    const list = playlist.current
    const index = list.findIndex(item => item.id === active.current?.id)
    const next = list[index + delta]
    return next ? play(next, list, ++request.current, playlistId.current) : Promise.resolve('There is no more music in this queue.')
  }

  function startPlaylist(list, item) {
    const order = playlistOrder(list.tracks, item, shuffle)
    const first = item || order[0]
    if (first) return play(first, order, ++request.current, list.id)
  }

  function toggleShuffle() {
    const next = !shuffle
    const saved = savedPlaylists.find(item => item.id === playlistId.current)
    if (saved && active.current) {
      const order = playlist.current
      const index = order.findIndex(item => item.id === active.current.id)
      const played = order.slice(0, index + 1)
      const seen = new Set(played.map(item => item.id))
      const remaining = saved.tracks.filter(item => !seen.has(item.id))
      playlist.current = [...played, ...(next ? shuffleTracks(remaining) : remaining)]
    }
    setShuffle(next)
  }

  function completeTrack() {
    setPlaying(false)
    if (manuallyPaused.current) return
    const index = playlist.current.findIndex(item => item.id === active.current?.id)
    if (autoplay && index >= 0 && index + 1 < playlist.current.length) void skip(1)
    else setStatus(autoplay && playlistId.current ? 'Playlist finished.' : 'Track finished.')
  }

  function minimizeYouTube() {
    if (active.current?.source !== 'youtube') return
    setPlaying(false)
    setEmbed(source => source?.provider === 'YouTube' && !source.minimized
      ? { ...source, minimized: true, start: Math.floor(youtubeTime.current) } : source)
  }

  function restoreYouTube() {
    setEmbed(source => source?.provider === 'YouTube' ? { ...source, minimized: false } : source)
  }

  function startAudioOnly(source) {
    pausePlayback()
    setEmbed(source)
    setStatus('Press Play in the Spotify audio player.')
  }

  function youtubeUpdate(source, info) {
    if (source.requestId !== embed?.requestId || embed.minimized) return
    if (Number.isFinite(info.time) && info.time >= 0) youtubeTime.current = info.time
    if (info.state === 1 || info.state === 2) setPlaying(info.state === 1)
    if (info.state === 0) completeTrack()
  }


  async function download() {
    if (downloading || active.current?.source !== 'online') return false
    setDownloading(true)
    try {
      const result = await window.companion.downloadMusic(active.current.audioId || active.current.id)
      if (result.error) { setStatus(result.error); return false }
      if (result.canceled) { setStatus('Download canceled.'); return false }
      if (result.files?.length) {
        saveLibrary(previous => [...new Map([...previous, ...result.files].map(item => [item.id, item])).values()])
        setStatus('Downloaded and added to your offline library.')
        return true
      }
      setStatus('The file was saved, but its format could not be added to the library.')
      return false
    } catch {
      setStatus('The download could not be completed.')
      return false
    } finally { setDownloading(false) }
  }

  return {
    track, playing, time, duration, volume, status, library, onlineResults, external, searching, embed,
    shuffle, autoplay, toggleShuffle, toggleAutoplay: () => setAutoplay(current => !current), startPlaylist,
    downloading, download, completeTrack,
    play, playByName, addFiles, removeFile, toggle, skip,
    openEmbed: () => { pausePlayback(); setEmbed(external) },
    minimizeYouTube, restoreYouTube, youtubeUpdate, startAudioOnly,
    openProviderWindow: () => { if (external?.provider === 'Audiomack') void openAudioRelease(external) },
    closeEmbed: () => { if (embed?.provider === 'YouTube') pausePlayback(); else setEmbed(null) },
    openExternal: async () => {
      if (!external) return
      try { await window.companion.openMusicLink(external.url) }
      catch { setStatus('Could not open that music link.') }
    },
    pause: pausePlayback,
    resume: () => audio.current.paused ? toggle() : `Playing ${active.current?.title}.`,
    seek: seconds => { if (Number.isFinite(audio.current.duration)) audio.current.currentTime = seconds },
    setVolume: next => { audio.current.volume = next; setVolume(next) },
    audioProps: {
      ref: node => { if (node && audio.current !== node) node.volume = volume; audio.current = node },
      onPlaying: () => setPlaying(true),
      onPause: () => setPlaying(false),
      onTimeUpdate: event => setTime(event.currentTarget.currentTime),
      onDurationChange: event => setDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0),
      onEnded: completeTrack,
      onError: () => setPlaying(false)
    }
  }
}
