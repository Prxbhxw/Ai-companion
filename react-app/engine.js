import { isReminderRequest } from './chat-reminders.js'

const intents = [
  ['musicPause', /^(?:pause|stop) (?:the )?(?:music|song|track)[.!]?$/i],
  ['musicResume', /^(?:resume|continue) (?:the )?(?:music|song|track)[.!]?$/i],
  ['musicSkip', /^(?:skip(?: this)? (?:song|track)|next (?:song|track))[.!]?$/i],
  ['musicPlay', /^(?:(?:can|could|would|will) you\s+)?(?:please\s+)?(?:play(?:\s+me)?|put on|start playing|i (?:want to|would like to) (?:hear|listen to))\s+(?:(?:the\s+)?(?:song|track)\s+(?:called\s+)?)?(.+?)(?:\s+please)?[?!]?$/i],
  ['briefing', /^(?:daily briefing|(?:show|give) me (?:my |the )?(?:daily )?briefing|(?:show me |what(?:'s| is) on )?my schedule(?: for)?(?: (today|tomorrow))?|plan my day(?: (today|tomorrow))?)[.?!]?$/i],
  ['searchNotes', /^(?:find|search|show)\s+(?:(?:my|the)\s+)?notes?\s+(?:about|containing|for|on|where i (?:discussed|mentioned))\s+(.+?)[.?!]?$/i],
  ['localDate', /^(?:(?:what(?:'s| is)|tell me)\s+)?(?:today(?:['’]s)?(?:\s+(?:date|day))?|(?:the\s+)?(?:date|day)\s+(?:is it\s+)?today|what day is it|what date is it)[.?!]?$/i],
  ['rescheduleLatest', /^(?:(?:can|could|would) you\s+)?(?:please\s+)?(?:change|update|edit|reschedule|move|set|make)\s+(?:(?:the|my)\s+)?(?:(?:above|last|latest|previous|that|this)\s+reminder|it)\b\s*(.*)$/i],
  ['reminders', /^(?:(?:list|show)(?: me)?(?: my)?(?: upcoming)? reminders|what reminders do i have)\??$/i],
  ['reschedule', /^(?:reschedule\s+(?:the\s+)?(?:reminder\s+)?|(?:move|change|update|edit)\s+(?:the\s+)?reminder\s+)(?:for\s+|named\s+|called\s+)?(.+?)\s+((?:to|until|for|in)\s+.+)$/i],
  ['cancelReminder', /^(?:cancel|delete|remove)\s+(?:the\s+)?reminder\s+(?:for\s+)?(.+)$/i],
  ['snoozeReminder', /^snooze\s+(?:the\s+)?reminder\s+(?:for\s+)?(.+)$/i],
  ['dismissReminder', /^dismiss\s+(?:the\s+)?reminder\s+(?:for\s+)?(.+)$/i],
  ['finishReminder', /^complete\s+(?:the\s+)?reminder\s+(?:for\s+)?(.+)$/i],
  ['finishTask', /^(?:complete|check off|mark)\s+(?:the\s+)?(?:task\s+)?(.+?)(?:\s+(?:as\s+)?done)?$/i],
  ['deleteTask', /^(?:delete|remove)\s+(?:the\s+)?task\s+(.+)$/i],
  ['notes', /^(?:list|show)(?: my)? notes\??$/i],
  ['deleteNote', /^(?:delete|remove)\s+(?:the\s+)?note\s+(.+)$/i],
  ['forget', /^forget\s+(?:the\s+)?(?:preference\s+)?(.+)$/i],
  ['theme', /^(?:switch to\s+(.+?)(?:\s+theme)?|(?:use|choose)\s+(.+?)\s+theme)$/i],
  ['task', /^(?:add|put)\s+(.+?)\s+(?:to|on)\s+(?:my\s+)?(?:to-?do|task) list$/i],
  ['task', /^add task\s+(.+)$/i],
  ['tasks', /^(?:(?:list|show)(?: me)?(?: my)? tasks|what(?:'s| is) on my to-?do list)\??$/i],
  ['reminder', /^remind me\s+(.+?)\s+at\s+(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?:\s+(daily|weekly))?$/i],
  ['note', /^(?:save|edit) note\s+([^:]+):\s*(\S.*)$/i],
  ['getNote', /^(?:read|show) note\s+(.+)$/i],
  ['memory', /^remember\s+([^:]+):\s*(\S.*)$/i],
  ['memories', /^(?:show memory|what do you remember)\??$/i],
  ['translate', /^translate to\s+([^:]+):\s*(\S.*)$/i],
  ['search', /^search(?: the web for)?\s+(.+)$/i],
  ['research', /^research\s+(.+)$/i],
  ['files', /^open (?:a )?file$/i],
  ['app', /^open (notepad|calculator|explorer)$/i],
]

export function plan(message) {
  const lines = message.split(/\r?\n/)
  if (lines.length > 1 && (/^\s*```/m.test(message) ||
      /^\s*import\s+[\w.]+[^\n]*\n[\s\S]*\b(?:class|interface)\s+\w+/m.test(message) ||
      /^\s*(?:public\s+)?(?:static\s+)?void\s+main\s*\(/m.test(message))) {
    return [{ tool: 'chat', args: [message.trim()] }]
  }
  const planned = []
  let prose = []
  function classify(line) {
    for (const [tool, pattern] of intents) {
      const match = pattern.exec(line)
      if (match) return { tool, args: match.slice(1).map(value => value?.trim()) }
    }
    if (isReminderRequest(line)) return { tool: 'naturalReminder', args: [line] }
    const reminderEdit = /\breminders?\b/i.test(line) && /\b(?:change|edit|update|reschedule|move|cancel|delete|remove|set|create|make)\b/i.test(line)
    return { tool: reminderEdit ? 'reminderHelp' : 'chat', args: [line] }
  }
  function flushProse() {
    const block = prose.join('\n').trim()
    if (block) planned.push({ tool: 'chat', args: [block] })
    prose = []
  }
  for (const line of lines) {
    const intent = classify(line.trim())
    if (intent.tool === 'chat') prose.push(line)
    else {
      flushProse()
      planned.push(intent)
    }
  }
  flushProse()
  return planned
}

export function reminderAfterAction(item, now, snooze = false) {
  if (snooze) return { snoozedUntil: new Date(now + 10 * 60000).toISOString() }
  if (!item.repeat) return { delivered: true, snoozedUntil: null }
  const next = new Date(item.due)
  while (next.getTime() <= now) next.setDate(next.getDate() + (item.repeat === 'weekly' ? 7 : 1))
  return { due: next.toISOString(), snoozedUntil: null, delivered: false }
}

export function localDate(value) {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return null
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
  return local === value ? date : null
}

export function sameName(a, b) {
  return a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase()
}

export async function research(query) {
  const params = new URLSearchParams({
    action: 'query', generator: 'search', gsrsearch: query, gsrlimit: '3',
    prop: 'extracts|info', exintro: '1', explaintext: '1', inprop: 'url',
    format: 'json', origin: '*'
  })
  const response = await fetch(`https://en.wikipedia.org/w/api.php?${params}`, { signal: AbortSignal.timeout(15000) })
  if (!response.ok) throw Error('Wikipedia research is temporarily unavailable.')
  const data = await response.json()
  return Object.values(data.query?.pages ?? {}).sort((a, b) => a.index - b.index).map(page => ({
    title: page.title, url: page.fullurl, excerpt: (page.extract ?? '').slice(0, 450)
  }))
}
