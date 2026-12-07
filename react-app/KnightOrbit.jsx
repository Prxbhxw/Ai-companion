import React, { useRef } from 'react'
import reference from './assets/kitten-turnaround.png'
import masks from '../character-assets/turn-masks.json'
import { useKittenOrbit } from './useKittenOrbit.js'
import Reaction from './KittenReaction.jsx'

const frontMask = 'polygon(' + masks[0].map(([x, y]) => (x * 100) + '% ' + (y * 100) + '%').join(',') + ')'

export default function KnightOrbit({ move }) {
  const canvas = useRef(null)
  const portrait = useRef(null)
  const drag = useRef(null)
  const target = useRef(0)
  const wake = useKittenOrbit(canvas, portrait, target)

  function turn(degrees) {
    target.current += degrees
    wake.current?.()
  }

  return <div className="knight-view" tabIndex={0}
    aria-label="Kitten portrait. Drag sideways or use the arrow keys to turn."
    onKeyDown={event => {
      if (event.target !== event.currentTarget || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return
      event.preventDefault()
      turn(event.key === 'ArrowRight' ? 45 : -45)
    }}
    onPointerDown={event => {
      if (event.button !== 0 || event.target.closest('button')) return
      drag.current = event.clientX
      event.currentTarget.setPointerCapture(event.pointerId)
    }}
    onPointerMove={event => {
      if (drag.current === null) return
      turn((event.clientX - drag.current) * 1.15)
      drag.current = event.clientX
    }}
    onLostPointerCapture={() => { drag.current = null }}>
    <div className="knight-picture" ref={portrait} data-move={move.name.toLowerCase()} data-face="front" data-degrees="0">
      <canvas className="rotation-canvas" ref={canvas} 
        aria-label="Textured 3D knight kitten" role="img"/>
      <div className="rotation-fallback" style={{ clipPath: frontMask }}>
        <img src={reference} alt="" draggable="false"/>
      </div>
      <Reaction key={move.name} move={move.name}/>
    </div>
    <div className="kitten-angle" aria-label="Portrait angle">
      <button aria-label="Turn kitten left" onClick={() => turn(-45)}>‹</button>
      <button aria-label="Turn kitten right" onClick={() => turn(45)}>›</button>
    </div>
  </div>
}

