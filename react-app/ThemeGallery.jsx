import React from 'react'
import { Check, LockKeyhole } from 'lucide-react'
import reference from './assets/kitten-turnaround.png'
import { characterCursor, themes } from './companion-themes.js'
import ThemeVoicePicker from './ThemeVoicePicker.jsx'

const fonts = [['system', 'Segoe UI'], ['arial', 'Arial'], ['serif', 'Georgia'], ['mono', 'Consolas']]
const backgrounds = [['glass', 'Pastel glass'], ['dark', 'Dark']]
const available = themes.filter(theme => !theme.locked)
const locked = themes.filter(theme => theme.locked)

function CharacterPreview({ theme, selected, onSelect }) {
  const portrait = <span className="character-thumb">
    {theme.image ? <img src={theme.image} alt="" draggable="false"/> : theme.kind
      ? <span className="theme-original-thumb" style={{ backgroundImage: `url("${reference}")` }}/>
      : <span className="character-symbol" aria-hidden="true">{theme.icon}</span>}
    {theme.locked && <span className="character-lock"><LockKeyhole size={14} aria-label="Locked"/></span>}
    {selected && <span className="character-lock active"><Check size={15} aria-label="Selected"/></span>}
  </span>
  const content = <>{portrait}<strong>{theme.name}</strong><small>{theme.description}</small></>

  return theme.locked
    ? <div className="character-card locked-card" data-character={theme.id}>{content}</div>
    : <button type="button" className="character-card" data-character={theme.id}
      aria-pressed={selected} onClick={() => onSelect(theme)}>{content}</button>
}

export default function ThemeGallery({ selected, onSelect, appearance, onAppearance, onPreview, status,
  cursorMode, onCursorMode, cursorStatus, switchingCursor }) {
  return <section className="panel theme-panel" aria-label="Themes">
    <h2>Themes</h2>
    <section className="theme-module" aria-labelledby="theme-characters-title">
      <div className="theme-module-heading">
        <h3 id="theme-characters-title">Characters</h3>
        <select aria-label="Choose character" value={selected.id}
          onChange={event => onSelect(available.find(theme => theme.id === event.target.value))}>
          {available.map(theme => <option key={theme.id} value={theme.id}>{theme.name}</option>)}
        </select>
      </div>
      <div className="theme-grid">
        {available.map(theme => <CharacterPreview key={theme.id} theme={theme} selected={selected.id === theme.id} onSelect={onSelect}/>)}
      </div>
      <details className="theme-unlocks">
        <summary>Character unlocks</summary>
        <div className="theme-grid">
          {locked.map(theme => <CharacterPreview key={theme.id} theme={theme}/>)}
        </div>
      </details>
    </section>
    <div className="theme-settings">
      <section className="theme-module" aria-labelledby="theme-background-title">
        <h3 id="theme-background-title">Background</h3>
        <div className="theme-option-grid">
          {backgrounds.map(([key, label]) => <button type="button" key={key} className="visual-theme-option"
            aria-pressed={appearance.background === key} onClick={() => onAppearance('background', key)}>
            <span className="background-sample" data-preview-background={key} aria-hidden="true"><i/><i/></span>
            <strong>{label}</strong>
          </button>)}
        </div>
      </section>
      <section className="theme-module" aria-labelledby="theme-font-title">
        <h3 id="theme-font-title">Font</h3>
        <div className="theme-option-grid">
          {fonts.map(([key, label]) => <button type="button" key={key} className="visual-theme-option"
            aria-pressed={appearance.font === key} onClick={() => onAppearance('font', key)}>
            <span className="font-sample" data-font={key} aria-hidden="true">Aa 123</span>
            <strong>{label}</strong>
          </button>)}
        </div>
      </section>
      {window.companion && <ThemeVoicePicker value={appearance.voice} onChange={value => onAppearance('voice', value)}
        onPreview={onPreview} status={status}/>}
      {window.companion && <section className="theme-module" aria-labelledby="theme-cursor-title">
        <h3 id="theme-cursor-title">Cursor</h3>
        <div className="theme-voice-row">
          <label>Cursor mode
            <select value={cursorMode} onChange={event => onCursorMode(event.target.value)} disabled={switchingCursor}>
              <option value="off">Off · normal Windows cursor</option>
              <option value="companion">Character · companion only</option>
              <option value="windows">Character · over other apps</option>
            </select>
          </label>
          <img width="32" height="32" src={characterCursor(selected.id)} alt={`${selected.name} cursor preview`}/>
        </div>
        <p className="theme-module-hint">Over other apps replaces the Windows arrow while the companion is open.</p>
        {cursorStatus && <p className="status" role="status">{cursorStatus}</p>}
      </section>}
    </div>
  </section>
}
