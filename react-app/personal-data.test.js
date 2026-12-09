import assert from 'node:assert/strict'
import test from 'node:test'
import { dailyBriefing, searchNotes } from './personal-data.js'
import { plan } from './engine.js'
import { isReminderTimeFollowUp, reminderDetails } from './chat-reminders.js'
import { confirmedRelease, musicLink, rankMusic, youtubeSong } from './music-search.js'
import { playlistOrder } from './music-queue.js'
import { chatBlocks } from './chat-code.js'

test('chat code blocks preserve indentation and keep prose outside the copyable text', () => {
  const tick = '`'.repeat(3)
  assert.deepEqual(chatBlocks(`Corrected code:\n${tick}java\r\nclass Crc {\r\n    int bit;\r\n}\r\n${tick}\nDone.`), [
    { text: 'Corrected code:\n' },
    { language: 'java', code: 'class Crc {\r\n    int bit;\r\n}\r\n' },
    { text: 'Done.' }
  ])
  assert.equal(chatBlocks('Here is the fix:\nclass Crc {\n    int bit;\n}\nCompile it.')[1].code, 'class Crc {\n    int bit;\n}')
})

test('briefing filters by the local day and lists only open tasks', () => {
  const now = new Date(2026, 11, 3, 12)
  const reminders = [
    { title: 'On Thursday', due: new Date(2026, 11, 3, 15).toISOString() },
    { title: 'On Friday', due: new Date(2026, 11, 4, 9).toISOString() },
    { title: 'Already done', due: new Date(2026, 11, 3, 9).toISOString(), delivered: true }
  ]
  const tasks = [{ title: 'Review the brief' }, { title: 'Old task', done: true }]
  const today = dailyBriefing({ reminders, tasks }, now)
  assert.match(today, /On Thursday/)
  assert.match(today, /Review the brief/)
  assert.doesNotMatch(today, /On Friday|Already done|Old task/)
  assert.match(dailyBriefing({ reminders, tasks }, now, true), /On Friday/)
})

test('music search prefers an exact title and artist over covers', () => {
  const ranked = rankMusic([
    { title: 'Midnight Garden (Cover)', artist: 'Other Artist' },
    { title: 'Midnight Garden', artist: 'Élan' }
  ], 'Midnight Garden Elan')
  assert.equal(ranked[0].track.artist, 'Élan')
  assert.equal(ranked[0].confidence, true)
  assert.equal(ranked[1].confidence, false)
  assert.equal(musicLink('https://youtu.be/example').provider, 'YouTube')
  assert.equal(musicLink('https://audius.co.evil.example/a/b'), null)
})

test('music matching keeps artist typos, unofficial uploads, and requested versions distinct', () => {
  const originals = [
    { title: 'Haseen (Remix)', artist: 'Talwiinder' },
    { title: 'Haseen', artist: 'Talwiinder, NDS & Rippy Grewal' },
    { title: 'Haseen', artist: 'Different uploader' }
  ]
  const plain = rankMusic(originals, 'Haseen by Talwinder')
  assert.equal(plain[0].track, originals[1])
  assert.deepEqual(plain.filter(item => item.confidence).map(item => item.track), [originals[1]])
  assert.equal(rankMusic(originals, 'Haseen (Remix) by Talwiinder')[0].track, originals[0])
})

test('music links distinguish exact provider tracks from direct public audio URLs', () => {
  const id = '4uLU6hMCjMI75M1A2tKUQC'
  assert.equal(musicLink(`https://open.spotify.com/intl-en/track/${id}?si=example`).trackId, id)
  assert.equal(musicLink('https://music.apple.com/in/album/name/12?i=34').trackId, '34')
  assert.equal(musicLink('https://soundcloud.com/artist/song').isTrack, true)
  assert.equal(musicLink('https://soundcloud.com/artist/sets/album').isTrack, false)
  assert.equal(musicLink('https://audio.example.com/Direct%20Song.mp3?signature=value').title, 'Direct Song')
  assert.equal(musicLink('https://127.0.0.1/audio.mp3'), null)
  assert.equal(musicLink('https://localhost/audio.mp3'), null)
})

test('the Superstar video keeps its original ID and release matching recognizes featured credits', () => {
  const video = musicLink('https://youtu.be/FWuEGWeTRu8?si=tytJEAJfVaTcM9z8')
  assert.equal(video.videoId, 'FWuEGWeTRu8')
  const original = { title: 'Superstar (feat. Jaskaran & Rita Kim)', artist: 'dox' }
  const cover = { title: 'Superstar (feat. Jaskaran)', artist: 'Another artist' }
  assert.equal(confirmedRelease([cover, original], { title: 'Superstar', artist: 'dox, JASKARAN & Rita Kim' }), original)
})

test('playlist shuffle preserves a chosen first track without duplicates', () => {
  const tracks = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
  assert.deepEqual(playlistOrder(tracks, null, false), tracks)
  const shuffled = playlistOrder(tracks, tracks[1], true, () => 0)
  assert.deepEqual(shuffled.map(track => track.id), ['b', 'c', 'a'])
  assert.deepEqual(tracks.map(track => track.id), ['a', 'b', 'c'])
})

