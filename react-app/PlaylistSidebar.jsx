import React, { useState } from 'react'
import { ChevronDown, ChevronRight, Ellipsis, HardDriveDownload, ListMusic, Music2, PanelLeftClose, PanelLeftOpen, Plus } from 'lucide-react'

export default function PlaylistSidebar({ mode, onMode, playlists, selected, onSelect, onOptions, creating, onCreating, onCreate, expanded, onToggle }) {
  const [name, setName] = useState('')
  const [showLists, setShowLists] = useState(true)
  return <aside className="music-sidebar" data-mode={mode} aria-label="Music library">
    <button type="button" className="music-sidebar-toggle" aria-expanded={expanded}
      aria-label={expanded ? 'Collapse library sidebar' : 'Expand library sidebar'} onClick={onToggle}>
      {expanded ? <PanelLeftClose size={17}/> : <PanelLeftOpen size={17}/>}<span>Library</span>
    </button>
    <nav className="music-sources" aria-label="Music sources">
      <button type="button" aria-label="Player" title="Player" aria-current={mode === 'online' ? 'page' : undefined} onClick={() => onMode('online')}><Music2 size={15}/><span>Player</span></button>
      <button type="button" aria-label="Downloads" title="Downloads" aria-current={mode === 'offline' ? 'page' : undefined} onClick={() => onMode('offline')}><HardDriveDownload size={15}/><span>Downloads</span></button>
    </nav>
    <div className="music-sidebar-heading">
      <h3><button type="button" aria-label="Playlists" title="Playlists" aria-expanded={showLists && expanded} aria-controls="music-playlist-list"
        onClick={() => {
          if (!expanded) onToggle()
          setShowLists(expanded ? !showLists : true)
          if (mode !== 'playlists') {
            setShowLists(true)
            onMode('playlists')
          }
        }}><ListMusic size={15}/><span>Playlists</span>
        {showLists ? <ChevronDown className="music-folder-chevron" size={15}/> : <ChevronRight className="music-folder-chevron" size={15}/>}</button></h3>
      <button className="music-new-playlist" type="button" aria-label="New playlist" aria-expanded={creating} onClick={() => {
        if (!creating) setShowLists(true)
        onCreating(!creating)
      }}><Plus size={17}/></button>
    </div>
    {creating && <form className="music-create-playlist" onSubmit={event => {
      event.preventDefault()
      if (onCreate(name.trim())) setName('')
    }}>
      <input aria-label="Playlist name" value={name} maxLength={60} placeholder="Playlist name" required autoFocus
        onChange={event => setName(event.target.value)}/>
      <button type="submit" disabled={!name.trim()}>Create</button>
    </form>}
    <ul id="music-playlist-list" className="music-saved-lists" hidden={!showLists && !creating}>
      {playlists.map(list => <li key={list.id} onContextMenu={event => onOptions(event, list)}>
        <button type="button" aria-current={mode === 'playlists' && selected?.id === list.id ? 'true' : undefined}
          onClick={() => onSelect(list.id)}><ListMusic size={16}/>
          <span><strong>{list.name}</strong><small>{list.tracks.length} {list.tracks.length === 1 ? 'song' : 'songs'}</small></span>
        </button>
        <button type="button" className="playlist-options" aria-label={`Options for ${list.name}`}
          onClick={event => onOptions(event, list)}><Ellipsis size={16}/></button>
      </li>)}
    </ul>
  </aside>
}
