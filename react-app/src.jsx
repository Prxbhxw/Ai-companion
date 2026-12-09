import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowDown, ArrowUpRight, Bell, Check, ListTodo, Mail, MessageCircle, Mic, Minus, Music2, Notebook, Palette, Play, Plus, Send, Settings, Sparkles, Trash2, Volume2, VolumeX, X } from 'lucide-react'
import character from '../character.json'
import { localDate, plan, reminderAfterAction, research, sameName } from './engine.js'
import { isReminderTimeFollowUp, reminderDetails } from './chat-reminders.js'
import { dailyBriefing, searchNotes } from './personal-data.js'
import Knight from './Knight.jsx'
import WindowView from './WindowView.jsx'
import ChatMessageContent from './ChatMessageContent.jsx'
import { chatBlocks } from './chat-code.js'
import ThemeGallery from './ThemeGallery.jsx'
import MusicPanel from './MusicPanel.jsx'
import MusicProviderPlayer from './MusicProviderPlayer.jsx'
import YouTubeMusicPlayer from './YouTubeMusicPlayer.jsx'
import { embeddedAudioForVideo } from './music-search.js'
import GmailPanel, { useGmail } from './GmailPanel.jsx'
import DiscordMusic, { useDiscordMusic } from './DiscordMusic.jsx'
import OllamaPerformance from './OllamaPerformance.jsx'
import { useMusicPlayer } from './useMusicPlayer.js'
import { characterCursor, defaultTheme, swordDown, themes } from './companion-themes.js'
import { kittenSound } from './kitten-sounds.js'
import './style.css'

const tabs = [['Chat', MessageCircle], ['To-do', ListTodo], ['Reminders', Bell], ['Notes', Notebook], ['Mail', Mail], ['Music', Music2], ['Tools', Settings], ['Themes', Palette]]
const storageKey = 'desktop-companion-react'
const empty = { messages: [], tasks: [], reminders: [], notes: [], memories: [], model: '', speak: false, petSounds: true,
  theme: 'kitten', background: 'glass', font: 'system', voice: '', cursorEnabled: true, lastReminderId: null,
  musicLibrary: [], musicPlaylists: [], discordMusic: false, discordAppId: '' }
const id = () => crypto.randomUUID()
const dateLabel = (value) => new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const moves = ['Idle', 'Sleep', 'Greet', 'Talk', 'Purr', 'Celebrate']
const reactions = { Greet: 2250, Talk: 1750, Purr: 2600, Celebrate: 2000, 'Sword down': 5000 }
const musicLayout = () => window.innerWidth < Math.max(740, screen.availWidth * .55) ? 'compact' : 'wide'

function load() {
  try {
    const saved = { ...empty, ...JSON.parse(localStorage.getItem(storageKey)) }
    const musicLibrary = Array.isArray(saved.musicLibrary)
      ? saved.musicLibrary.filter(item => typeof item?.url === 'string' && item.url.startsWith('file:')) : []
    const musicPlaylists = Array.isArray(saved.musicPlaylists) ? saved.musicPlaylists.map(list => ({
      ...list, tracks: Array.isArray(list?.tracks) ? list.tracks.filter(item => typeof item?.url === 'string' && !item.url.startsWith('blob:')) : []
    })) : []
    return { ...saved, musicLibrary, musicPlaylists }
  }
  catch { return empty }
}

const twoDigits = value => String(value).padStart(2, '0')

function TimeNumberPicker({ name, count, value, onChange }) {
  const selectRef = useRef(null)
  const fieldId = `reminder-${name.toLowerCase()}`
  useEffect(() => {
    const select = selectRef.current
    function step(event) {
      if (!event.deltaY || event.ctrlKey) return
      event.preventDefault()
      const next = (Number(select.value) + Math.sign(event.deltaY) + count) % count
      select.value = twoDigits(next)
      onChange(select.value)
    }
    select.addEventListener('wheel', step, { passive: false })
    return () => select.removeEventListener('wheel', step)
  }, [count, onChange])
  return <div>
    <label htmlFor={fieldId}>{name}</label>
    <select id={fieldId} ref={selectRef} value={value} onChange={event => onChange(event.target.value)}>
      {Array.from({ length: count }, (_, index) => twoDigits(index)).map(number =>
        <option key={number} value={number}>{number}</option>)}
    </select>
  </div>
}

