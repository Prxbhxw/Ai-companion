import React from 'react'

export default function Reaction({ move }) {
  switch (move) {
    case 'Sleep': return <div className="kitten-effect sleepy" aria-hidden="true"><i>z</i><i>Z</i><i>Z</i></div>
    case 'Talk': return <><span className="kitten-effect meow" aria-hidden="true">mew!</span>
      <i className="kitten-mouth" aria-hidden="true"/></>
    case 'Purr': return <><span className="kitten-effect purring" aria-hidden="true">prrr…</span>
      <div className="kitten-blush" aria-hidden="true"><i/><i/></div></>
    case 'Greet': return <span className="kitten-effect hello" aria-hidden="true">Hi! <b>♡</b></span>
    case 'Celebrate': return <div className="kitten-effect confetti" aria-hidden="true"><i>✦</i><i>✧</i><i>✦</i></div>
    default: return null
  }
}

