const artwork = import.meta.glob(['./assets/characters/*.png', '!./assets/characters/kitten-sword-up.png',
  '!./assets/characters/kitten-sword-down.png', '!./assets/characters/kitten-front-mask.png'],
  { eager: true, query: '?url', import: 'default' })
const asset = file => artwork[`./assets/characters/${file}.png`]

export const themes = [
  { id: 'kitten', name: 'Knight Kitten', kind: 'original', description: 'Default companion', icon: '♜' },
  { id: 'rabbit', name: 'Moon Rabbit', image: asset('moon-rabbit'), description: 'Lavender mage', icon: '☾' },
  { id: 'fox', name: 'Forest Fox', image: asset('forest-fox'), description: 'Woodland scout', icon: '❧' },
  { id: 'dragon', name: 'Star Dragon', image: asset('star-dragon'), description: 'Starlight familiar', icon: '✧' },
  { id: 'owl', name: 'Twilight Owl', description: 'Coming later', icon: '◉', locked: true },
  { id: 'spirit', name: 'Frost Spirit', description: 'Coming later', icon: '❄', locked: true },
  { id: 'griffin', name: 'Cloud Griffin', description: 'Coming later', icon: '✦', locked: true }
]

export const defaultTheme = themes[0]
export const swordDown = asset('kitten-sword-down-centered')
export const characterCursor = character => asset(`${character}-cursor`)
