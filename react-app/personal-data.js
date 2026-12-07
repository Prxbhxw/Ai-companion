export function searchNotes(notes, query) {
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
  if (!terms.length) return []
  return notes.filter(note => {
    const value = `${note.title}\n${note.body}`.toLocaleLowerCase()
    return terms.every(term => value.includes(term))
  })
}

export function dailyBriefing(data, now, tomorrow = false) {
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  if (tomorrow) start.setDate(start.getDate() + 1)
  const end = new Date(start)
  end.setDate(end.getDate() + 1)
  const reminders = data.reminders.filter(item => !item.delivered)
    .map(item => ({ title: item.title, date: new Date(item.snoozedUntil || item.due) }))
    .filter(item => item.date >= start && item.date < end)
    .sort((a, b) => a.date - b.date)
  const tasks = data.tasks.filter(item => !item.done)
  const date = start.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
  const shownReminders = reminders.slice(0, 8).map(item =>
    `• ${item.date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })} — ${item.title}`)
  const shownTasks = tasks.slice(0, 8).map(item => `• ${item.title}`)
  return [
    date,
    reminders.length ? `Reminders (${reminders.length})\n${shownReminders.join('\n')}` : 'No reminders for this day.',
    tasks.length ? `Open tasks (${tasks.length})\n${shownTasks.join('\n')}` : 'No open tasks.'
  ].join('\n\n')
}
