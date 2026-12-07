import React, { useRef, useState } from 'react'
import { canEmbed } from './MusicProviderPlayer.jsx'
import { ArrowLeft, ArrowUpRight, ChevronDown, ChevronRight, ChevronUp, Disc3, Ellipsis, FolderOpen, HardDriveDownload, House, ListMusic, ListPlus, Music2, Pause, Play, Plus, Search, Shuffle, SkipBack, SkipForward, Trash2, Volume2 } from 'lucide-react'
import PlaylistActions from './PlaylistActions.jsx'
import MusicPlaylists from './MusicPlaylists.jsx'
import PlaylistSidebar from './PlaylistSidebar.jsx'
import './music.css'

function timestamp(seconds) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
}

function TrackArtwork({ src }) {
  const [failed, setFailed] = useState(false)
  return <span className="music-cover">
    {src && !failed ? <img src={src} alt="Track cover art" draggable="false" referrerPolicy="no-referrer" onError={() => setFailed(true)}/>
      : <Disc3 size={38} aria-hidden="true"/>}
  </span>
}

function playlistTrack(track) {
  const { artwork, audioId, ...saved } = track
  if (audioId) saved.id = audioId
  return artwork?.startsWith('https:') ? { ...saved, artwork } : saved
}

export default function MusicPanel({ music, library, playlists, savePlaylists, layout }) {
  const [section, setMode] = useState('home')
  const compact = layout === 'compact'
  const mode = !compact && section === 'home' ? 'online' : section
  const [query, setQuery] = useState('')
  const [dragging, setDragging] = useState(false)
  const [selectedId, setSelectedId] = useState('')
  const [notice, setNotice] = useState('')
  const [pendingTrack, setPendingTrack] = useState(null)
  const [trackToAdd, setTrackToAdd] = useState(null)
  const [targetId, setTargetId] = useState('')
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [libraryQuery, setLibraryQuery] = useState('')
  const [librarySearchOpen, setLibrarySearchOpen] = useState(false)
  const [playerExpanded, setPlayerExpanded] = useState(false)
  const [sidebarExpanded, setSidebarExpanded] = useState(true)
  const [options, setOptions] = useState(null)
  const picker = useRef(null)
  const current = music.track
  const selected = playlists.find(list => list.id === selectedId) || (!compact ? playlists[0] : undefined)
  const optionsList = playlists.find(list => list.id === options?.id)
  const metadata = current && [current.album, current.year, current.genre].filter(Boolean).join(' · ')
  const duration = music.duration || current?.duration || 0
  const artworkTracks = Array.from(new Map([...library, ...playlists.flatMap(list => list.tracks)].map(track => [track.id, track])).values()).slice(0, 10)

  function selectPlaylist(id) {
    setSelectedId(id)
    setMode('playlists')
    setNotice('')
  }

  function openOptions(event, list, track) {
    event.preventDefault()
    const bounds = event.currentTarget.getBoundingClientRect()
    setOptions({ id: list.id, track, x: event.clientX || bounds.left, y: event.clientY || bounds.bottom,
      anchor: event.target.closest('button') })
  }

  function closeOptions() {
    setOptions(null)
    const anchor = options?.anchor
    requestAnimationFrame(() => { if (anchor?.isConnected) anchor.focus() })
  }

  function changeMode(next) {
    if (next === 'playlists' && compact) setSelectedId('')
    setMode(next)
    setNotice('')
    setPlayerExpanded(false)
  }

  function add(track, list) {
    const savedTrack = playlistTrack(track)
    if (list.tracks.some(item => item.id === savedTrack.id)) {
      setNotice(`“${track.title}” is already in “${list.name}”.`)
      return
    }
    try {
      savePlaylists(existing => existing.map(item => item.id === list.id ? { ...item, tracks: [...item.tracks, savedTrack] } : item))
      setNotice(`Added “${track.title}” to “${list.name}”.`)
    } catch { setNotice('Could not save the track to this playlist.') }
  }

  function requestAdd(track) {
    setPlayerExpanded(false)
    if (!playlists.length) {
      setSidebarExpanded(true)
      setPendingTrack(track)
      setMode('playlists')
      setCreating(true)
      setNotice(`Name a playlist for “${track.title}”.`)
      return
    }
    setTargetId('')
    setTrackToAdd(track)
    setNotice('')
  }

  function playPlaylist(list, track) {
    if (!compact) setMode('online')
    void music.startPlaylist(list, track)
  }

  function deletePlaylist(list) {
    try {
      savePlaylists(existing => existing.filter(item => item.id !== list.id))
      if (compact) setSelectedId('')
      setNotice(`Deleted “${list.name}”.`)
    } catch { setNotice('Could not delete the playlist.') }
  }

  function renamePlaylist(list, name) {
    if (!name) return false
    if (playlists.some(item => item.id !== list.id && item.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      setNotice('A playlist with that name already exists.')
      return false
    }
    try {
      savePlaylists(existing => existing.map(item => item.id === list.id ? { ...item, name } : item))
      setNotice(`Renamed playlist to “${name}”.`)
      return true
    } catch {
      setNotice('Could not rename the playlist.')
      return false
    }
  }

  function mergePlaylist(source, target) {
    try {
      savePlaylists(existing => existing.map(list => {
        if (list.id !== target.id) return list
        const tracks = new Map(list.tracks.map(track => [track.id, track]))
        for (const track of source.tracks) if (!tracks.has(track.id)) tracks.set(track.id, track)
        return { ...list, tracks: [...tracks.values()] }
      }))
      setSelectedId(target.id)
      setNotice(`Merged “${source.name}” into “${target.name}”.`)
    } catch { setNotice('Could not merge the playlists.') }
  }

  function remove(track, list) {
    try {
      savePlaylists(existing => existing.map(item => item.id === list.id
        ? { ...item, tracks: item.tracks.filter(entry => entry.id !== track.id) } : item))
      setNotice(`Removed “${track.title}” from “${list.name}”.`)
    } catch { setNotice('Could not update the playlist.') }
  }

  function createPlaylist(name) {
    if (!name) return false
    if (playlists.some(item => item.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      setNotice('A playlist with that name already exists.')
      return false
    }
    const list = { id: crypto.randomUUID(), name, tracks: pendingTrack ? [playlistTrack(pendingTrack)] : [] }
    try {
      savePlaylists(existing => [...existing, list])
      setSelectedId(list.id)
      setMode('playlists')
      setCreating(false)
      setPendingTrack(null)
      setNotice(`Created “${name}”.`)
      return true
    } catch {
      setNotice('Could not save the playlist.')
      return false
    }
  }
  const drop = event => {
    event.preventDefault()
    setDragging(false)
    changeMode('offline')
    void music.addFiles(Array.from(event.dataTransfer.files))
  }

  return <section className="panel music-panel" aria-label="Music" data-player-expanded={playerExpanded}
    onDragOver={event => {
      if (!Array.from(event.dataTransfer.types).includes('Files')) return
      event.preventDefault()
      event.dataTransfer.dropEffect = 'copy'
      setDragging(true)
    }}
    onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false) }}
    onDrop={drop}>
    <div className="music-workspace" data-sidebar-expanded={sidebarExpanded}>
      {!compact && <PlaylistSidebar mode={mode} onMode={changeMode} playlists={playlists}
        expanded={sidebarExpanded || layout === 'compact'} onToggle={() => setSidebarExpanded(value => !value)}
        selected={selected} onSelect={selectPlaylist} onOptions={openOptions}
        creating={creating} onCreating={value => { setCreating(value); if (!value) setPendingTrack(null) }}
        onCreate={createPlaylist}/>}
      <div className="music-main">
    <div className="music-heading">
      {compact && mode === 'playlists' && selected ?
        <button type="button" aria-label="Back to library" onClick={() => changeMode('playlists')}><ArrowLeft size={20}/></button> :
        <><Music2 size={22}/><h2>{mode === 'offline' ? 'Downloads' : mode === 'playlists' ? 'Your library' : mode === 'home' ? 'Music home' : compact ? 'Search' : 'Music'}</h2></>}
      {compact && mode === 'playlists' && !selected && <div className="music-heading-actions">
        <button type="button" aria-label="Search library" aria-expanded={librarySearchOpen} onClick={() => {
          setLibrarySearchOpen(value => !value)
          setLibraryQuery('')
        }}><Search size={20}/></button>
        <button type="button" aria-label="New playlist" aria-expanded={creating} onClick={() => setCreating(value => !value)}><Plus size={20}/></button>
      </div>}
    </div>
    {trackToAdd && <form className="music-playlist-choice" onSubmit={event => {
      event.preventDefault()
      const destination = playlists.find(list => list.id === targetId)
      if (!destination) return
      add(trackToAdd, destination)
      setTrackToAdd(null)
    }}>
      <strong>Add “{trackToAdd.title}” to a playlist</strong>
      <select aria-label="Choose playlist" value={targetId} autoFocus onChange={event => setTargetId(event.target.value)}>
        <option value="">Choose a playlist…</option>
        {playlists.map(list => <option key={list.id} value={list.id}>{list.name}</option>)}
      </select>
      <div>
        <button type="submit" className="primary" disabled={!targetId}>Add song</button>
        <button type="button" onClick={() => setTrackToAdd(null)}>Cancel</button>
      </div>
    </form>}
    {compact && mode === 'playlists' && creating && <form className="music-playlist-choice" onSubmit={event => {
      event.preventDefault()
      if (createPlaylist(newName.trim())) setNewName('')
    }}>
      {pendingTrack && <strong>Add “{pendingTrack.title}” to a new playlist</strong>}
      <input value={newName} aria-label="Playlist name" placeholder="Playlist name" maxLength={60} autoFocus required
        onChange={event => setNewName(event.target.value)}/>
      <div><button className="primary" disabled={!newName.trim()}>Create</button>
        <button type="button" onClick={() => { setCreating(false); setPendingTrack(null) }}>Cancel</button></div>
    </form>}
    {mode === 'online' || mode === 'home' ? <>{mode === 'online' && <form className="music-search" onSubmit={event => {
      event.preventDefault()
      void music.playByName(query, true)
    }}>
      <label htmlFor="music-query">Song, artist, or music link</label>
      <div>
        <input id="music-query" value={query} placeholder="Enter a title or paste a link…" onChange={event => setQuery(event.target.value)} required/>
        <button className="primary" disabled={!query.trim() || music.searching}><Search size={16}/> Search</button>
      </div>
    </form>}
      {(mode === 'home' || (!compact && !music.onlineResults.length && !music.searching)) && <>
        {playlists.length > 0 && <section className="music-shelf" aria-label="Your playlists">
          <h3>Your playlists</h3>
          <div className="music-playlist-cards">
            {playlists.slice(0, 6).map(list => <button type="button" key={list.id} onClick={() => selectPlaylist(list.id)}
              onContextMenu={event => openOptions(event, list)}>
              <TrackArtwork src={list.tracks.find(track => track.artwork)?.artwork}/>
              <span><strong>{list.name}</strong><small>{list.tracks.length} {list.tracks.length === 1 ? 'song' : 'songs'}</small></span>
            </button>)}
          </div>
        </section>}
        {artworkTracks.length > 0 && <section className="music-shelf" aria-label="Your tracks">
          <h3>Your tracks</h3>
          <div className="music-track-cards">
            {artworkTracks.map(track => <button type="button" key={track.id}
              onClick={() => void music.play(track, artworkTracks)}>
              <TrackArtwork src={track.artwork}/><strong>{track.title}</strong>
              <small>{track.artist || ({ offline: 'Offline file', online: 'Audius', youtube: 'YouTube' })[track.source]}</small>
            </button>)}
          </div>
        </section>}
        {!playlists.length && !artworkTracks.length && <div className="music-home-empty">
          <strong>Build your music library</strong>
          <button type="button" onClick={() => changeMode('online')}><Search size={17}/> Find a song</button>
          <button type="button" onClick={() => changeMode('offline')}><HardDriveDownload size={17}/> Import audio</button>
        </div>}
      </>}
      {mode === 'online' && music.onlineResults.length > 0 && <div className="music-online-results">
        <ul className="music-library" aria-label="Audius search results">
          {music.onlineResults.map(item => <li key={item.id}>
              <button type="button" className="music-track" onClick={() => void music.play(item, [item])}>
                <TrackArtwork src={item.artwork}/><span className="music-row-text"><strong>{item.title}</strong><small>{item.artist}</small></span>
              </button>
              <button type="button" aria-label={`Add ${item.title} to playlist`} onClick={() => requestAdd(item)}>
                <Plus size={16}/><span>Add</span>
              </button>
            </li>)}
        </ul>
      </div>}
      {mode === 'online' && music.external && <div className="music-source-actions">
        {music.external.provider === 'Audiomack' && music.external.embedPath && <button type="button" onClick={music.openProviderWindow}>
          <Play size={15}/> Audiomack player</button>}
        {canEmbed(music.external) && !music.embed && <button type="button" onClick={music.openEmbed}><Play size={15}/> Open {music.external.provider} player</button>}
        <button type="button" className="music-external" onClick={() => void music.openExternal()}>
          Open {music.external.provider}{music.external.url.includes('/results?') ? ' search' : ''} <ArrowUpRight size={15}/>
        </button>
      </div>}
    </> : mode === 'playlists' ? compact && !selected ? <>
      {librarySearchOpen && <input aria-label="Find a playlist" placeholder="Find a playlist…" value={libraryQuery}
        onChange={event => setLibraryQuery(event.target.value)} autoFocus/>}
      <div className="music-library-filters"><span>Playlists</span>
        <button type="button" onClick={() => changeMode('offline')}>Downloads</button></div>
      <ul className="music-library-browse" aria-label="Saved playlists">
        {playlists.filter(list => list.name.toLowerCase().includes(libraryQuery.trim().toLowerCase())).map(list => <li key={list.id}
          onContextMenu={event => openOptions(event, list)}>
          <button type="button" onClick={() => selectPlaylist(list.id)}>
            <TrackArtwork src={list.tracks.find(track => track.artwork)?.artwork}/>
            <span className="music-row-text"><strong>{list.name}</strong><small>{list.tracks.length} {list.tracks.length === 1 ? 'song' : 'songs'}</small></span>
            <ChevronRight size={17}/>
          </button>
          <button type="button" className="playlist-options" aria-label={`Options for ${list.name}`}
            onClick={event => openOptions(event, list)}><Ellipsis size={19}/></button>
        </li>)}
      </ul>
      {!playlists.length && !creating && <p className="empty">Use the plus button to create a playlist.</p>}
    </> :
      <MusicPlaylists key={selected?.id} selected={selected} library={library} current={current} music={music}
        artwork={TrackArtwork} compact={compact}
        add={requestAdd} pendingTrack={pendingTrack} onSearch={() => setMode('online')}
        onPlay={playPlaylist} onOptions={openOptions}/>
    : <>
      <div className={`music-drop${dragging ? ' dragging' : ''}`}>
        <HardDriveDownload size={25}/>
        <strong>Drop downloaded audio here</strong>
        <span>MP3, WAV, FLAC, M4A, OGG, Opus, AAC, WebM</span>
        <button type="button" onClick={() => window.companion ? void music.addFiles() : picker.current?.click()}>
          <FolderOpen size={16}/> Add files
        </button>
        {!window.companion && <input ref={picker} type="file" accept="audio/*,.flac,.opus,.m4a,.webm" multiple hidden
          onChange={event => { void music.addFiles(Array.from(event.target.files)); event.target.value = '' }}/>}
      </div>
      {library.length > 0 && <ul className="music-library music-offline-list" aria-label="Offline tracks">
        {library.map(item => <li key={item.id}>
          <button type="button" className="music-track" onClick={() => { if (!compact) setMode('online'); void music.play(item, library) }}
            aria-current={item.id === current?.id ? 'true' : undefined}><Play size={15}/><span>{item.title}</span></button>
          <button type="button" aria-label={`Add ${item.title} to playlist`} onClick={() => requestAdd(item)}>
            <Plus size={15}/> Add
          </button>
          <button type="button" className="delete" aria-label={`Remove ${item.title} from library`} onClick={() => music.removeFile(item)}><Trash2 size={15}/></button>
        </li>)}
      </ul>}
    </>}
      {notice && <p className="status" role="status">{notice}</p>}
      {music.status && !(current && music.status.startsWith('Playing ')) && <p className="status" role="status">{music.status}</p>}
      </div>
    </div>

    {(mode === 'online' || current) && !music.embed &&
      <section className="music-playing" data-expanded={playerExpanded} aria-label="Playback">
      <div className="music-track-header">
        <TrackArtwork key={current?.artwork || current?.id || 'empty'} src={current?.artwork}/>
        <div className="music-track-details">
          <span className="music-now-label">Now playing</span>
          <strong title={current?.title}>{current?.title || 'Nothing playing'}</strong>
          {current?.artist && <span>{current.artist}</span>}
          {metadata && <small>{metadata}</small>}
          {current && <small>{({ offline: 'Offline file', online: 'Audius', youtube: 'YouTube', direct: 'Direct audio' })[current.source]}{duration ? ` · ${timestamp(duration)}` : ''}</small>}
          {current && <button type="button" className="music-save-song" onClick={() => requestAdd(current)}>
            <ListPlus size={15}/> Add to playlist</button>}
          {current?.source === 'online' && <button type="button" className="music-save-song"
            disabled={!current.downloadable || music.downloading} onClick={async () => {
              if (await music.download()) changeMode('offline')
            }}><HardDriveDownload size={15}/> {music.downloading ? 'Downloading…' : current.downloadable ? 'Download' : 'Download unavailable'}</button>}
        </div>
      </div>
      <div className="music-seek">
        <span>{timestamp(music.time)}</span>
        <input aria-label="Seek" type="range" min="0" max={music.duration || 1} step=".1" value={Math.min(music.time, music.duration)}
          disabled={!music.duration} onChange={event => music.seek(Number(event.target.value))}/>
        <span>{timestamp(duration)}</span>
      </div>
      <div className="music-controls">
        <button type="button" aria-pressed={music.shuffle} onClick={music.toggleShuffle}><Shuffle size={15}/> Shuffle</button>
        <button type="button" aria-label="Previous track" disabled={!current} onClick={() => void music.skip(-1)}><SkipBack size={17}/></button>
        <button type="button" className="music-play-button primary" aria-label={music.playing ? 'Pause music' : 'Resume music'}
          disabled={!current} onClick={() => void music.toggle()}>{music.playing ? <Pause size={20}/> : <Play size={20}/>}</button>
        <button type="button" aria-label="Next track" disabled={!current} onClick={() => void music.skip(1)}><SkipForward size={17}/></button>
        <button type="button" aria-pressed={music.autoplay} onClick={music.toggleAutoplay}>Autoplay</button>
        <label className="music-volume"><Volume2 size={16}/><input type="range" aria-label="Volume" min="0" max="1" step=".01"
          value={music.volume} onChange={event => music.setVolume(Number(event.target.value))}/></label>
      </div>
      <button type="button" className="music-expand-player" aria-expanded={playerExpanded}
        aria-label={playerExpanded ? 'Collapse playback controls' : 'Expand playback controls'}
        onClick={() => setPlayerExpanded(value => !value)}>{playerExpanded ? <ChevronDown size={18}/> : <ChevronUp size={18}/>}</button>
      {current && !playerExpanded && <progress className="music-mini-progress" aria-label="Playback progress"
        max={duration || 1} value={Math.min(music.time, duration)}/>}
    </section>}
    <nav className="music-phone-nav" aria-label="Music sections">
      {[['home', House, 'Home'], ['online', Search, 'Search'], ['playlists', ListMusic, 'Library'], ['offline', HardDriveDownload, 'Downloads']].map(([value, Icon, label]) =>
        <button key={value} type="button" aria-current={mode === value ? 'page' : undefined}
          onClick={() => changeMode(value)}><Icon size={19}/>{label}</button>)}
    </nav>
    {optionsList && <PlaylistActions request={options} list={optionsList} playlists={playlists}
      onClose={closeOptions} onRename={renamePlaylist} onDelete={deletePlaylist} onMerge={mergePlaylist} onRemove={remove}/>}
  </section>
}
