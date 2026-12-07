import React from 'react'
import { X } from 'lucide-react'

export function canEmbed(source) {
  return Boolean(source?.provider === 'Spotify' && source.trackId || source?.provider === 'SoundCloud' && source.isTrack)
}

export default function MusicProviderPlayer({ source, onClose }) {
  if (!canEmbed(source)) return null
  const url = source.provider === 'Spotify' ? `https://open.spotify.com/embed/track/${encodeURIComponent(source.trackId)}`
    : `https://w.soundcloud.com/player/?${new URLSearchParams({ url: source.url, visual: 'false', auto_play: 'false' })}`
  return <section className="music-provider" aria-label={`${source.provider} player`}>
    <div><strong>{source.provider} player</strong><button type="button" aria-label="Close provider player" onClick={onClose}><X size={16}/></button></div>
    <iframe src={url} title={`${source.provider} audio player`} width="100%" height={source.audioOnly ? 80 : source.provider === 'Spotify' ? 152 : 170}
      allow="autoplay; encrypted-media" sandbox="allow-scripts allow-same-origin"/>
  </section>
}
