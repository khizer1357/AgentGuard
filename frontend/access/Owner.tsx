import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'

// This build has its own entry point. Existing API helpers use root-relative URLs.
const send = window.fetch.bind(window)
window.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input), location.href)
  if (url.origin === location.origin && url.pathname.startsWith('/api/')) {
    url.pathname = '/owner' + url.pathname
    const response = input instanceof Request
      ? await send(new Request(url.href, input), init)
      : await send(url.href, init)
    if (response.status === 401) lock()
    return response
  }
  return send(input, init)
}

function lock() {
  document.body.hidden = true
  window.location.replace('/signin.html')
}

function Owner() {
  const [error, setError] = useState(false)
  useEffect(() => {
    const check = async () => {
      try {
        const response = await send('/owner/session', { cache: 'no-store' })
        if (response.status !== 204) lock()
      } catch { lock() }
    }
    const timer = window.setInterval(check, 30000)
    function sync(event: StorageEvent) {
      if (event.key === 'ag-logout') lock()
    }
    function restore(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload()
    }
    function hide() { document.body.hidden = true }
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', restore)
    window.addEventListener('focus', check)
    window.addEventListener('storage', sync)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', restore)
      window.removeEventListener('focus', check)
      window.removeEventListener('storage', sync)
    }
  }, [])
  async function logout() {
    try {
      const response = await send('/owner/logout', { method: 'POST' })
      if (response.status !== 204 && response.status !== 401) throw new Error()
    } catch {
      setError(true)
      return
    }
    try { localStorage.setItem('ag-logout', String(Date.now())) } catch { /* Storage may be disabled */ }
    lock()
  }
  return <>
    <div className="ag-row" style={{padding:'10px 5%',background:'#132947',color:'#bad4ff'}}>
      <strong>Private workspace</strong>
      {error && <span role="alert">Sign out failed. Check your connection and retry.</span>}
      <div className="ag-row">
        <a style={{color:'inherit'}} href="/#overview" target="_blank" rel="noopener noreferrer">Try Demo ↗</a>
        <button className="add-step-button" onClick={logout}>Sign Out</button>
      </div>
    </div>
    <App/>
  </>
}
createRoot(document.getElementById('root')!).render(<StrictMode><Owner/></StrictMode>)
