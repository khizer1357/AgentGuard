import { lazy, Suspense, useEffect, useState } from 'react'
import './Landing.css'

const Dashboard = lazy(() => import('./App'))
const repo = 'https://github.com/khizer1357/AgentGuard'

function Example() {
  const [failed, setFailed] = useState(false)
  const expected = failed ? 'Buy milk' : 'Buy groceries'
  return (
    <section className="lp-example" aria-label="Sample browser test">
      <div className="lp-bar">
        <span>Sample test</span>
        <div className="lp-switch" role="group" aria-label="Example outcome">
          <button aria-pressed={!failed} onClick={() => setFailed(false)}>Pass</button>
          <button aria-pressed={failed} onClick={() => setFailed(true)}>Fail</button>
        </div>
      </div>
      <div className="lp-report" aria-live="polite">
        <h2>Create a task</h2>
        <p>demo.playwright.dev/todomvc/</p>
        <ol>
          {['Fill input', 'Press key', 'Verify text'].map((action, index) => {
            const missed = failed && index === 2
            return (
              <li key={action} className={missed ? 'lp-miss' : ''}>
                <span className="lp-mark" aria-label={missed ? 'Failed' : 'Passed'} role="img">
                  {missed ? '×' : '✓'}
                </span>
                <span>{action}</span>
                <code>{['Buy groceries', 'Enter', expected][index]}</code>
              </li>
            )
          })}
        </ol>
        <div className={failed ? 'lp-outcome lp-miss' : 'lp-outcome'}>
          <strong>{failed ? '2 of 3 steps passed' : 'All 3 steps passed'}</strong>
          <p>{failed ? 'Expected “Buy milk”. The list shows “Buy groceries”.' :
            '“Buy groceries” appeared in the list after pressing Enter.'}</p>
        </div>
      </div>
    </section>
  )
}

const tools = [
  ['api', 'API testing', 'Check status codes, response times and JSON values against your expectations.', 'm8 6-6 6 6 6m8-12 6 6-6 6m-3-15-2 18'],
  ['browser', 'Browser testing', 'Start with a template, build steps by hand or review a draft from Gemini.', 'M3 4h18v16H3zM3 9h18M6 6.5h1m2 0h1'],
  ['llm', 'AI response checks', 'Paste a JSON response and verify required fields, data types and exact values.', 'M12 3q1 8 9 9-8 1-9 9-1-8-9-9 8-1 9-9ZM4 2v4M2 4h4']
] as const

function Landing() {
  return (
    <div className="lp">
      <header>
        <a className="lp-brand" href="#home"><img src="/agentguard.svg" alt="" width="33" height="33"/>AgentGuard</a>
        <nav aria-label="Main">
          <a href="#guide">Quick Start</a>
          <a href="#about">About</a>
          <a href={repo} target="_blank" rel="noopener noreferrer">GitHub ↗</a>
        </nav>
      </header>
      <main>
        <div className="lp-hero">
          <div className="lp-copy">
            <div className="lp-label">Automated software testing</div>
            <h1>Catch regressions<br/><span>before you ship.</span></h1>
            <p>Turn a plain English description into a browser test. Review the steps, run them on an approved site and see exactly where a check failed.</p>
            <div className="lp-actions">
              <a href="#overview" target="_blank" rel="noopener noreferrer">Launch Dashboard <span aria-hidden="true">→</span></a>
              <a href="#guide">Try the demo</a>
            </div>
          </div>
          <Example />
        </div>
        <section aria-label="Testing tools" className="lp-tools">
          {tools.map(([id, title, text, path]) => (
            <a href={'#' + id} key={id}>
              <svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24"
                fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"
                strokeLinejoin="round"><path d={path}/></svg>
              <h2>{title}<span aria-hidden="true">↗</span></h2>
              <p>{text}</p>
            </a>
          ))}
        </section>
      </main>
      <footer>
        <a href="#about">Built by Khizer Rizwan</a>
        <a href={repo + '/issues'} target="_blank" rel="noopener noreferrer">Report an issue ↗</a>
      </footer>
    </div>
  )
}

function isHome() {
  return !window.location.hash || window.location.hash === '#home'
}

export default function Site() {
  const [home, setHome] = useState(isHome)
  const [visited, setVisited] = useState(() => !isHome())
  useEffect(() => {
    function changePage() {
      const landing = isHome()
      setHome(landing)
      if (!landing) setVisited(true)
    }
    window.addEventListener('hashchange', changePage)
    return () => window.removeEventListener('hashchange', changePage)
  }, [])
  useEffect(() => {
    if (home) {
      document.title = 'AgentGuard | Automated software testing'
      window.scrollTo(0, 0)
    }
  }, [home])
  return (
    <>
      {home && <Landing />}
      {visited && <div hidden={home}>
        <Suspense fallback={<p className="lp-loading" role="status">Loading dashboard…</p>}>
          <Dashboard />
        </Suspense>
      </div>}
    </>
  )
}
