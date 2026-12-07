# Desktop Companion

Double-click **Launch.cmd** from Windows File Explorer. The app starts as a compact overlay. The kitten and glass chat controls float over the desktop. Use **Full panel** to access tasks, reminders, notes, and tools, or **Quick chat** to return to the overlay. The pin button controls **Stay on top**.

Click **Resize** to choose a popup size, or drag it to resize. With the button focused, use the arrow keys to resize or press Home to reset.

The default knight kitten uses the original front view you supplied, with subtle body and fur motion. The crossed-swords button in Quick chat plays the **Sword down** emote. In the full panel, open **Themes** to choose a character or see future unlock slots. The kitten-face cursor appears inside the desktop popup.

## Use the companion

- **Chat** accepts regular conversation with a local model and runs supported actions directly. To schedule a reminder, ask naturally or answer its follow-up question if a time or title is missing. Put requests on separate lines with Shift+Enter to run them in order.
- **Voice** uses the microphone button for dictation and the speaker button to read the latest reply. Windows dictation requires an installed speech recognition language and microphone access.
- **To-do** stores tasks with completion and deletion controls.
- **Reminders** supports one-time, daily, and weekly schedules. An alert can be marked done, snoozed for ten minutes, or followed up in one hour. Keep the app running for live reminders. Overdue alerts appear when you reopen it. Windows notification delivery depends on your notification settings.
- **Notes** saves, edits, filters, and retrieves local notes.
- **Music** streams playable Audius matches and accepts Audius track links. YouTube and Spotify links open in your browser. Add the artist to narrow a title search. The results list lets you pick a match and add or remove it from the selected playlist. Use **Offline library** to drop in your own files. **Now playing** shows available cover art and track details.
- The **Music** sidebar lists all saved playlists. Click **+** next to **Playlists** to create another one. **Autoplay** advances through the queue when a song ends. **Shuffle** randomizes upcoming playlist tracks without repeating a song in the same pass.
- **Tools** manages saved preferences, optional read-aloud, web and translation shortcuts, and Windows shortcuts. **Open file** uses a picker for supported documents and images. Application shortcuts include Notepad, Calculator, and Explorer.

## Chat examples

```text
add task Review my notes
list tasks
Remind me tomorrow at 9 AM to call Mom
Set a reminder to drink water in 20 minutes
Remind me to stretch every day at 6 PM
Show my reminders
Move the reminder for call Mom to Friday at noon
Cancel reminder for call Mom
Check off task Review my notes
save note Ideas: Draft three layouts
read note Ideas
Find notes about layouts
Plan my day tomorrow
Delete note Ideas
remember working hours: 9 AM–5 PM
show memory
translate to Hindi: Good morning
search the web for local art workshops
research the history of watercolour
open calculator
play a song by name
pause music
resume music
next track
```

Web search creates a link to Google results. Research retrieves Wikipedia excerpts and source links. These features need an internet connection.

## Enable local AI and translation

Install and run [Ollama](https://ollama.com/) on Windows. Install a model in Ollama, then open **Tools → Test Ollama connection** to discover installed model names. Choose or enter one in **Ollama model**. The desktop app uses Ollama at `127.0.0.1:11434`. Saved preferences and recent chat are included as context for open-ended replies. Translation sends the requested text and target language to the configured local model. Built-in commands work without Ollama.

## Development and personalization

From the `react-app` folder, run `npm ci` and `npm run dev` for the browser preview. Run `npm run build` after source or character changes, then reopen **Launch.cmd**. Browser and desktop data stores are separate. The browser preview supports local features and web research. Local AI, desktop shortcuts, native notifications, and pinning use the desktop app.

Run `npm test` from `react-app` to check local briefing, note search, and reminder routing. Notes, tasks, reminders, and preferences use the existing local app store. Chat asks for confirmation before deleting a note. Live reminders require the app to be running. Overdue reminders appear when the app reopens.

Edit `character.json` to update the avatar name, greeting, help text, and personality. The original turnaround is in `react-app/assets`. Desktop reactions respect reduced-motion settings.