function App() {
  const [data, setData] = useState(load)
  const gmail = useGmail(data.model)
  const [tab, setTab] = useState('Chat')
  const [draft, setDraft] = useState('')
  const [title, setTitle] = useState('')
  const [reminderDate, setReminderDate] = useState('')
  const [reminderHour, setReminderHour] = useState('00')
  const [reminderMinute, setReminderMinute] = useState('00')
  const [repeat, setRepeat] = useState('')
  const [body, setBody] = useState('')
  const [editing, setEditing] = useState(null)
  const [query, setQuery] = useState('')
  const [pendingMessage, setPendingMessage] = useState('')
  const busy = Boolean(pendingMessage)
  const [listening, setListening] = useState(false)
  const [status, setStatus] = useState('')
  const [windowsCursor, setWindowsCursor] = useState(false)
  const [switchingCursor, setSwitchingCursor] = useState(false)
  const [cursorStatus, setCursorStatus] = useState('')
  const [ollama, setOllama] = useState(null)
  const [checkingOllama, setCheckingOllama] = useState(false)
  const [pinned, setPinned] = useState(Boolean(window.companion))
  const [quickChat, setCompact] = useState(Boolean(window.companion))
  const [fullscreen, setFullscreen] = useState(false)
  const [musicSize, setMusicSize] = useState(musicLayout)
  const switchingWindow = useRef(false)
  const compact = quickChat && !fullscreen
  const visibleTab = compact ? 'Chat' : tab

  useEffect(() => {
    const update = () => setMusicSize(musicLayout())
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])
  const theme = themes.find(item => item.id === data.theme && !item.locked) || defaultTheme
  const cursorImage = characterCursor(theme.id)
  const petMoves = theme.kind === 'original' && swordDown ? [...moves, 'Sword down'] : moves
  const [now, setNow] = useState(Date.now)
  const [move, setMove] = useState({ name: 'Idle' })
  const moveTimer = useRef(null)
  const activeMove = useMemo(() => listening ? { name: 'Idle' } : move, [listening, move])
  const messages = useRef(null)
  const followMessages = useRef(true)
  const messageGeometry = useRef(null)
  const [showLatest, setShowLatest] = useState(false)
  const pendingReminder = useRef(null)
  const pendingNoteDelete = useRef(null)
  const titleInput = useRef(null)
  const chatInput = useRef(null)
  const notified = useRef(new Set())
  const state = useRef(data)
  const music = useMusicPlayer(data.musicLibrary, update =>
    commit(current => ({ ...current, musicLibrary: update(current.musicLibrary) })), data.musicPlaylists)
  const youtube = music.embed?.provider === 'YouTube' ? music.embed : null
  const audioVersion = embeddedAudioForVideo(youtube?.videoId)
  const showMediaDock = Boolean(music.embed && (!youtube || visibleTab === 'Music'))
  useEffect(() => {
    if (youtube && !youtube.minimized && visibleTab !== 'Music') music.minimizeYouTube()
  }, [youtube, visibleTab])
  const discordStatus = useDiscordMusic(data.discordMusic, data.discordAppId, music.playing, music.track)
  const due = data.reminders.filter(item => !item.delivered && new Date(item.snoozedUntil || item.due).getTime() <= now)
  const upcoming = data.reminders.filter(item => !item.delivered)
  const remaining = data.tasks.filter(item => !item.done).length

  useEffect(() => () => clearTimeout(moveTimer.current), [])
  useEffect(() => {
    if (!windowsCursor) return
    let current = true
    window.companion.setSystemCursor(theme.id).catch(() => {
      if (!current) return
      setWindowsCursor(false)
      setCursorStatus('Windows could not apply the character cursor.')
    })
    return () => { current = false }
  }, [theme.id, windowsCursor])

  async function chooseCursor(mode) {
    setSwitchingCursor(true)
    setCursorStatus('')
    try {
      if (mode !== 'windows' && windowsCursor) await window.companion.setSystemCursor(null)
      commit(current => ({ ...current, cursorEnabled: mode !== 'off' }))
      setWindowsCursor(mode === 'windows')
    } catch {
      setCursorStatus('Could not change the Windows cursor.')
    } finally { setSwitchingCursor(false) }
  }

  function animate(name, temporary = false) {
    clearTimeout(moveTimer.current)
    setMove({ name })
    if (theme.kind && state.current.petSounds && !(name === 'Talk' && state.current.speak)) kittenSound(name).catch(() => {})
    if (temporary && reactions[name]) {
      moveTimer.current = setTimeout(() => setMove({ name: 'Idle' }), reactions[name])
    }
  }

  function selectTheme(next) {
    if (next.locked) return
    animate('Idle')
    commit(current => ({ ...current, theme: next.id }))
  }
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  function syncMessageScroll(viewport, fromScroll = false) {
    const { clientWidth, clientHeight, scrollHeight } = viewport
    const geometry = `${clientWidth}:${clientHeight}:${scrollHeight}`
    const changed = geometry !== messageGeometry.current
    messageGeometry.current = geometry
    if (followMessages.current && (changed || !fromScroll)) viewport.scrollTop = scrollHeight
    const awayFromBottom = scrollHeight - viewport.scrollTop - clientHeight > 24
    if (fromScroll && !changed) followMessages.current = !awayFromBottom
    setShowLatest(awayFromBottom)
  }

  function goToLatest() {
    const viewport = messages.current
    if (!viewport) return
    followMessages.current = true
    syncMessageScroll(viewport)
    viewport.focus({ preventScroll: true })
  }

  useLayoutEffect(() => {
    if (messages.current) syncMessageScroll(messages.current)
  }, [data.messages, visibleTab, compact, busy])
  useLayoutEffect(() => {
    const viewport = messages.current
    if (!viewport) return
    const observer = new ResizeObserver(() => syncMessageScroll(viewport))
    observer.observe(viewport)
    return () => observer.disconnect()
  }, [visibleTab])
  useEffect(() => {
    for (const item of due) {
      const key = `${item.id}:${item.snoozedUntil || item.due}`
      if (notified.current.has(key)) continue
      notified.current.add(key)
      window.companion?.notify(item.title, state.current.voice)?.catch(() => {})
    }
  }, [due])

  function commit(change) {
    const next = change(state.current)
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
    } catch {
      const error = new Error('Could not save your changes. Local storage may be full or unavailable.')
      setStatus(error.message)
      throw error
    }
    state.current = next
    setData(state.current)
  }

  async function checkOllama() {
    setCheckingOllama(true)
    try { setOllama(await window.companion.ollamaStatus()) }
    catch { setOllama({ error: 'The desktop app could not check Ollama.' }) }
    finally { setCheckingOllama(false) }
  }

  function navigate(next, focus = false) {
    setTab(next)
    setTitle('')
    setBody('')
    setEditing(null)
    setStatus('')
    if (focus) requestAnimationFrame(() => titleInput.current?.focus())
  }

  function addTask(value) {
    const task = { id: id(), title: value, done: false }
    commit(current => ({ ...current, tasks: [...current.tasks, task] }))
    return `Added “${value}” to your to-do list.`
  }

  function addReminder(value, date, cadence, temporary = false) {
    const parsed = date instanceof Date ? date : date && localDate(date)
    if (!parsed || parsed.getTime() <= Date.now()) {
      return { error: 'Choose a future date and time.' }
    }
    const reminder = { id: id(), title: value, due: parsed.toISOString(), scheduledAt: Date.now(), repeat: temporary ? '' : cadence || '', temporary, delivered: false }
    commit(current => ({ ...current, reminders: [...current.reminders, reminder], lastReminderId: reminder.id }))
    const schedule = temporary ? ' It will be removed when you mark it done.' : cadence ? ` It repeats ${cadence}.` : ''
    return { message: `Reminder set for “${value}” on ${dateLabel(date)}.${schedule}` }
  }

  function findNamed(collection, name) {
    const clean = name.trim().replace(/[.!?]+$/, '').replace(/^["“]|["”]$/g, '')
    const items = state.current[collection]
    const exact = items.filter(item => sameName(item.title, clean))
    return exact.length ? exact : items.filter(item => item.title.toLowerCase().includes(clean.toLowerCase()))
  }

  function editNamed(collection, title, callback) {
    const items = findNamed(collection, title)
    if (!items.length) return { text: `I couldn’t find “${title}”.` }
    if (items.length > 1) return { text: `I found ${items.length} matches for “${title}”. Give me a more specific title, or choose the item in the full panel.` }
    return callback(items[0])
  }

  function handleReminder(text, previous = {}) {
    const now = new Date()
    const details = reminderDetails(text, now, previous)
    const parsed = details.absolute || (details.due && localDate(details.due))
    pendingReminder.current = { ...details, reschedule: previous.reschedule, scheduledAt: previous.scheduledAt }
    if (details.missingAnchor) {
      return { text: 'This reminder has no saved scheduling time. Say “in 60 seconds” to count from now, or give me a specific time.' }
    }
    if (details.invalid || (details.due && !parsed)) {
      pendingReminder.current = { title: details.title, repeat: details.repeat, temporary: details.temporary, reschedule: previous.reschedule, scheduledAt: previous.scheduledAt }
      return { text: 'Please give me a valid future time, such as tomorrow at 9 AM.' }
    }
    if (parsed && parsed <= now) {
      return { text: `${dateLabel(parsed)} has already passed. No reminder was changed. Give me a new time or say “tomorrow” to use the same time tomorrow.` }
    }
    if (!details.title) return { text: 'What should I remind you about?' }
    if (!details.due) return { text: `When should I remind you about “${details.title}”? For example, tomorrow at 9 AM or in 20 minutes.` }
    pendingReminder.current = null
    if (previous.reschedule) {
      if (!state.current.reminders.some(item => item.id === previous.reschedule)) return { text: 'That reminder was removed.' }
      commit(current => ({
        ...current,
        lastReminderId: previous.reschedule,
        reminders: current.reminders.map(item => item.id === previous.reschedule ? {
          ...item, due: parsed.toISOString(), scheduledAt: now.getTime(), repeat: details.repeat, temporary: details.temporary, snoozedUntil: null, delivered: false
        } : item)
      }))
      return { text: `Moved “${details.title}” to ${dateLabel(parsed)}.` }
    }
    const result = addReminder(details.title, parsed, details.repeat, details.temporary)
    return { text: result.message ?? result.error }
  }

  function saveNamed(collection, name, value, entryId) {
    commit(current => {
      const previous = current[collection].find(item => entryId ? item.id === entryId : sameName(item.title, name))
      const entry = { id: previous?.id ?? id(), title: name, body: value }
      return { ...current, [collection]: [...current[collection].filter(item => item.id !== entry.id), entry] }
    })
  }

  function speak(text) {
    if (window.companion) {
      window.companion.speak(text.slice(0, 1500), state.current.voice).catch(() => setStatus('Windows could not read this reply aloud.'))
      return
    }
    if (!window.speechSynthesis) return
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(text.slice(0, 1500)))
  }

  async function dictate() {
    if (listening) return
    setStatus('')
    setListening(true)
    try {
      let transcription
      if (window.companion) transcription = await window.companion.dictate()
      else {
        const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
        if (!Recognition) throw Error('Dictation is unavailable in this browser.')
        transcription = await new Promise((resolve, reject) => {
          const recognition = new Recognition()
          recognition.onresult = event => resolve(event.results[0][0].transcript)
          recognition.onerror = () => reject(Error('Microphone recognition failed.'))
          recognition.onend = () => resolve('')
          recognition.start()
        })
      }
      if (!transcription) setStatus('No speech detected.')
      else setDraft(current => [current, transcription].filter(Boolean).join(' '))
    } catch {
      setStatus('Dictation needs microphone access and a Windows speech recognition language or a compatible browser.')
    } finally { setListening(false) }
  }

  async function askModel(content, translation = false) {
    const current = state.current
    if (!window.companion) {
      return { text: translation ? 'Set an installed Ollama model in Tools to translate text.' : character.help }
    }
    if (content.length > 12000) throw Error('That message is too long for one Ollama request. Send up to 12,000 characters at a time.')
    const system = translation ? 'Translate the provided text into the requested language. Return only the translation.' :
      `You are ${character.name}, a personal assistant. ${character.personality || ''}\nCurrent device date and time: ${dateLabel(new Date())} (${Intl.DateTimeFormat().resolvedOptions().timeZone}).\nSaved preferences: ${JSON.stringify(current.memories.map(({ title, body }) => [title, body])).slice(0, 4500)}\nThe app handles reminder actions outside this conversation. Never claim to have created, edited, or canceled a reminder in this reply. Put multi-line source code in Markdown fenced code blocks and include the language after the opening fence.`
    const recent = current.messages.slice(-2)
    const coding = !translation && (/\b(?:code|program|compile|compiler|debug|java|javascript|python)\b/i.test(content) ||
      chatBlocks(content).some(block => block.code !== undefined) ||
      (/\b(?:fix|correct|rewrite|continue)\b/i.test(content) && recent.some(entry => chatBlocks(entry.text).some(block => block.code !== undefined))))
    const history = translation ? [] : (coding || content.length > 2000 ? recent : current.messages.slice(-8)).map(entry => ({
      role: entry.own ? 'user' : 'assistant', content: entry.text.slice(0, coding ? 4500 : 1000)
    }))
    const instruction = coding ? system + '\nFor requested fixes, provide complete runnable code before the explanation. Preserve the requested behavior, check boundary cases and language syntax, and include a small example with expected output when useful. Never claim to have compiled or run code unless a tool actually did so.' : system
    const result = await window.companion.model(current.model.trim(), [{ role: 'system', content: instruction }, ...history, { role: 'user', content }], coding)
    if (result.model !== current.model) {
      commit(latest => latest.model === current.model ? { ...latest, model: result.model } : latest)
      setStatus(`Using installed model ${result.model}.`)
    }
    const incomplete = result.truncated || (coding && chatBlocks(result.text).some(block => block.incomplete))
    return { text: result.text, warning: incomplete ? 'Ollama stopped before finishing this reply. Treat the code as incomplete.' : undefined }
  }

  async function openWeb(url) {
    if (window.companion) return window.companion.openWeb(url)
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  function scheduleFollowUp(item) {
    const currentTime = Date.now()
    if (item.temporary) {
      update('reminders', item.id, { snoozedUntil: new Date(currentTime + 3600000).toISOString() })
      return
    }
    update('reminders', item.id, reminderAfterAction(item, currentTime))
    const followUp = { id: id(), title: `Follow up: ${item.title}`, due: new Date(currentTime + 3600000).toISOString(), delivered: false }
    commit(current => ({ ...current, reminders: [...current.reminders, followUp] }))
  }

  async function runIntent({ tool, args: [first, second, third, fourth] }) {
    switch (tool) {
      case 'musicPlay': {
        let tracks
        let source
        const reply = await music.playByName(first, false, choices => { tracks = choices }, link => { source = link })
        if (reply === 'Opened the YouTube player in Music.') {
          navigate('Music')
          if (compact) await toggleCompact()
        }
        const links = source && !reply?.startsWith('Playing ') ? [{ title: `Open ${source.provider}`, url: source.url, music: true }] : undefined
        return { text: reply || 'A newer music request replaced that search.', tracks, links }
      }
      case 'musicPause': return { text: music.pause() }
      case 'musicResume': return { text: await music.resume() }
      case 'musicSkip': return { text: await music.skip(1) || 'There is no next track.' }
      case 'task': return { text: addTask(first) }
      case 'tasks': {
        const tasks = state.current.tasks.filter(item => !item.done)
        return { text: tasks.length ? tasks.map(item => `• ${item.title}`).join('\n') : 'Your task list is clear.' }
      }
      case 'finishTask': return editNamed('tasks', first, item => {
        update('tasks', item.id, { done: true })
        return { text: `Checked off “${item.title}”.` }
      })
      case 'deleteTask': return editNamed('tasks', first, item => {
        remove('tasks', item.id)
        return { text: `Deleted task “${item.title}”.` }
      })
      case 'naturalReminder': return handleReminder(first)
      case 'localDate': return { text: `Today is ${new Date().toLocaleDateString(undefined, { dateStyle: 'full' })} on this device.` }
      case 'briefing': return { text: dailyBriefing(state.current, new Date(), (first || second)?.toLowerCase() === 'tomorrow') }
      case 'searchNotes': {
        const results = searchNotes(state.current.notes, first)
        return { text: results.length
          ? results.slice(0, 8).map(item => `• ${item.title} — ${item.body.replace(/\s+/g, ' ').slice(0, 100)}`).join('\n')
          : `No saved notes matched “${first}”.` }
      }
      case 'reminderHelp': return { text: 'I haven’t changed any reminders. Try “change my last reminder to tomorrow at 9 AM” or “show my reminders”.' }
      case 'rescheduleLatest': {
        const current = state.current
        const item = current.reminders.find(reminder => reminder.id === current.lastReminderId) || current.reminders.at(-1)
        if (!item) return { text: 'There’s no saved reminder to change.' }
        return handleReminder(first, { title: item.title, repeat: item.repeat, temporary: item.temporary, reschedule: item.id, scheduledAt: item.scheduledAt })
      }
      case 'reminders': {
        const items = state.current.reminders.filter(item => !item.delivered)
          .sort((a, b) => new Date(a.snoozedUntil || a.due) - new Date(b.snoozedUntil || b.due))
        return { text: items.map(item => `• ${item.title} — ${dateLabel(item.snoozedUntil || item.due)}${item.repeat ? ` (${item.repeat})` : ''}`).join('\n') || 'You have no upcoming reminders.' }
      }
      case 'reschedule': return editNamed('reminders', first, item => handleReminder(second, {
        title: item.title, repeat: item.repeat, temporary: item.temporary, reschedule: item.id, scheduledAt: item.scheduledAt
      }))
      case 'cancelReminder': return editNamed('reminders', first, item => {
        remove('reminders', item.id)
        return { text: `Canceled reminder “${item.title}”.` }
      })
      case 'snoozeReminder': return editNamed('reminders', first, item => {
        if (item.delivered) return { text: 'That reminder has already been dismissed.' }
        update('reminders', item.id, reminderAfterAction(item, Date.now(), true))
        return { text: `Snoozed “${item.title}” for 10 minutes.` }
      })
      case 'dismissReminder':
      case 'finishReminder': return editNamed('reminders', first, item => {
        if (item.temporary) {
          if (intent.tool === 'dismissReminder') return { text: 'Is the task done? Say “complete reminder” followed by its title, or snooze it for later.' }
          remove('reminders', item.id)
          return { text: `Marked “${item.title}” done and removed the temporary reminder.` }
        }
        update('reminders', item.id, reminderAfterAction(item, Date.now()))
        return { text: `Dismissed “${item.title}”.` }
      })
      case 'reminder': {
        return handleReminder(`remind me ${first} at ${second} ${third} ${fourth ?? ''}`)
      }
      case 'note': saveNamed('notes', first, second); return { text: `Saved note “${first}”.` }
      case 'getNote': return { text: state.current.notes.find(item => sameName(item.title, first))?.body ?? 'No note with that title.' }
      case 'notes': return { text: state.current.notes.map(item => `• ${item.title}`).join('\n') || 'You have no saved notes.' }
      case 'deleteNote': return editNamed('notes', first, item => {
        pendingNoteDelete.current = item.id
        return { text: `Delete the note “${item.title}”? Reply “yes” to delete it or “no” to keep it.` }
      })
      case 'forget': return editNamed('memories', first, item => {
        remove('memories', item.id)
        return { text: `Removed the preference “${item.title}”.` }
      })
      case 'theme': {
        const name = first || second
        const next = themes.find(item => sameName(item.name, name) || sameName(item.id, name))
        if (!next) return { text: `Available themes: ${themes.filter(item => !item.locked).map(item => item.name).join(', ')}.` }
        if (next.locked) return { text: `“${next.name}” is still locked.` }
        selectTheme(next)
        return { text: `Switched to ${next.name}.` }
      }
      case 'memory': saveNamed('memories', first, second); return { text: `Remembered “${first}”.` }
      case 'memories': return { text: state.current.memories.map(item => `${item.title}: ${item.body}`).join('\n') || 'No preferences saved yet.' }
      case 'translate': return askModel(`Language: ${first}\nText: ${second}`, true)
      case 'search': return { text: `Web results for “${first}”.`, links: [{ title: 'Open Google results', url: `https://www.google.com/search?q=${encodeURIComponent(first)}` }] }
      case 'research': {
        const links = await research(first)
        return { text: links.length ? 'Wikipedia results' : 'No Wikipedia results found.', links }
      }
      case 'files': return { text: await window.companion?.openFile() ?? 'Open files from the desktop app.' }
      case 'app': return { text: await window.companion?.openApp(first.toLowerCase()) ?? 'Open applications from the desktop app.' }
      default: return askModel(first)
    }
  }

  async function send(message) {
    const text = message.trim()
    if (!text || busy) return
    followMessages.current = true
    setPendingMessage(text)
    setStatus('')
    const replies = []
    for (const intent of plan(text)) {
      try {
        const previous = pendingReminder.current
        const line = intent.args[0]
        const followUp = previous && intent.tool === 'chat' && !line.includes('\n') ? reminderDetails(line) : null
        const noteId = pendingNoteDelete.current
        if (noteId) pendingNoteDelete.current = null
        if (noteId && intent.tool === 'chat' && /^(?:yes|confirm|no|cancel|never mind|nevermind)[.!]?$/i.test(line)) {
          const note = state.current.notes.find(item => item.id === noteId)
          if (!note) replies.push({ text: 'That note is already gone.' })
          else if (/^(?:yes|confirm)/i.test(line)) {
            remove('notes', note.id)
            replies.push({ text: `Deleted note “${note.title}”.` })
          } else replies.push({ text: `Kept “${note.title}”.` })
        } else if (/^(?:never mind|nevermind|cancel that)[.!]?$/i.test(line) && previous) {
          pendingReminder.current = null
          replies.push({ text: 'Okay, I dropped that reminder request.' })
        } else if (followUp && (!previous.title || followUp.hours !== undefined || followUp.due || followUp.day || followUp.invalid || followUp.missingAnchor)) {
          replies.push(handleReminder(line, previous))
        } else if (intent.tool === 'chat' && isReminderTimeFollowUp(line)) {
          replies.push(await runIntent({ tool: 'rescheduleLatest', args: [line] }))
        } else {
          if (['reminder', 'naturalReminder', 'reschedule', 'rescheduleLatest'].includes(intent.tool)) pendingReminder.current = null
          replies.push(await runIntent(intent))
        }
      }
      catch (error) {
        const detail = error.message?.replace(/^Error invoking remote method '[^']+': Error: /, '')
        replies.push({ text: detail?.startsWith('Could not save') ? detail : ['chat', 'translate'].includes(intent.tool)
          ? detail || 'Could not get a reply from Ollama.'
          : 'That tool could not complete the request. Try again.' })
      }
    }
    const entries = [{ id: id(), text, own: true }, ...replies.map(reply => ({ ...reply, id: id(), own: false }))]
    try {
      commit(current => ({ ...current, messages: [...current.messages, ...entries] }))
      animate('Talk', true)
      if (state.current.speak) speak(replies.map(reply => reply.text).join(' '))
    } catch {
      // commit has already surfaced the storage error.
    } finally { setPendingMessage('') }
  }

  function createItem(event) {
    event.preventDefault()
    const value = title.trim()
    if (!value) { setStatus('Enter a title.'); return }
    if (tab === 'To-do') setStatus(addTask(value))
    else if (tab === 'Notes') {
      if (!body.trim()) { setStatus('Enter note text.'); return }
      saveNamed('notes', value, body.trim(), editing)
      setBody('')
      setEditing(null)
      setStatus('Note saved.')
    }
    else {
      const time = `${reminderDate}T${reminderHour}:${reminderMinute}`
      const result = addReminder(value, time, repeat, repeat === 'temporary')
      setStatus(result.message ?? result.error)
      if (result.error) return
      setReminderDate('')
      setReminderHour('00')
      setReminderMinute('00')
    }
    setTitle('')
    titleInput.current?.focus()
  }

  function remove(collection, itemId) {
    commit(current => ({ ...current, [collection]: current[collection].filter(item => item.id !== itemId) }))
  }

  function update(collection, itemId, fields) {
    commit(current => ({
      ...current,
      [collection]: current[collection].map(item => item.id === itemId ? { ...item, ...fields } : item)
    }))
  }

  async function toggleCompact() {
    if (switchingWindow.current) return
    switchingWindow.current = true
    try {
      if (fullscreen) setFullscreen(await window.companion.setFullscreen(false))
      const next = compact || !quickChat ? await window.companion.setCompact(!compact) : quickChat
      setCompact(next)
    } finally { switchingWindow.current = false }
  }

  async function toggleFullscreen() {
    if (switchingWindow.current) return
    switchingWindow.current = true
    try {
      setFullscreen(await window.companion.setFullscreen(!fullscreen))
    } finally { switchingWindow.current = false }
  }

  useEffect(() => {
    if (!fullscreen) return
    const exit = event => {
      if (event.key === 'Escape' && !event.defaultPrevented) void toggleFullscreen()
    }
    window.addEventListener('keydown', exit)
    return () => window.removeEventListener('keydown', exit)
  }, [fullscreen])

  return <main className={`app${window.companion ? ' desktop-overlay' : ''}${compact ? ' compact-overlay' : ''}`}
    data-background={data.background} data-font={data.font} data-page={visibleTab.toLowerCase()} data-fullscreen={fullscreen}
    data-music-layout={musicSize} data-media-dock={showMediaDock} data-audio-only={Boolean(music.embed?.audioOnly)}
    style={cursorImage && data.cursorEnabled && window.companion ? { '--kitten-cursor': `url("${cursorImage}") 12 10, auto` } : undefined}>
    <audio {...music.audioProps} preload="none" hidden/>
    <header className="topbar">
      <span className="brand"><Sparkles size={16}/><span>Knight’s Keep</span></span>
      {window.companion && <div className="overlay-controls">
        <WindowView compact={compact} fullscreen={fullscreen} pinned={pinned}
          onToggleView={toggleCompact} onFullscreen={toggleFullscreen}
          onPin={async () => setPinned(await window.companion.setPinned(!pinned))}/>
        <div className="system-window-controls" role="group" aria-label="Window controls">
          <button aria-label="Minimize companion" title="Minimize" onClick={() => window.companion.minimize()}><Minus size={15}/></button>
          <button className="window-close" aria-label="Hide companion to tray" title="Hide to tray. Reminders stay active."
            onClick={() => window.companion.close()}><X size={15}/></button>
        </div>
      </div>}
    </header>

    <section className="hero" aria-label={theme.name}>
      <div className="hero-copy">
        <h1>{theme.name}</h1>
        <div className="counts">
          <button onClick={() => navigate('To-do')}><ListTodo size={14}/> {remaining} open</button>
          <button onClick={() => navigate('Reminders')}><Bell size={14}/> {upcoming.length} reminders</button>
        </div>
      </div>
      <Knight move={activeMove} theme={theme}/>
      <div className="pet-actions">
        <select id="pet-action" aria-label="Kitten action" value={move.name} onChange={event => animate(event.target.value, true)}>
          {petMoves.map(name => <option key={name} value={name}>{name}</option>)}
        </select>
        <button onClick={() => animate('Greet', true)}>Say hello</button>
        <button className="pet-sound" aria-label="Kitten sounds" aria-pressed={data.petSounds} onClick={() => {
          commit(current => ({ ...current, petSounds: !current.petSounds }))
        }}>{data.petSounds ? <Volume2 size={15}/> : <VolumeX size={15}/>}</button>
      </div>
    </section>

    <nav className="nav" aria-label="Companion sections">
      {tabs.map(([name, Icon]) => <button key={name} aria-current={tab === name ? 'page' : undefined}
        onClick={() => navigate(name)}><Icon size={17}/>{name}</button>)}
    </nav>

    {due.length > 0 && <section className="alerts" aria-label="Due reminders">
      {due.map(item => <div key={item.id} className="alert" role="status">
        <Bell size={16}/><span>{item.title}{item.temporary && ' · Is it done?'}</span>
        <button onClick={() => update('reminders', item.id, reminderAfterAction(item, Date.now(), true))}>Snooze 10m</button>
        <button onClick={() => scheduleFollowUp(item)}>Follow up in 1h</button>
        <button onClick={() => item.temporary ? remove('reminders', item.id) : update('reminders', item.id, reminderAfterAction(item, Date.now()))}>Done</button>
      </div>)}
    </section>}

    {visibleTab === 'Chat' ? <section className="panel chat" aria-label="Chat">
      <div className="chat-history">
      <div className="messages" role="log" aria-label="Chat messages" tabIndex={0} ref={messages}
        onScroll={event => syncMessageScroll(event.currentTarget, true)}>
        <div className="bubble"><span>{theme.name}</span>{theme.kind ? character.greeting : 'I’m here. What’s on your mind?'}</div>
        {data.messages.map(message => <div key={message.id} className={`bubble ${message.own ? 'own' : ''}`}>
          <span>{message.own ? 'You' : character.name}</span>
          {message.warning && <p className="chat-reply-warning">{message.warning}</p>}
          <ChatMessageContent text={message.text}/>
          {message.links?.map(link => <div className="result" key={link.url}>
            <button type="button" onClick={() => (link.music && window.companion ? window.companion.openMusicLink(link.url) : openWeb(link.url))
              .catch(() => setStatus('Could not open the browser.'))}>{link.title}<ArrowUpRight size={13}/></button>
            {link.excerpt && <p>{link.excerpt}</p>}
          </div>)}
          {message.tracks?.length > 0 && <div className="chat-track-choices">
            {message.tracks.map(track => <button type="button" key={track.id} onClick={async () => {
              setStatus('Loading audio…')
              const outcome = await music.play(track, [track])
              if (outcome) setStatus(outcome)
            }}><Play size={14}/><strong>{track.title}{track.artist ? ` · ${track.artist}` : ''}</strong></button>)}
          </div>}
        </div>)}
        {busy && <>
          <div className="bubble own"><span>You</span>{pendingMessage}</div>
          <div className="bubble working-bubble" role="status">Working<span className="working-dots" aria-hidden="true">
            <i/><i/><i/>
          </span></div>
        </>}
      </div>
      {showLatest && <button type="button" className="chat-latest" onClick={goToLatest}
        aria-label="Jump to latest message" title="Jump to latest message"><ArrowDown size={17}/></button>}
      </div>
      <div className="chat-actions">
        <button onClick={() => navigate('To-do', true)}><Plus size={14}/> Task</button>
        <button onClick={() => navigate('Reminders', true)}><Plus size={14}/> Reminder</button>
        <button disabled={busy} onClick={() => send('list tasks')}>List tasks <ArrowUpRight size={13}/></button>
        <button onClick={() => dictate()} disabled={listening} aria-label="Dictate message"><Mic size={14}/>{listening ? 'Listening…' : 'Dictate'}</button>
        <button onClick={() => speak([...data.messages].reverse().find(item => !item.own)?.text || character.greeting)} aria-label="Read aloud"><Volume2 size={15}/></button>
      </div>
      <form className="composer" onSubmit={event => {
        event.preventDefault()
        send(draft)
        setDraft('')
        chatInput.current?.focus()
      }}>
        <textarea ref={chatInput} aria-label="Chat message" placeholder="Message your companion…" value={draft} rows={1}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              if (!busy) event.currentTarget.form.requestSubmit()
            }
          }}
          onChange={event => setDraft(event.target.value)}/>
        <button className="primary icon" aria-label="Send message" disabled={busy || !draft.trim()}><Send size={17}/></button>
      </form>
      {status && <p className="status" role="status">{status}</p>}
    </section> : tab === 'Music' ? <MusicPanel music={music} library={data.musicLibrary} playlists={data.musicPlaylists} layout={musicSize}
      savePlaylists={change => commit(current => ({ ...current, musicPlaylists: change(current.musicPlaylists) }))}/>
    : tab === 'Themes' ? <ThemeGallery selected={theme} onSelect={selectTheme} appearance={data}
      onAppearance={(key, value) => commit(current => ({ ...current, [key]: value }))}
      onPreview={() => speak(`Hello. This is ${theme.name}, your desktop companion.`)} status={status}
      cursorMode={windowsCursor ? 'windows' : data.cursorEnabled ? 'companion' : 'off'}
      onCursorMode={chooseCursor} cursorStatus={cursorStatus} switchingCursor={switchingCursor}/>
    : tab === 'Mail' ? <GmailPanel gmail={gmail} model={data.model} onTools={() => navigate('Tools')}/>
    : tab === 'Tools' ? <section className="panel tools" aria-label="Tools">
      <DiscordMusic enabled={data.discordMusic} id={data.discordAppId} status={discordStatus}
        onChange={(key, value) => commit(current => ({ ...current, [key]: value }))}/>
      <label htmlFor="model">Ollama model</label>
      <input id="model" value={data.model} list={ollama?.models?.length ? 'ollama-models' : undefined} onChange={event => {
        const model = event.target.value
        commit(current => ({ ...current, model }))
      }} placeholder="Name of an installed local model"/>
      {ollama?.models?.length > 0 && <datalist id="ollama-models">
        {ollama.models.map(model => <option key={model} value={model}/>)}
      </datalist>}
      {window.companion && <div className="chat-actions">
        <button type="button" onClick={checkOllama} disabled={checkingOllama}>
          {checkingOllama ? 'Checking Ollama…' : 'Test Ollama connection'}
        </button>
      </div>}
      {ollama && <p className="status" role="status">{ollama.error ||
        `Ollama is reachable (${ollama.elapsed} ms). ${ollama.models.length ? `Installed: ${ollama.models.join(', ')}.` : 'No model is installed.'}`}</p>}
      <OllamaPerformance model={data.model}/>
      <label className="check"><input type="checkbox" checked={data.speak} onChange={event => {
        const speak = event.target.checked
        commit(current => ({ ...current, speak }))
      }}/> Read chat replies aloud</label>
      <h2>Memory</h2>
      <form className="item-form" onSubmit={event => {
        event.preventDefault()
        if (title.trim() && body.trim()) {
          saveNamed('memories', title.trim(), body.trim())
          setTitle('')
          setBody('')
        }
      }}>
        <input aria-label="Preference name" placeholder="Preference name" value={title} onChange={event => setTitle(event.target.value)} required/>
        <input aria-label="Preference value" placeholder="Preference value" value={body} onChange={event => setBody(event.target.value)} required/>
        <button className="primary">Save preference</button>
      </form>
      <ul className="items">{data.memories.map(item => <li key={item.id}>
        <div><strong>{item.title}</strong><small>{item.body}</small></div>
        <button className="icon delete" aria-label={`Forget ${item.title}`} onClick={() => remove('memories', item.id)}><Trash2 size={16}/></button>
      </li>)}</ul>
      <h2>Search and translation</h2>
      <div className="chat-actions">
        {['search ', 'research ', 'translate to '].map(command => <button key={command} onClick={() => {
          navigate('Chat')
          setDraft(command)
          requestAnimationFrame(() => chatInput.current?.focus())
        }}>{command.trim()}</button>)}
      </div>
      {window.companion && <><h2>Desktop shortcuts</h2><div className="chat-actions">
        {['file', 'notepad', 'calculator', 'explorer'].map(name => <button key={name} onClick={async () => {
          try { setStatus(name === 'file' ? await window.companion.openFile() : await window.companion.openApp(name)) }
          catch { setStatus(`Could not open ${name}.`) }
        }}>Open {name}</button>)}
      </div></>}
      {status && <p className="status" role="status">{status}</p>}
    </section> : <section className="panel" aria-label={tab}>
      <form className="item-form" onSubmit={createItem}>
        <label htmlFor="title">{tab === 'To-do' ? 'New task' : tab === 'Notes' ? 'Note title' : 'New reminder'}</label>
        <input id="title" ref={titleInput} value={title} placeholder={tab === 'To-do' ? 'What needs doing?' : tab === 'Notes' ? 'Give your note a title' : 'What should I remind you about?'}
          onChange={event => setTitle(event.target.value)} required/>
        {tab === 'Reminders' && <><label htmlFor="reminder-date">Date</label>
          <input id="reminder-date" type="date" value={reminderDate} onChange={event => setReminderDate(event.target.value)} required/>
          <div className="reminder-time-fields" role="group" aria-label="Time (24-hour)">
            <TimeNumberPicker name="Hour" count={24} value={reminderHour} onChange={setReminderHour}/>
            <TimeNumberPicker name="Minute" count={60} value={reminderMinute} onChange={setReminderMinute}/>
          </div>
          <label htmlFor="repeat">Reminder type</label>
          <select id="repeat" value={repeat} onChange={event => setRepeat(event.target.value)}>
            <option value="">One-time</option><option value="temporary">Temporary · remove when done</option><option value="daily">Daily</option><option value="weekly">Weekly</option>
          </select></>}
        {tab === 'Notes' && <><label htmlFor="body">Note text</label>
          <textarea id="body" rows={4} value={body} onChange={event => setBody(event.target.value)} required/></>}
        <button className="primary"><Plus size={16}/> {tab === 'Notes' ? 'Save note' : tab === 'To-do' ? 'Add task' : 'Add reminder'}</button>
      </form>
      {status && <p className="status" role="status">{status}</p>}
      {tab === 'Notes' && <input className="note-filter" aria-label="Find notes" placeholder="Find notes" value={query} onChange={event => setQuery(event.target.value)}/>}
      <ul className="items">
        {(tab === 'To-do' ? data.tasks : tab === 'Notes' ? data.notes.filter(item => `${item.title} ${item.body}`.toLowerCase().includes(query.toLowerCase())) :
          [...data.reminders].sort((a, b) => new Date(a.snoozedUntil || a.due) - new Date(b.snoozedUntil || b.due))).map(item =>
          <li key={item.id}>
            {tab === 'To-do' ? <label className={item.done ? 'completed' : ''}>
              <input type="checkbox" checked={item.done} onChange={event => {
                update('tasks', item.id, { done: event.target.checked })
                if (event.target.checked) animate('Celebrate', true)
              }}/>
              {item.title}
            </label> : tab === 'Notes' ? <div className="note"><strong>{item.title}</strong><p>{item.body}</p>
              <button className="edit" onClick={() => {
                setEditing(item.id)
                setTitle(item.title)
                setBody(item.body)
                titleInput.current?.focus()
              }}>Edit</button></div> :
              <div><strong>{item.title}</strong><small>{dateLabel(item.snoozedUntil || item.due)} {item.repeat && ` · ${item.repeat}`} {item.delivered && <Check size={14} aria-label="Dismissed"/>}</small></div>}
            <button className="icon delete" aria-label={`Delete ${item.title}`} onClick={() => {
              remove(tab === 'To-do' ? 'tasks' : tab === 'Notes' ? 'notes' : 'reminders', item.id)
              if (editing === item.id) { setEditing(null); setTitle(''); setBody('') }
            }}><Trash2 size={16}/></button>
          </li>)}
      </ul>
      {(tab === 'To-do' ? !data.tasks.length : tab === 'Notes' ? !data.notes.length : !data.reminders.length) && <p className="empty">No {tab === 'To-do' ? 'tasks' : tab.toLowerCase()} yet.</p>}
    </section>}
    {showMediaDock && <aside className="media-dock" aria-label="Now playing">
      {youtube ? <YouTubeMusicPlayer key={youtube.requestId} source={youtube} onUpdate={music.youtubeUpdate}
        onMinimize={music.minimizeYouTube} onRestore={music.restoreYouTube} onClose={music.closeEmbed}
        onAudioOnly={audioVersion ? () => music.startAudioOnly(audioVersion) : undefined}
        onPrevious={() => void music.skip(-1)} onNext={() => void music.skip(1)}/>
        : <MusicProviderPlayer source={music.embed} onClose={music.closeEmbed}/>}
    </aside>}
  </main>
}

createRoot(document.getElementById('root')).render(<App />)
