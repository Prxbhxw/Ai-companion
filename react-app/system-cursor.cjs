const { spawn } = require('node:child_process')
const { createInterface } = require('node:readline')

function createSystemCursor(powershell, args) {
  let worker
  let queue = Promise.resolve()

  function start() {
    const child = spawn(powershell, args, { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] })
    const lines = createInterface({ input: child.stdout })
    const closed = new Promise(resolve => {
      child.on('error', () => {})
      child.stdin.on('error', () => {})
      child.once('close', code => {
        lines.close()
        if (worker?.child === child) worker = undefined
        resolve(code)
      })
    })
    worker = { child, lines, closed }
    return worker
  }

  async function stop() {
    if (!worker) return
    const current = worker
    current.child.stdin.end()
    if (await current.closed !== 0) throw Error('Windows could not restore the default cursor.')
  }

  async function set(character) {
    if (!character) return stop()
    if (!['kitten', 'rabbit', 'fox', 'dragon'].includes(character)) throw Error('Unknown character cursor.')
    const current = worker || start()
    const reply = await new Promise(resolve => {
      const timer = setTimeout(() => finish('ERROR'), 12000)
      function finish(value) {
        clearTimeout(timer)
        current.lines.off('line', finish)
        current.child.off('close', onClose)
        resolve(value)
      }
      const onClose = () => finish('ERROR')
      current.lines.once('line', finish)
      current.child.once('close', onClose)
      current.child.stdin.write(character + '\n')
    })
    if (reply !== 'OK') {
      await stop()
      throw Error('Windows could not enable the character cursor.')
    }
  }

  return {
    set(character) {
      const operation = queue.then(() => set(character))
      queue = operation.catch(() => {})
      return operation
    },
    end() { worker?.child.stdin.end() }
  }
}

module.exports = { createSystemCursor }
