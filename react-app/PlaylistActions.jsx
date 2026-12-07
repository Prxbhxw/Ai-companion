import React, { useEffect, useRef, useState } from 'react'

export default function PlaylistActions({ request, list, playlists, onClose, onRename, onDelete, onMerge, onRemove }) {
  const [action, setAction] = useState('menu')
  const [name, setName] = useState(list.name)
  const [destinationId, setDestinationId] = useState('')
  const [error, setError] = useState('')
  const dialog = useRef(null)
  const initial = useRef(null)
  const destination = playlists.find(item => item.id === destinationId)

  useEffect(() => {
    if (action !== 'menu' && !dialog.current.open) dialog.current.showModal()
  }, [action])

  useEffect(() => {
    if (initial.current) initial.current.focus()
    const closeOnResize = () => onClose()
    window.addEventListener('resize', closeOnResize)
    return () => window.removeEventListener('resize', closeOnResize)
  }, [])

  if (action === 'menu') return <div className="playlist-menu-layer" onPointerDown={event => {
    if (event.target === event.currentTarget) onClose()
  }} onKeyDown={event => {
    if (event.key === 'Escape') { event.stopPropagation(); onClose() }
  }}>
    <div className="playlist-context" role="group" aria-label={request.track ? 'Track actions' : 'Playlist actions'}
      style={{ left: Math.max(8, Math.min(request.x, window.innerWidth - 212)),
        top: Math.max(8, Math.min(request.y, window.innerHeight - (request.track ? 53 : 133))) }}>
      {request.track ? <button ref={initial} type="button" onClick={() => { onRemove(request.track, list); onClose() }}>
        Remove from playlist
      </button> : <>
        <button ref={initial} type="button" onClick={() => setAction('rename')}>Rename playlist</button>
        <button type="button" disabled={!list.tracks.length || playlists.length < 2} onClick={() => setAction('merge')}>Merge into another playlist</button>
        <button type="button" className="delete" onClick={() => setAction('delete')}>Delete playlist</button>
      </>}
    </div>
  </div>

  return <dialog ref={dialog} className="playlist-dialog" aria-label={`${action} playlist`} onCancel={onClose}>
    <form className="music-playlist-choice" onSubmit={event => {
      event.preventDefault()
      if (action === 'rename' && !onRename(list, name.trim())) {
        setError('Enter a unique playlist name.')
        return
      }
      if (action === 'delete') onDelete(list)
      if (action === 'merge') {
        if (!destination || destination.id === list.id) return
        onMerge(list, destination)
      }
      onClose()
    }}>
      <strong>{action === 'rename' ? 'Rename playlist' : action === 'merge' ? `Merge “${list.name}” into` : `Delete “${list.name}”?`}</strong>
      {action === 'rename' && <input aria-label="New playlist name" value={name} maxLength={60} required
        onChange={event => setName(event.target.value)} autoFocus/>}
      {action === 'merge' && <select aria-label="Merge destination" value={destinationId} required
        onChange={event => setDestinationId(event.target.value)}>
        <option value="">Choose a playlist…</option>
        {playlists.filter(item => item.id !== list.id).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>}
      {error && <p role="alert">{error}</p>}
      <div><button type="button" onClick={onClose} autoFocus={action === 'delete'}>Cancel</button>
        <button type="submit" className="primary">{action === 'rename' ? 'Save name' : action === 'merge' ? 'Merge playlists' : 'Confirm delete'}</button></div>
    </form>
  </dialog>
}
