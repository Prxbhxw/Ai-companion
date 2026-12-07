import React, { useEffect, useState } from 'react'

const messages = {
  idle: 'Ready when music plays.',
  waiting: 'Waiting for the Discord desktop app…',
  sharing: 'Sharing the current track with Discord.',
  error: 'Discord did not accept the activity. Check the Application ID and Discord settings.'
}

export function useDiscordMusic(enabled, id, playing, track) {
  const [status, setStatus] = useState('idle')
  useEffect(() => {
    if (!window.companion?.discordActivity) return
    const activity = playing && track ? {
      title: track.title, artist: track.artist,
      artwork: track.source === 'online' ? track.artwork : undefined
    } : null
    let current = true
    const apply = next => { if (current) setStatus(next) }
    void window.companion.discordActivity(enabled ? id : '', activity).then(apply).catch(() => apply('error'))
    const timer = enabled && activity && /^\d{17,22}$/.test(id)
      ? setInterval(() => window.companion.discordStatus().then(apply).catch(() => apply('error')), 2500) : null
    return () => { current = false; clearInterval(timer) }
  }, [enabled, id, playing, track?.title, track?.artist, track?.source, track?.artwork])
  return status
}

export default function DiscordMusic({ enabled, id, status, onChange }) {
  if (!window.companion?.discordActivity) return null
  const valid = /^\d{17,22}$/.test(id)
  return <section className="discord-settings" aria-label="Discord music activity">
    <h2>Discord music activity</h2>
    <label htmlFor="discord-app-id">Discord Application ID</label>
    <input id="discord-app-id" inputMode="numeric" maxLength={22} value={id} placeholder="Paste the Application ID"
      onChange={event => onChange('discordAppId', event.target.value.replace(/\s/g, ''))}/>
    <label className="check"><input type="checkbox" checked={enabled && valid} disabled={!valid}
      onChange={event => onChange('discordMusic', event.target.checked)}/> Share music activity while playing</label>
    {enabled && valid && <p className="status" role="status">{messages[status]}</p>}
    <details>
      <summary>Set up Discord activity</summary>
      <p>Create an application named Desktop Companion in the Discord Developer Portal and copy its Application ID from General Information. Keep the Discord desktop app open and enable activity sharing in Discord.</p>
      <p>Discord shows the song, artist, and cover art when the track has a public image.</p>
      <button type="button" onClick={() => void window.companion.discordSetup()}>Open Discord Developer Portal</button>
    </details>
  </section>
}
