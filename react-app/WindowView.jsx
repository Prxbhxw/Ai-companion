import React, { useEffect, useRef, useState } from 'react'
import { ChevronDown, Maximize2, Minimize2, PanelTop, Pin } from 'lucide-react'

export default function WindowView({ compact, fullscreen, pinned, onToggleView, onFullscreen, onPin }) {
  const drag = useRef(null)
  const pending = useRef(0)
  const dragged = useRef(false)
  const [showPresets, setShowPresets] = useState(false)
  const root = useRef(null)
  const trigger = useRef(null)
  const presets = compact ? [['Small', 360, 350], ['Default', 426, 420], ['Large', 540, 510]]
    : [['Compact', 416, 610], ['Medium', 620, 670], ['Desktop', Math.max(920, Math.round(screen.availWidth * .65)), 710]]

  useEffect(() => () => cancelAnimationFrame(pending.current), [])
  useEffect(() => {
    if (!showPresets) return
    const closeOutside = event => {
      if (!root.current?.contains(event.target)) setShowPresets(false)
    }
    window.addEventListener('pointerdown', closeOutside)
    return () => window.removeEventListener('pointerdown', closeOutside)
  }, [showPresets])

  function choose(action) {
    setShowPresets(false)
    action()
    trigger.current?.focus({ preventScroll: true })
  }

  function position(event) {
    return { x: window.screenX + event.clientX, y: window.screenY + event.clientY }
  }

  function update(event) {
    const origin = drag.current
    if (!origin) return
    const point = position(event)
    origin.dx = origin.x - point.x
    origin.dy = origin.y - point.y
    if (Math.abs(origin.dx) + Math.abs(origin.dy) < 6 && !dragged.current) return
    if (!dragged.current) setShowPresets(false)
    dragged.current = true
    if (pending.current) return
    pending.current = requestAnimationFrame(() => {
      pending.current = 0
      window.companion.quickResize('move', origin.dx, origin.dy)
    })
  }

  function finish(event) {
    if (!drag.current) return
    cancelAnimationFrame(pending.current)
    pending.current = 0
    if (event.type === 'pointerup' && dragged.current) {
      const point = position(event)
      window.companion.quickResize('move', drag.current.x - point.x, drag.current.y - point.y)
    }
    drag.current = null
    window.companion.quickResize('end')
  }

  return <div className="window-view" ref={root} onKeyDown={event => {
    if (event.key !== 'Escape' || !showPresets) return
    event.preventDefault()
    event.stopPropagation()
    choose(() => {})
  }}>
    <button className="view-trigger" type="button" ref={trigger}
    aria-expanded={showPresets} aria-controls="window-view-options"
    title={fullscreen ? 'View options' : 'View options. Drag to resize.'}
    onPointerDown={event => {
      if (fullscreen || event.button !== 0) return
      dragged.current = false
      event.currentTarget.setPointerCapture(event.pointerId)
      drag.current = { ...position(event), dx: 0, dy: 0 }
      window.companion.quickResize('begin')
    }}
    onPointerMove={update}
    onPointerUp={finish}
    onLostPointerCapture={finish}
    onClick={event => {
      if (fullscreen || event.detail === 0 || !dragged.current) setShowPresets(current => !current)
    }}
    onKeyDown={event => {
      if (fullscreen || showPresets) return
      const steps = { ArrowLeft: [22, 0], ArrowRight: [-22, 0], ArrowUp: [0, 22], ArrowDown: [0, -22] }
      if (event.key === 'Home') window.companion.quickResize('reset')
      else if (Object.hasOwn(steps, event.key)) window.companion.quickResize('nudge', ...steps[event.key])
      else return
      event.preventDefault()
    }}>View <ChevronDown size={13}/></button>
    {showPresets && <div className="window-view-options" id="window-view-options" role="group" aria-label="View options">
      <button type="button" onClick={() => choose(onToggleView)}><PanelTop size={15}/>{compact ? 'Full panel' : 'Quick chat'}</button>
      <button type="button" onClick={() => choose(onFullscreen)}>
        {fullscreen ? <Minimize2 size={15}/> : <Maximize2 size={15}/>}
        {fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
      </button>
      {!fullscreen && <div className="view-size-options" role="group" aria-label={compact ? 'Quick Chat size' : 'Full panel size'}>
        {presets.map(([label, width, height]) => <button type="button" key={label}
          onClick={() => choose(() => window.companion.quickResize('preset', width, height))}>{label}</button>)}
      </div>}
      <button type="button" aria-pressed={pinned} onClick={() => choose(onPin)}><Pin size={15}/> Stay on top</button>
    </div>}
  </div>
}
