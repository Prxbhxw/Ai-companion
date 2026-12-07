import React, { useEffect, useRef, useState } from 'react'
import { Mail, RefreshCw } from 'lucide-react'

export function useGmail(model) {
  const [inbox, setInbox] = useState({ account: '', messages: [], syncedAt: null })
  const [action, setAction] = useState('')
  const [error, setError] = useState('')
  const running = useRef(false)

  async function run(name, work) {
    if (running.current) return
    running.current = true
    setAction(name)
    setError('')
    try { setInbox(await work()) }
    catch (failure) { setError(failure.message.replace(/^Error invoking remote method '[^']+': Error: /, '')) }
    finally {
      running.current = false
      setAction('')
    }
  }

  useEffect(() => {
    if (window.companion?.gmailStatus) void run('Loading Gmail…', window.companion.gmailStatus)
  }, [])

  const sync = () => run('Checking mail…', () => window.companion.gmailSync(model))
  useEffect(() => {
    if (!inbox.account) return
    void sync()
    const timer = setInterval(sync, 120000)
    return () => clearInterval(timer)
  }, [inbox.account, model])

  return { ...inbox, action, error, sync,
    connect: () => run('Waiting for Google sign-in…', window.companion.gmailConnect),
    disconnect: () => run('Disconnecting Gmail…', window.companion.gmailDisconnect) }
}

export default function GmailPanel({ gmail, model, onTools }) {
  const [confirm, setConfirm] = useState(false)
  return <section className="panel gmail-panel" aria-label="Gmail">
    <div className="gmail-header"><Mail size={21}/><h2>Important mail</h2>
      {gmail.account && <button type="button" className="primary" disabled={Boolean(gmail.action)} onClick={gmail.sync}><RefreshCw size={14}/> Check now</button>}
    </div>
    {gmail.action && <p className="status" role="status">{gmail.action}</p>}
    {gmail.error && <p className="status" role="alert">{gmail.error}</p>}
    {!window.companion?.gmailConnect ? <p>Connect Gmail from the desktop app.</p> : !gmail.account ? <>
      <p>Connect Gmail to collect messages Google marks Important and summarize them using your local Ollama model.</p>
      <details className="gmail-setup">
        <summary>Set up Google access</summary>
        <ol>
          <li>In Google Cloud, enable Gmail API and set up the OAuth consent screen.</li>
          <li>If the app is in Testing, add your Gmail address as a test user.</li>
          <li>Create an OAuth client of type Desktop app and download its JSON file.</li>
          <li>Select that file with Connect Gmail and approve read-only access in your browser.</li>
        </ol>
        <button type="button" onClick={() => void window.companion.gmailSetup()}>Open Google Cloud</button>
      </details>
      <button className="primary" type="button" disabled={Boolean(gmail.action)} onClick={gmail.connect}>Connect Gmail</button>
    </> : <>
      <p className="status">{gmail.account} · Checks every two minutes while the companion is open</p>
      {gmail.syncedAt && <p className="status">Last checked {new Date(gmail.syncedAt).toLocaleString()}</p>}
      {!model && <div className="gmail-setup">Choose an Ollama model to generate summaries and action points.
        <button type="button" onClick={onTools}>Open Tools</button></div>}
      {!gmail.messages.length && <p className="empty">No recent Important inbox messages registered yet.</p>}
      <div className="gmail-list">
        {gmail.messages.map(email => <article key={email.id} className="gmail-message">
          <h3>{email.subject}</h3>
          <small>{email.from}{email.date ? ` · ${new Date(email.date).toLocaleString()}` : ''}</small>
          <p>{email.generated ? email.summary : email.snippet || 'No text preview available.'}</p>
          {!email.generated && <small>{model ? 'Summary pending or Ollama unavailable' : 'Gmail preview'}</small>}
          {email.points?.length > 0 && <><h4>Key points</h4><ul>{email.points.map((point, index) => <li key={index}>{point}</li>)}</ul></>}
          {email.actions?.length > 0 && <><h4>Actions and deadlines</h4><ul>{email.actions.map((point, index) => <li key={index}>{point}</li>)}</ul></>}
        </article>)}
      </div>
      {confirm ? <div className="gmail-confirm">
        <p>Revoke Google access and remove the local email summaries?</p>
        <button type="button" onClick={() => setConfirm(false)}>Cancel</button>
        <button type="button" disabled={Boolean(gmail.action)} onClick={async () => { await gmail.disconnect(); setConfirm(false) }}>Confirm disconnect</button>
      </div> : <button type="button" disabled={Boolean(gmail.action)} onClick={() => setConfirm(true)}>Disconnect Gmail</button>}
    </>}
  </section>
}
