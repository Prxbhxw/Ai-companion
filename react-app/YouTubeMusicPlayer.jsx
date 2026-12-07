import React, { useEffect, useRef, useState } from 'react'
import { ChevronDown, Play, SkipBack, SkipForward, X } from 'lucide-react'

const youtube = 'https://www.youtube.com'

export default function YouTubeMusicPlayer({ source, onUpdate, onMinimize, onRestore, onClose, onPrevious, onNext, onAudioOnly }) {
  const frame = useRef(null)
  const update = useRef(onUpdate)
  const [error, setError] = useState('')
  update.current = onUpdate

  function listen() {
    frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 'companion-youtube' }), youtube)
  }

  useEffect(() => {
    if (source.minimized) return
    let state = -1
    let hasPlayed = false
    function receive(event) {
      if (event.origin !== youtube || event.source !== frame.current?.contentWindow) return
      let data
      try { data = JSON.parse(event.data) } catch { return }
      const failure = data?.event === 'onError' ? data.info : data?.info?.errorCode
      if (failure) {
        setError([101, 150].includes(Number(failure)) ? 'The video owner disabled embedded playback.'
          : 'YouTube could not play this video inside the companion.')
        update.current(source, { state: 2 })
      }
      const next = data?.event === 'onStateChange' ? data.info : data?.info?.playerState
      const info = { time: data?.info?.currentTime }
      if (typeof next === 'number' && next !== state) {
        state = next
        if (next === 1) hasPlayed = true
        if (next !== 0 || hasPlayed) info.state = next
      }
      update.current(source, info)
    }
    window.addEventListener('message', receive)
    const retry = setInterval(listen, 1000)
    const stop = setTimeout(() => clearInterval(retry), 10000)
    return () => {
      window.removeEventListener('message', receive)
      clearInterval(retry)
      clearTimeout(stop)
    }
  }, [source])

  return <section className="music-provider music-youtube" aria-label="YouTube player">
    <div className="media-dock-heading">
      <strong>{source.title || 'YouTube player'}</strong>
      {source.minimized ? <button type="button" aria-label="Show YouTube player and resume" title="Show player and resume" onClick={() => {
        setError('')
        onRestore()
      }}><Play size={15}/></button> : <>
        <button type="button" aria-label="Previous track" onClick={onPrevious}><SkipBack size={15}/></button>
        <button type="button" aria-label="Next track" onClick={onNext}><SkipForward size={15}/></button>
        <button type="button" aria-label="Minimize YouTube player" title="Minimize and pause YouTube" onClick={onMinimize}><ChevronDown size={16}/></button>
      </>}
      <button type="button" aria-label="Close YouTube player" onClick={onClose}><X size={16}/></button>
    </div>
    {onAudioOnly && <button className="media-audio-only" type="button" onClick={onAudioOnly}>Audio only · Spotify</button>}
    {source.minimized ? <small>YouTube paused while the preview is hidden.</small> : <>
      <iframe ref={frame} title={source.title || 'YouTube video'} onLoad={listen}
        src={`${youtube}/embed/${encodeURIComponent(source.videoId)}?autoplay=1&enablejsapi=1&playsinline=1&start=${source.start}`}
        sandbox="allow-scripts allow-same-origin allow-presentation" allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
        allowFullScreen/>
      {error && <p className="status" role="status">{error}</p>}
    </>}
  </section>
}
