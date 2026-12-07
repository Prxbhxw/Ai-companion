let audio

export async function kittenSound(name) {
  if (!['Talk', 'Purr'].includes(name) || !window.AudioContext) return
  audio ??= new AudioContext()
  if (audio.state === 'suspended') await audio.resume()

  const start = audio.currentTime
  const isMeow = name === 'Talk'
  const duration = isMeow ? .54 : 1.9
  const oscillator = audio.createOscillator()
  const filter = audio.createBiquadFilter()
  const envelope = audio.createGain()
  oscillator.type = isMeow ? 'triangle' : 'sawtooth'
  oscillator.frequency.setValueAtTime(isMeow ? 465 : 46, start)
  if (isMeow) {
    oscillator.frequency.exponentialRampToValueAtTime(720, start + .13)
    oscillator.frequency.exponentialRampToValueAtTime(334, start + duration)
    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(850, start)
    filter.frequency.exponentialRampToValueAtTime(1230, start + .16)
    filter.frequency.exponentialRampToValueAtTime(480, start + duration)
  } else {
    filter.type = 'lowpass'
    filter.frequency.value = 135
    for (let i = 1; i < 45; i++) {
      const time = start + i * .04
      oscillator.frequency.linearRampToValueAtTime(46 + (i % 2) * 9, time)
    }
  }
  envelope.gain.setValueAtTime(0, start)
  envelope.gain.linearRampToValueAtTime(isMeow ? .09 : .045, start + .10)
  envelope.gain.linearRampToValueAtTime(isMeow ? .05 : .038, start + duration * .64)
  envelope.gain.linearRampToValueAtTime(0, start + duration)
  oscillator.connect(filter).connect(envelope).connect(audio.destination)
  oscillator.start(start)
  oscillator.stop(start + duration)
  oscillator.onended = () => {
    oscillator.disconnect()
    filter.disconnect()
    envelope.disconnect()
  }
}
