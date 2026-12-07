import React, { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { chatBlocks } from './chat-code.js'

function CodeBlock({ code, language }) {
  const [status, setStatus] = useState('')
  async function copy() {
    try {
      if (window.companion?.copyCode) await window.companion.copyCode(code)
      else await navigator.clipboard.writeText(code)
      setStatus('Copied')
    } catch { setStatus('Copy failed') }
  }

  return <div className="chat-code">
    <div className="chat-code-header">
      <span>{language}</span>
      <button type="button" onClick={copy} aria-label={status || 'Copy code'}>
        {status === 'Copied' ? <Check size={13}/> : <Copy size={13}/>}
        {status || 'Copy'}
      </button>
    </div>
    <pre tabIndex={0} aria-label={`${language} code`}><code>{code}</code></pre>
  </div>
}

export default function ChatMessageContent({ text }) {
  return chatBlocks(text).map((block, index) => block.code === undefined
    ? <React.Fragment key={index}>{block.text}</React.Fragment>
    : <CodeBlock key={index} {...block}/>)
}
