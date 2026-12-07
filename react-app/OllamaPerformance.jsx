import React, { useEffect, useState } from 'react'
import { Activity } from 'lucide-react'

const available = value => Number.isFinite(value) && value >= 0
const bytes = value => available(value) ? `${(value / 1024 ** 3).toFixed(2)} GiB` : 'Unavailable'
const percent = value => available(value) ? `${value}%` : 'Unavailable'
const seconds = value => available(value) ? `${(value / 1e9).toFixed(2)} s` : 'Unavailable'

function Stats({ rows }) {
  return <dl className="ollama-stats">
    {rows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value ?? 'Unavailable'}</dd></div>)}
  </dl>
}

export default function OllamaPerformance({ model }) {
  const [open, setOpen] = useState(false)
  const [sample, setSample] = useState(null)
  const [check, setCheck] = useState(null)
  const [checking, setChecking] = useState(false)
  const [checkError, setCheckError] = useState('')

  useEffect(() => {
    if (!open || !window.companion?.ollamaPerformance) return
    let canceled = false
    let timer
    async function sampleNext() {
      try {
        const result = await window.companion.ollamaPerformance()
        if (!canceled) setSample(result)
      } catch { if (!canceled) setSample({ error: 'Could not read Ollama performance.' }) }
      if (!canceled) timer = setTimeout(sampleNext, 4500)
    }
    void sampleNext()
    return () => { canceled = true; clearTimeout(timer) }
  }, [open])

  async function runCheck() {
    setChecking(true)
    setCheckError('')
    setCheck(null)
    try { setCheck(await window.companion.ollamaCheck(model.trim())) }
    catch (error) { setCheckError(error.message.replace(/^Error invoking remote method '[^']+': Error: /, '')) }
    finally { setChecking(false) }
  }

  if (!window.companion?.ollamaPerformance) return null
  const reply = sample?.lastChat
  const rate = available(reply?.tokens) && reply?.evaluate > 0 ? `${(reply.tokens * 1e9 / reply.evaluate).toFixed(1)} tokens/s` : 'Unavailable'
  return <details className="ollama-performance" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary><Activity size={16}/> Ollama performance</summary>
    {open && <>
      {!sample && <p role="status">Reading performance…</p>}
      {sample && <>
        <p className="status">{sample.models ? (sample.active ? 'Companion request in progress' : 'No companion request in progress') : sample.error}</p>
        <Stats rows={[
          ['Ollama GPU · busiest engine', percent(sample.hardware?.gpu)],
          ['Ollama CPU', percent(sample.hardware?.cpu)],
          ['Ollama process RAM', bytes(sample.hardware?.ram)],
          ['System RAM available', sample.memory ? `${bytes(sample.memory.available)} / ${bytes(sample.memory.total)}` : null]
        ]}/>
        <h3>Loaded models</h3>
        {sample.models?.length === 0 && <p>No model is loaded.</p>}
        {(sample.models || []).map(item => <div className="ollama-model-stat" key={item.name}>
          <strong>{item.name}</strong>
          <Stats rows={[
            ['Model memory', bytes(item.size)], ['Model VRAM', bytes(item.vram)],
            ['Context', item.context], ['Quantization', item.quantization],
            ['Parameters', item.parameters],
            ['Scheduled unload', item.expires && Number.isFinite(Date.parse(item.expires)) ? new Date(item.expires).toLocaleTimeString() : null]
          ]}/>
        </div>)}
        <h3>Last chat reply</h3>
        {reply ? <Stats rows={[
          ['Model', reply.model], ['Generation speed', rate], ['Total time', seconds(reply.total)],
          ['Model load', seconds(reply.load)], ['Prompt processing', seconds(reply.prompt)],
          ['Prompt / output tokens', available(reply.promptTokens) && available(reply.tokens) ? `${reply.promptTokens} / ${reply.tokens}` : null],
          ['Finish reason', reply.reason]
        ]}/> : <p>Send a chat message to record reply timings.</p>}
      </>}
      <h3>Known-answer check</h3>
      <p>Three fixed questions to spot basic mistakes. This is a small sample of model behavior.</p>
      <button type="button" className="primary" disabled={checking || Boolean(sample?.active)} onClick={runCheck}>
        {checking ? 'Checking model…' : 'Run check'}
      </button>
      {checkError && <p role="alert">{checkError}</p>}
      {check && <div role="status">
        <strong>{check.model} · {check.checks.filter(item => item.passed).length}/{check.checks.length} passed</strong>
        <ul>{check.checks.map(item => <li key={item.id}>{item.label} · {item.passed ? 'Passed' : `Expected ${item.expected}, got ${item.answer || 'no answer'}`}</li>)}</ul>
      </div>}
    </>}
  </details>
}
