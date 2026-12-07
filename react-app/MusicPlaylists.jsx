import React, { useState } from 'react'
import { Ellipsis, Play, Shuffle } from 'lucide-react'

export default function MusicPlaylists({ selected, library, current, music, add, onSearch, pendingTrack, onPlay, onOptions, artwork: Artwork, compact }) {
  const [fileId, setFileId] = useState('')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('playlist')
  const file = library.find(track => track.id === fileId)
  const tracks = (selected?.tracks || []).filter(track => `${track.title} ${track.artist || ''}`.toLowerCase().includes(query.trim().toLowerCase()))
  if (sort === 'title') tracks.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }))
  if (sort === 'artist') tracks.sort((a, b) => (a.artist || '').localeCompare(b.artist || '', undefined, { sensitivity: 'base' }) || a.title.localeCompare(b.title))

  return <section className="music-playlists" aria-label="Playlists">
    {pendingTrack && <p className="status">Track to add: {pendingTrack.title}</p>}
    {selected && <>
      <div className="music-playlist-title" onContextMenu={event => onOptions(event, selected)}>
        {compact && <Artwork src={selected.tracks.find(track => track.artwork)?.artwork}/>}
        <h3>{selected.name}</h3><span>{selected.tracks.length} tracks</span>
        <button type="button" className="playlist-options" aria-label="Playlist options" onClick={event => onOptions(event, selected)}><Ellipsis size={19}/></button>
      </div>
      <div className="music-playlist-actions">
        <button className="primary" type="button" disabled={!selected.tracks.length} onClick={() => onPlay(selected)}>
          <Play size={15}/> {music.shuffle ? 'Shuffle playlist' : 'Play playlist'}
        </button>
        <button type="button" aria-pressed={music.shuffle} onClick={music.toggleShuffle}><Shuffle size={15}/> Shuffle</button>
        <button type="button" aria-pressed={music.autoplay} onClick={music.toggleAutoplay}>Autoplay</button>
        <button type="button" onClick={onSearch}>Find songs</button>
        <button type="button" disabled={!current} onClick={() => add(current)}>Add current song</button>
      </div>
      {library.length > 0 && <div className="music-add-track">
        <select aria-label="Offline track to add" value={fileId} onChange={event => setFileId(event.target.value)}>
          <option value="">Choose an offline track…</option>
          {library.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select>
        <button type="button" disabled={!file} onClick={() => { add(file); setFileId('') }}>Add</button>
      </div>}
      {selected.tracks.length > 0 && <div className="music-playlist-filter">
        <input type="search" aria-label="Find in playlist" placeholder="Find in playlist…" value={query} onChange={event => setQuery(event.target.value)}/>
        <select aria-label="Sort playlist" value={sort} onChange={event => setSort(event.target.value)}>
          <option value="playlist">Playlist order</option><option value="title">Title</option><option value="artist">Artist</option>
        </select>
      </div>}
      {tracks.length ? <ul className="music-library" aria-label="Playlist tracks">
        {tracks.map(track => <li key={track.id} onContextMenu={event => onOptions(event, selected, track)}>
          <button className="music-track" type="button" onClick={() => onPlay(selected, track)}>
            {compact ? <Artwork src={track.artwork}/> : <Play size={15}/>}
            <span className="music-row-text"><strong>{track.title}</strong>{track.artist && <small>{track.artist}</small>}</span>
          </button>
          <button type="button" aria-label={`Options for ${track.title}`} onClick={event => onOptions(event, selected, track)}><Ellipsis size={17}/></button>
        </li>)}
      </ul> : <p className="empty">{selected.tracks.length ? 'No songs match this search.' : 'Add the current song or choose one from your offline library.'}</p>}
    </>}
    {!selected && !pendingTrack && <p className="empty">Create a playlist using the plus button.</p>}
  </section>
}
