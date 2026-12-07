import React from 'react'
import reference from './assets/kitten-turnaround.png'
import frontMatte from './assets/characters/kitten-front-mask.png'
import Reaction from './KittenReaction.jsx'
import { swordDown } from './companion-themes.js'
import './knight-turn.css'

export default function Knight({ move, theme }) {
  const knight = theme.kind === 'original'
  const lowered = knight && move.name === 'Sword down' && swordDown
  return <div className="knight-view portrait-view" aria-label={theme.name}>
    <div className="knight-picture theme-portrait" data-move={move.name.toLowerCase()} data-portrait={knight ? 'knight' : 'alternate'}
      data-face={knight && !lowered ? 'front' : undefined} data-lowered={Boolean(lowered)}>
      {knight && <div className="original-knight" aria-hidden={Boolean(lowered)}>
        <div className="rotation-fallback original-matte" style={{ maskImage: `url("${frontMatte}")` }}>
          <img src={reference} alt={lowered ? '' : 'Original ginger knight kitten artwork'} draggable="false"/>
          <img className="original-fur" src={reference} alt="" draggable="false"/>
        </div>
      </div>}
      {knight && swordDown && <img className="alternate-portrait sword-down-portrait" src={swordDown}
        alt={lowered ? 'Knight kitten with her sword resting on the ground' : ''} aria-hidden={!lowered} draggable="false"/>}
      {!knight && (theme.image
        ? <img className="alternate-portrait" src={theme.image} alt={theme.name} draggable="false"/>
        : <span className="pet-symbol" aria-hidden="true">{theme.icon}</span>)}
      <Reaction key={move.name} move={move.name}/>
    </div>
  </div>
}


