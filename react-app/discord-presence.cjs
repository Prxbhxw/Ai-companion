const { randomUUID } = require('node:crypto')
const { createConnection } = require('node:net')

function packet(op, body) {
  const data = Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body))
  const header = Buffer.alloc(8)
  header.writeUInt32LE(op, 0)
  header.writeUInt32LE(data.length, 4)
  return Buffer.concat([header, data])
}

function coverAsset(artwork) {
  if (typeof artwork !== 'string' || artwork.length > 2048) return null
  try {
    const url = new URL(artwork)
    if (url.protocol !== 'https:' || !url.hostname.includes('.') || url.username || url.password) return null
    return url.href
  } catch { return null }
}

function createDiscordPresence(pipe = index => `\\\\?\\pipe\\discord-ipc-${index}`) {
  let id = ''
  let socket
  let ready = false
  let activity = null
  let sent
  let pending
  let retry
  let status = 'idle'

  function activityPacket(value, nonce = randomUUID()) {
    return packet(1, { cmd: 'SET_ACTIVITY', args: { pid: process.pid, activity: value }, nonce })
  }
  function close() {
    clearTimeout(retry)
    retry = undefined
    const previous = socket
    const clear = ready && sent && previous?.writable
    socket = undefined
    ready = false
    sent = undefined
    pending = undefined
    if (clear) {
      previous.end(activityPacket(null))
      const timeout = setTimeout(() => previous.destroy(), 1000)
      timeout.unref()
      previous.once('close', () => clearTimeout(timeout))
    } else previous?.destroy()
  }
  function publish() {
    const key = JSON.stringify(activity)
    if (!ready || key === sent || (!activity && sent === undefined)) return
    sent = key
    pending = randomUUID()
    socket.write(activityPacket(activity, pending))
    status = activity ? 'waiting' : 'idle'
  }
  function connect(index = 0) {
    if (!id || !activity || socket) return
    status = 'waiting'
    const target = createConnection(pipe(index))
    socket = target
    let input = Buffer.alloc(0)
    let connected = false
    const handshake = setTimeout(() => target.destroy(), 2200)
    handshake.unref()
    target.once('connect', () => {
      connected = true
      target.write(packet(0, { v: 1, client_id: id }))
    })
    target.on('data', chunk => {
      if (target !== socket) return
      input = Buffer.concat([input, chunk])
      while (input.length >= 8) {
        const op = input.readUInt32LE(0)
        const bytes = input.readUInt32LE(4)
        if (bytes > 65536) { target.destroy(); return }
        if (input.length < bytes + 8) return
        const data = input.subarray(8, bytes + 8)
        input = input.subarray(bytes + 8)
        if (op === 3) target.write(packet(4, data))
        if (op === 2) { target.destroy(); return }
        if (op !== 1) continue
        let event
        try { event = JSON.parse(data.toString('utf8')) } catch { target.destroy(); return }
        if (event?.evt === 'READY') {
          clearTimeout(handshake)
          ready = true
          status = 'idle'
          publish()
        } else if (event?.nonce && event.nonce === pending) {
          pending = undefined
          status = event.evt === 'ERROR' ? 'error' : activity ? 'sharing' : 'idle'
        }
      }
    })
    target.on('error', () => {})
    target.once('close', () => {
      clearTimeout(handshake)
      if (target !== socket) return
      socket = undefined
      ready = false
      sent = undefined
      pending = undefined
      if (!activity || !id) return
      if (!connected && index < 9) connect(index + 1)
      else {
        status = connected ? 'error' : 'waiting'
        retry = setTimeout(() => { retry = undefined; connect() }, 12000)
        retry.unref()
      }
    })
  }

  function update(clientId, track) {
    const next = typeof clientId === 'string' && /^\d{17,22}$/.test(clientId) ? clientId : ''
    if (next !== id) {
      close()
      id = next
    }
    const label = value => typeof value === 'string' ? Array.from(value.trim()).slice(0, 96).join('') : ''
    const title = label(track?.title)
    const artist = label(track?.artist)
    const cover = coverAsset(track?.artwork)
    activity = id && title ? {
      type: 2, details: title, ...(artist && { state: artist }),
      ...(cover && { assets: { large_image: cover, large_text: title } }), instance: false
    } : null
    if (!activity) {
      clearTimeout(retry)
      retry = undefined
      status = 'idle'
    }
    if (ready) publish()
    else if (activity && !retry) connect()
    return status
  }
  return { update, status: () => status, close }
}
module.exports = { createDiscordPresence }
