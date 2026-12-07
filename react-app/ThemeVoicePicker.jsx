import React, { useEffect, useState } from 'react'
import { Volume2 } from 'lucide-react'

export default function ThemeVoicePicker({ value, onChange, onPreview, status }) {
  const [voices, setVoices] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    window.companion.voices().then(result => {
      if (active) setVoices(result)
    }).catch(() => {
      if (active) setError('Could not load Windows voices.')
    })
    return () => { active = false }
  }, [])

  const current = voices?.find(voice => voice.name === value)
  return <section className="theme-module" aria-labelledby="theme-voice-title">
    <h3 id="theme-voice-title">Voice</h3>
    <p className="theme-module-hint">Hear the voice used for replies and reminders.</p>
    <div className="theme-voice-row">
      <label>Windows voice
        <select value={value} onChange={event => onChange(event.target.value)}>
          <option value="">Windows default</option>
          {value && !current && <option value={value} disabled>{value}</option>}
          {voices?.map(voice => <option key={voice.name} value={voice.name}>{voice.name}</option>)}
        </select>
      </label>
      <button className="theme-preview" type="button" onClick={onPreview}><Volume2 size={16}/> Play sample</button>
    </div>
    {current && <p className="theme-module-hint">{current.language}</p>}
    {(status || error || voices === null) &&
      <p className="status" role="status">{status || error || 'Loading Windows voices…'}</p>}
  </section>
}