test('chat recognizes conversational music requests without the language model', () => {
  for (const request of ['Could you play me Haseen by Talwinder please?', 'Put on the song called Haseen', 'I want to listen to Haseen']) {
    assert.equal(plan(request)[0].tool, 'musicPlay')
    assert.match(plan(request)[0].args[0], /^Haseen(?: by Talwinder)?$/)
  }
  assert.deepEqual(plan('Play any song')[0], { tool: 'musicPlay', args: ['any song'] })
})

test('pasted source is sent once while separate chat commands remain separate', () => {
  const java = 'import java.io.*;\nclass Crc {\n  public static void main(String[] args) {}\n}\nExplain this.'
  assert.deepEqual(plan(java), [{ tool: 'chat', args: [java] }])
  const prose = 'Can you explain CRC?\n\nI am trying to understand the remainder.'
  assert.deepEqual(plan(prose), [{ tool: 'chat', args: [prose] }])
  assert.deepEqual(plan('list tasks\nlist reminders').map(intent => intent.tool), ['tasks', 'reminders'])
})

test('YouTube watch, short, and mobile music links resolve to the same embeddable video', () => {
  const id = 'M7lc1UVf-VE'
  for (const url of [
    `https://www.youtube.com/watch?v=${id}&list=example`,
    `https://youtu.be/${id}?si=example`,
    `https://www.youtube.com/shorts/${id}`,
    `https://music.youtube.com/watch?v=${id}`
  ]) assert.equal(musicLink(url).videoId, id)
  assert.equal(musicLink('https://www.youtube.com/playlist?list=example').videoId, null)
  assert.equal(musicLink(`https://www.youtube.com.example.com/watch?v=${id}`), null)
})

test('YouTube audio lookup accepts artist-first and title-first video titles', () => {
  assert.deepEqual(youtubeSong({ title: 'Artist — Track - Part 2 (Official Video)', artist: 'Artist - Topic' }),
    { title: 'Track - Part 2', artist: 'Artist' })
  assert.deepEqual(youtubeSong({ title: 'Superstar - dox, JASKARAN', artist: 'oheydox' }),
    { title: 'Superstar', artist: 'dox, JASKARAN' })
  assert.deepEqual(youtubeSong({ title: 'Track', artist: 'Artist - Topic' }), { title: 'Track', artist: 'Artist' })
})

test('note search matches title and body and returns stored originals', () => {
  const note = { id: 'one', title: 'Project plans', body: 'Use PostgreSQL for the vault.' }
  assert.deepEqual(searchNotes([note], 'project PostgreSQL'), [note])
  assert.deepEqual(searchNotes([note], 'unrelated'), [])
})

test('chat resolves reminder edits locally and routes new productivity requests', () => {
  assert.equal(plan('Plan my day tomorrow')[0].tool, 'briefing')
  assert.equal(plan('Find the note where I discussed PostgreSQL')[0].tool, 'searchNotes')
  const edit = plan('change the above reminder to for 3 dec and time is 4:54')[0]
  assert.equal(edit.tool, 'rescheduleLatest')
  assert.equal(reminderDetails(edit.args[0], new Date(2026, 11, 3, 4, 45), { title: 'Test' }).due, '2026-12-03T04:54')
})

test('short reminder corrections keep the title and schedule to the second', () => {
  const now = new Date(2026, 11, 7, 9, 0, 37)
  const scheduledAt = now.getTime() - 20_000
  const previous = { title: 'Eggs', scheduledAt }
  const latest = plan('Make it 60 seconds instead')[0]
  assert.equal(latest.tool, 'rescheduleLatest')
  assert.equal(reminderDetails(latest.args[0], now, previous).absolute.getTime(), now.getTime() + 60_000)
  const named = plan('Move the reminder for Eggs in 60 seconds')[0]
  assert.deepEqual(named, { tool: 'reschedule', args: ['Eggs', 'in 60 seconds'] })
  const followUp = '60 seconds after I last set it'
  assert.equal(isReminderTimeFollowUp(followUp), true)
  const detail = reminderDetails(followUp, now, previous)
  assert.equal(detail.title, 'Eggs')
  assert.equal(detail.absolute.getTime(), scheduledAt + 60_000)
  assert.equal(reminderDetails(followUp, now, { title: 'Eggs' }).missingAnchor, true)
})

test('temporary reminders keep their type through follow-up questions and edits', () => {
  const request = plan('Set a temporary reminder for Eggs')[0]
  assert.equal(request.tool, 'naturalReminder')
  const initial = reminderDetails(request.args[0])
  assert.equal(initial.title, 'Eggs')
  const timed = reminderDetails('in 5 minutes', new Date(), initial)
  assert.equal(timed.temporary, true)
  assert.equal(timed.repeat, '')
  assert.equal(plan('complete reminder Eggs')[0].tool, 'finishReminder')
  assert.equal(plan('dismiss reminder Eggs')[0].tool, 'dismissReminder')
})
