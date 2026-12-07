const { contextBridge, ipcRenderer, webUtils } = require('electron')

contextBridge.exposeInMainWorld('companion', {
  setPinned: pinned => ipcRenderer.invoke('companion:set-pinned', pinned),
  discordActivity: (id, track) => ipcRenderer.invoke('companion:discord-activity', id, track),
  discordStatus: () => ipcRenderer.invoke('companion:discord-status'),
  discordSetup: () => ipcRenderer.invoke('companion:discord-setup'),
  gmailStatus: () => ipcRenderer.invoke('companion:gmail-status'),
  gmailSetup: () => ipcRenderer.invoke('companion:gmail-setup'),
  gmailConnect: () => ipcRenderer.invoke('companion:gmail-connect'),
  gmailSync: model => ipcRenderer.invoke('companion:gmail-sync', model),
  gmailDisconnect: () => ipcRenderer.invoke('companion:gmail-disconnect'),
  setSystemCursor: character => ipcRenderer.invoke('companion:system-cursor', character),
  setCompact: compact => ipcRenderer.invoke('companion:set-compact', compact),
  setFullscreen: fullscreen => ipcRenderer.invoke('companion:set-fullscreen', fullscreen),
  quickResize: (phase, dx, dy) => ipcRenderer.invoke('companion:quick-resize', phase, dx, dy),
  minimize: () => ipcRenderer.invoke('companion:minimize'),
  copyCode: text => ipcRenderer.invoke('companion:copy-code', text),
  close: () => ipcRenderer.invoke('companion:close'),
  onPauseOnHide: callback => {
    const listener = () => callback()
    ipcRenderer.on('companion:pause-on-hide', listener)
    return () => ipcRenderer.removeListener('companion:pause-on-hide', listener)
  },
  onMinimizeVideo: callback => {
    const listener = () => callback()
    ipcRenderer.on('companion:minimize-video', listener)
    return () => ipcRenderer.removeListener('companion:minimize-video', listener)
  },
  notify: (title, voice) => ipcRenderer.invoke('companion:notify', title, voice),
  dictate: () => ipcRenderer.invoke('companion:dictate'),
  speak: (text, voice) => ipcRenderer.invoke('companion:speak', text, voice),
  voices: () => ipcRenderer.invoke('companion:voices'),
  openFile: () => ipcRenderer.invoke('companion:open-file'),
  openApp: name => ipcRenderer.invoke('companion:open-app', name),
  openWeb: url => ipcRenderer.invoke('companion:open-web', url),
  ollamaStatus: () => ipcRenderer.invoke('companion:ollama-status'),
  ollamaPerformance: () => ipcRenderer.invoke('companion:ollama-performance'),
  ollamaCheck: model => ipcRenderer.invoke('companion:ollama-check', model),
  pickMusic: () => ipcRenderer.invoke('companion:music-pick'),
  dropMusic: files => ipcRenderer.invoke('companion:music-drop', files.slice(0, 100).map(file => webUtils.getPathForFile(file))),
  searchMusic: (query, discover) => ipcRenderer.invoke('companion:music-search', query, discover),
  musicReference: (query, lookup) => ipcRenderer.invoke('companion:music-reference', query, lookup),
  musicDetails: url => ipcRenderer.invoke('companion:music-details', url),
  downloadMusic: id => ipcRenderer.invoke('companion:music-download', id),
  youtubeDetails: id => ipcRenderer.invoke('companion:youtube-details', id),
  openMusicLink: url => ipcRenderer.invoke('companion:music-external', url),
  openMusicProviderWindow: url => ipcRenderer.invoke('companion:music-provider-window', url),
  closeMusicProviderWindow: () => ipcRenderer.invoke('companion:music-close-provider'),
  model: (model, messages, coding) => ipcRenderer.invoke('companion:model', model, messages, coding)
})
