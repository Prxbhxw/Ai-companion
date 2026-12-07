export function chatBlocks(text) {
  const blocks = []
  const fence = /^[ \t]{0,3}(`{3,}|~{3,})[ \t]*([\w+#.-]*)[^\r\n]*\r?\n/gm
  let end = 0
  for (let opening; (opening = fence.exec(text));) {
    const delimiter = opening[1]
    const closing = new RegExp(`^[ \\t]{0,3}${delimiter[0]}{${delimiter.length},}[ \\t]*(?:\\r?\\n|$)`, 'gm')
    closing.lastIndex = fence.lastIndex
    const close = closing.exec(text)
    if (opening.index > end) blocks.push({ text: text.slice(end, opening.index) })
    blocks.push({ language: opening[2] || 'Code', code: text.slice(fence.lastIndex, close?.index ?? text.length),
      ...(!close ? { incomplete: true } : {}) })
    fence.lastIndex = end = close ? closing.lastIndex : text.length
  }
  if (!blocks.length) {
    const java = /^(?:import\s+[\w.]+\*?;|(?:public\s+)?class\s+\w+\s*(?:\{|$))/m.exec(text)
    const lastBrace = text.lastIndexOf('}')
    if (java && lastBrace > java.index && /\b(?:class|interface)\s+\w+/.test(text.slice(java.index, lastBrace))) {
      return [{ text: text.slice(0, java.index) }, { language: 'java', code: text.slice(java.index, lastBrace + 1) },
        { text: text.slice(lastBrace + 1) }].filter(block => block.code || block.text.trim())
    }
  }
  if (end < text.length) blocks.push({ text: text.slice(end) })
  return blocks
}
