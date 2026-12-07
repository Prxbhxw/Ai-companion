export function shuffleTracks(tracks, random = Math.random) {
  const copy = [...tracks]
  for (let index = copy.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1))
    ;[copy[index], copy[swap]] = [copy[swap], copy[index]]
  }
  return copy
}

export function playlistOrder(tracks, selected, shuffle, random) {
  if (!shuffle) return [...tracks]
  return selected
    ? [selected, ...shuffleTracks(tracks.filter(item => item.id !== selected.id), random)]
    : shuffleTracks(tracks, random)
}
