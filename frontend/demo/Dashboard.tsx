import { useEffect, useState } from 'react'
import Checks from './PreviewChecks'
import Evaluation from './PreviewEvaluation'
import './App.css'
import './Workspace.css'
import './Preview.css'

const pages = {
  overview: 'Overview', browser: 'Browser Testing', api: 'API Testing',
  llm: 'AI Evaluation', guide: 'Quick Start', about: 'About AgentGuard'
}
type Page = keyof typeof pages
const paths = {
  overview: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  browser: 'M3 4h18v16H3zM3 9h18M6 6.5h1m2 0h1',
  api: 'm8 6-6 6 6 6m8-12 6 6-6 6m-3-15-2 18',
  llm: 'M12 3q1 8 9 9-8 1-9 9-1-8-9-9 8-1 9-9ZM4 2v4M2 4h4',
  guide: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  about: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5m0-9v.5'
}
const engines = ['browser', 'api', 'llm'] as const
type Engine = typeof engines[number]
const tasks = {
  browser: 'Create a task in Chromium and check that it appears in the list.',
  api: 'Check the status, response time and ID of a sample post.',
  llm: 'Check a JSON response against the field rules you choose.'
}
type Run = { engine: Engine; passed: boolean; time: string }
const examples: Run[] = [
  { engine: 'browser', passed: true, time: '10:18 AM' },
  { engine: 'api', passed: true, time: '10:17 AM' },
  { engine: 'llm', passed: false, time: '10:16 AM' },
  { engine: 'browser', passed: true, time: '10:15 AM' },
  { engine: 'llm', passed: true, time: '10:14 AM' },
  { engine: 'api', passed: true, time: '10:13 AM' }
]
function Icon({id}: {id: Page}) {
  return <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"
    strokeLinejoin="round"><path d={paths[id]}/></svg>
}

function route(): Page {
  const key = window.location.hash.slice(1)
  return Object.prototype.hasOwnProperty.call(pages, key) ? key as Page : 'overview'
}

function Overview({runs}: {runs: Run[]}) {
  const [sample, setSample] = useState(false)
  const showingExample = sample || !runs.length
  const rows = showingExample ? examples : runs
  const passed = rows.filter(r => r.passed).length
  const values = [rows.length, passed, rows.length - passed, (100 * passed / rows.length).toFixed(1) + '%']
  return <>
    <div className="ag-row pv-heading"><h2>Start a test</h2><a href="#guide">Quick Start →</a></div>
    <div className="engine-grid">{engines.map(id =>
      <a key={id} className="engine-card ag-engine" href={'#' + id}>
        <h3><Icon id={id}/>{pages[id]}<span>→</span></h3><p>{tasks[id]}</p>
      </a>)}</div>
    <section className="pv-summary" aria-label="Run statistics">
      <div className="ag-row"><h2>{showingExample ? 'Sample results' : 'Your results'}</h2>
        {runs.length > 0 && <button className="add-step-button" onClick={() => setSample(!sample)}>
          {sample ? 'Show my results' : 'See sample results'}</button>}
      </div>
      <p className="pv-note">{showingExample ? 'Illustrative data only. Run a test to see your own results here.' :
        'Up to 50 recent runs in this tab. Refreshing clears these results.'}</p>
      <div className="metrics-grid">{['Total runs','Passed','Failed','Pass rate'].map((label, i) =>
        <div key={label} className="metric-card"><p>{label}</p><h2 className={['','success','danger',''][i]}>{values[i]}</h2></div>)}</div>
      <div className="table-container">
        <table aria-label={showingExample ? 'Sample runs' : 'Runs in this tab'}>
          <thead><tr><th>Test</th><th>Result</th><th>Time</th></tr></thead>
          <tbody>{rows.map((r,i) => <tr key={i}><td>{pages[r.engine]}</td>
            <td><span className={r.passed ? 'badge passed' : 'badge failed'}>{r.passed ? 'Passed' : 'Failed'}</span></td>
            <td>{r.time}</td></tr>)}</tbody>
        </table>
      </div>
    </section>
  </>
}

export default function Dashboard() {
  const [page, setPage] = useState(route)
  const [runs, setRuns] = useState<Run[]>([])
  const [ai, setAi] = useState(false)
  useEffect(() => {
    const abort = new AbortController()
    fetch('/api/health', { signal: abort.signal }).then(r => r.json())
      .then(data => setAi(data.mode === 'public-demo' && data.drafts_enabled === true))
      .catch(() => { /* Keep manual testing available. */ })
    function navigate() {
      setPage(route())
      window.scrollTo(0, 0)
      document.title = window.location.hash === '#home' || !window.location.hash
        ? 'AgentGuard | Automated software testing' : pages[route()] + ' | AgentGuard Demo'
    }
    window.addEventListener('hashchange', navigate)
    document.title = pages[route()] + ' | AgentGuard Demo'
    return () => { abort.abort(); window.removeEventListener('hashchange', navigate) }
  }, [])
  function log(engine: Engine, passed: boolean) {
    const time = new Date().toLocaleTimeString()
    setRuns(previous => [{engine, passed, time}, ...previous].slice(0, 50))
  }
  return <div className="ag-shell pv">
    <aside className="ag-sidebar">
      <a className="ag-brand" href="#home"><img src="/agentguard.svg" alt="" width="32"/>AgentGuard</a>
      <nav aria-label="Demo">{(Object.keys(pages) as Page[]).map(id =>
        <a key={id} href={'#' + id} aria-current={page === id ? 'page' : undefined}><Icon id={id}/>{pages[id]}</a>
      )}</nav>
    </aside>
    <main id="ag-main">
      <header className="ag-header ag-row"><div><h1>{pages[page]}</h1>
        <p>Use sample data only. Results clear when you refresh.</p></div>
        <span className="pv-tag">Public demo</span>
      </header>
      {page === 'overview' && <Overview runs={runs}/>}
      {page === 'guide' && <article className="ag-help">
        <h2>Try your first test</h2>
        <ol><li>Open <a href="#browser">Browser Testing</a> and click Run Browser Test. Chromium creates “Buy groceries” in the background.</li>
        <li>Change only the expected text to “Missing task” and run again. Look for the failed text check.</li>
        <li>Return to <a href="#overview">Overview</a> to compare the two results.</li></ol>
        <p>Try <a href="#api">API Testing</a> with post ID 2 to see a failed JSON check, or use <a href="#llm">AI Evaluation</a> to validate a sample response without a model call.</p>
      </article>}
      {page === 'about' && <article className="ag-help">
        <h2>Built by Khizer Rizwan</h2>
        <p>AgentGuard brings browser automation, API tests and structured AI response checks together. The local edition also supports saved suites and performance history.</p>
        <p>The demo limits requests by network address. Failed browser tests may create temporary screenshots. When enabled, Gemini receives draft instructions and a fixed control ID. Keep personal information out of the demo.</p>
        <a href="https://github.com/khizer1357/AgentGuard" target="_blank" rel="noopener noreferrer">View on GitHub ↗</a>
      </article>}
      <div hidden={page !== 'browser'}><Checks browser ai={ai} completed={passed => log('browser', passed)}/></div>
      <div hidden={page !== 'api'}><Checks browser={false} ai={false} completed={passed => log('api', passed)}/></div>
      <div hidden={page !== 'llm'} className="ag-form"><Evaluation onCompleted={passed => log('llm', passed)}/></div>
    </main>
  </div>
}
