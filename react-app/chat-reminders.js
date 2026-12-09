const clock = /\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)\b|\bat\s+(\d{1,2})(?::(\d{2}))?\b|\b(\d{1,2}):(\d{2})\b|\b(noon|midnight)\b/i
const months = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const monthWord = months.map(month => `${month}|${month.slice(0, 3)}`).join('|')
const dayWord = '\\d{1,2}(?:st|nd|rd|th)?'
const numericDay = new RegExp(`\\b(?:${dayWord}\\s+(?:${monthWord})|(?:${monthWord})\\s+${dayWord})(?:,?\\s+\\d{4})?\\b`, 'i')
const calendar = /\b(\d{4}-\d{2}-\d{2}|today(?:['’]s\s+date|s\s+date)?|tomorrow|(?:(?:next|this|on|every)\s+)?(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)|tonight)\b/i
const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const durationText = '(\\d+)\\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?)'
const relative = new RegExp(`\\bin\\s+${durationText}\\b`, 'i')
const durationChange = new RegExp(`^(?:(?:to|for|until|in)\\s+)?(?:just\\s+)?${durationText}(?:\\s+instead)?[.!?]?$`, 'i')
const afterLastSet = new RegExp(`^(?:(?:to|for)\\s+)?${durationText}\\s+after\\s+(?:i|you|we)\\s+last\\s+set\\s+it[.!?]?$`, 'i')
const repeatPattern = /\b(?:every\s+day|every\s+week|daily|weekly)\b/i

const createPhrase = /\b(?:remind me|(?:set|add|create|schedule|make)\s+(?:(?:me|up)\s+)?(?:a\s+)?(?:temporary\s+)?reminder)\b/i

export function isReminderRequest(text) { return createPhrase.test(text) }
export function isReminderTimeFollowUp(text) {
  return durationChange.test(text) || afterLastSet.test(text)
}

export function localInput(date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

export function reminderDetails(text, now = new Date(), previous = {}) {
  const source = text.replace(/(?<=\d)T(?=\d{2}:)/i, ' ')
  const day = numericDay.exec(source) || calendar.exec(source)
  const afterSet = afterLastSet.exec(source)
  const duration = relative.exec(source) || durationChange.exec(source) || afterSet
  const recurrence = repeatPattern.exec(source)
  const temporary = previous.temporary === true || /\btemporary\s+reminder\b/i.test(source)
  const time = clock.exec(day ? source.replace(day[0], ' ') : source)
  const repeat = temporary ? '' : recurrence ? (/week/i.test(recurrence[0]) ? 'weekly' : 'daily') :
    /^every /i.test(day?.[0] || '') ? 'weekly' : previous.repeat || ''
  const rest = [duration, day, time, recurrence].reduce((value, match) => match ? value.replace(match[0], ' ') : value, source)
    .replace(createPhrase, '')
    .replace(/^\s*(?:please\s+)?(?:(?:can|could|would) you\s+(?:please\s+)?)?/i, '')
    .replace(/\b(?:and\s+)?(?:the\s+)?(?:date|time)\s*(?:is|=|:)?\s*(?=$|\band\b)/gi, '')
    .replace(/^(?:\s*(?:to|for|about|on|at)\b)+/i, '')
    .replace(/(?:\s+(?:at|on|please|for|to))+\s*$/i, '')
    .replace(/\b(?:in the )?(?:morning|afternoon|evening)\s*$/i, '')
    .replace(/[.!?]+$/, '').replace(/\s+/g, ' ').trim()
  const title = previous.title || rest
  let dayText = day?.[0].toLowerCase() || previous.day
  if (dayText?.startsWith('today')) dayText = 'today'
  if (day && numericDay.test(day[0])) {
    const parts = day[0].match(/[a-z]+|\d+/gi)
    const numbers = parts.filter(value => /^\d+$/.test(value))
    const month = months.findIndex(value => parts.some(word => word.toLowerCase() === value || word.toLowerCase() === value.slice(0, 3)))
    dayText = `${numbers[1] || now.getFullYear()}-${String(month + 1).padStart(2, '0')}-${numbers[0].padStart(2, '0')}`
  }

  if (duration) {
    const unit = duration[2].toLowerCase()[0]
    const amount = Number(duration[1]) * ({ s: 1000, m: 60000, h: 3600000, d: 86400000, w: 604800000 }[unit])
    if (!amount || amount >= 315360000000) return { title, repeat, temporary, invalid: true }
    const anchor = afterSet ? previous.scheduledAt : now.getTime()
    if (!Number.isFinite(anchor)) return { title, repeat, temporary, missingAnchor: true }
    const absolute = new Date(anchor + amount)
    return { title, repeat, temporary, due: localInput(absolute), absolute }
  }

  let hours = previous.hours
  let minutes = previous.minutes ?? 0
  if (time) {
    const meridiem = time[3]?.replaceAll('.', '').toLowerCase()
    hours = time[8] ? (time[8].toLowerCase() === 'noon' ? 12 : 0) : Number(time[1] ?? time[4] ?? time[6])
    minutes = Number(time[2] ?? time[5] ?? time[7] ?? 0)
    if (minutes > 59 || hours > 23 || (meridiem && (hours > 12 || hours < 1))) return { title, repeat, temporary, day: dayText, invalid: true }
    if (meridiem) hours = hours % 12 + (meridiem[0] === 'p' ? 12 : 0)
  }
  const details = { title, repeat, temporary, day: dayText, hours, minutes }
  if (hours === undefined) return previous.due && !day ? { ...details, due: previous.due, absolute: previous.absolute } : details
  const date = new Date(now)
  date.setHours(hours, minutes, 0, 0)
  if (/^\d{4}-\d{2}-\d{2}$/.test(dayText || '')) {
    return { ...details, due: `${dayText}T${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}` }
  }
  if (dayText === 'tomorrow') date.setDate(date.getDate() + 1)
  else if (dayText && !['today', 'tonight'].includes(dayText)) {
    const index = weekdays.indexOf(dayText.split(' ').at(-1))
    const offset = (index - date.getDay() + 7) % 7
    if (index >= 0) date.setDate(date.getDate() + (dayText.startsWith('next ') ? offset + 7 : offset || (date <= now ? 7 : 0)))
  }
  return { ...details, due: localInput(date) }
}
