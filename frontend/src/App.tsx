import { useEffect, useState } from 'react'
import AiEvaluationForm from './AiEvaluationForm'
import BrowserTestForm from './BrowserTestForm'
import ApiTestForm from './ApiTestForm'
import PerformancePanel from './PerformancePanel'
import SuitePanel from './SuitePanel'
import RunDetails from './RunDetails'
import { getSummary, getRuns } from './api'
import type { TestSummary, TestRun } from './api'
import './App.css'
import './Workspace.css'

const pages = {
  overview: ['Overview', 'See how your tests are performing across all recorded runs.', 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'],
  api: ['API Testing', 'Check the status, response time and data returned by an approved API.', 'm8 6-6 6 6 6m8-12 6 6-6 6m-3-15-2 18'],
  browser: ['Browser Testing', 'Build steps yourself or review a Gemini draft before running it.', 'M3 4h18v16H3zM3 9h18M6 6.5h1m2 0h1'],
  llm: ['AI Evaluation', 'Paste a JSON response to check its fields, types and values against your rules.', 'M12 3q1 8 9 9-8 1-9 9-1-8-9-9 8-1 9-9ZM4 2v4M2 4h4'],
  suites: ['Test Suites', 'Group saved tests and rerun them together. The quality gate shows whether enough tests passed.', 'M2 6V4h7l3 3h10v13H2zM2 10h20'],
  performance: ['Performance & Regressions', 'Compare saved test runs to see what slowed down or started failing.', 'M2 12h5l3-8 4 16 3-8h5'],
  history: ['Test History', 'Select a run number to inspect its results and failure details.', 'M3 11a9 9 0 1 1 2 7M3 4v7h6M12 7v6l4 2'],
  guide: ['Quick Start', 'Try the demo, then change one step to see how a failure looks.', 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14'],
  about: ['About AgentGuard', 'A software testing project by Khizer Rizwan.', 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5m0-9v.5']
} as const
type Page = keyof typeof pages
const engines = ['api', 'browser', 'llm'] as const
const repo = 'https://github.com/khizer1357/AgentGuard'
function currentPage(): Page {
  const name = window.location.hash.slice(1)
  return Object.prototype.hasOwnProperty.call(pages, name) ? name as Page : 'overview'
}
function Icon({ page }: {page: Page}) {
  return <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"
    strokeLinejoin="round"><path d={pages[page][2]} /></svg>
}
function latency(value: number | null) {
  return value == null ? '—' : Math.round(value * 1000) + ' ms'
}
function target(run: TestRun) {
  return run.target_url === 'evaluation://submitted-response' ? 'Submitted AI response' : run.target_url
}

function Help({ about }: {about: boolean}) {
  return <article className="ag-help">
    {about ? <>
      <h2>What does AgentGuard do?</h2>
      <p>AgentGuard helps you check whether a new change broke something that worked before. You can test an API, walk through a website or check the structure of an AI response. Save API and browser tests in a suite to repeat the same checks later.</p>
      <h3>Built by Khizer Rizwan</h3>
      <p>I built AgentGuard to bring test creation, automation and failure analysis into one place. The dashboard uses React and TypeScript. FastAPI runs the checks, Playwright controls Chromium and PostgreSQL stores the results.</p>
      <a href={repo} target="_blank" rel="noopener noreferrer">View the project on GitHub ↗</a>
    </> : <>
      <h2>Run your first browser test</h2>
      <ol>
        <li>Open <a href="#browser">Browser Testing</a>, choose <strong>Todo Demo</strong> and click <strong>Load Template</strong>. This replaces the current steps.</li>
        <li>Review the task name, Enter key and expected text. Click <strong>Run Browser Test</strong>. The browser runs in the background.</li>
        <li>Change only the expected text to “Missing task” and run again. The final check should fail. Open <a href="#history">Test History</a> and select the run number to investigate.</li>
        <li>Restore the original text. Create a group in <a href="#suites">Test Suites</a>, then use <strong>Save to Suite</strong> in the builder to keep the test.</li>
      </ol>
      <h3>How do I read the results?</h3>
      <p>A regression means a test got worse compared with an earlier run. P95 is the response time that roughly 95% of measurements fall at or below. A dash means no measurement is available.</p>
    </>}
    <h3>What happens to my data?</h3>
    <p>Use sample data only. Saved tests and run details can include text you enter. Failed browser tests may capture screenshots. Only approved HTTPS destinations are supported.</p>
    <p>Generate Draft sends your instructions and page control IDs to Google Gemini. Review the steps before running them. AI Evaluation checks submitted JSON using fixed rules.</p>
    <div className="ag-row"><a href={about ? '#guide' : '#browser'}>{about ? 'Try the quick start' : 'Open browser testing'} →</a>
      <a href={repo + '/issues'} target="_blank" rel="noopener noreferrer">Report an issue ↗</a></div>
  </article>
}

export default function App() {
  const [page, setPage] = useState(currentPage)
  const [summary, setSummary] = useState<TestSummary[]>([])
  const [runs, setRuns] = useState<TestRun[]>([])
  const [revision, setRevision] = useState(0)
  const [selected, select] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [kind, setKind] = useState('all')
  const [offset, setOffset] = useState(0)
  const [older, setOlder] = useState<TestRun[]>([])
  const start = page === 'history' ? offset : 0
  const overview = page === 'overview'
  const history = page === 'history'
  useEffect(() => {
    function updateTitle() {
      const hash = window.location.hash
      document.title = !hash || hash === '#home'
        ? 'AgentGuard | Automated software testing'
        : pages[currentPage()][0] + ' | AgentGuard'
    }
    updateTitle()
    function navigate() {
      updateTitle()
      if (currentPage() !== 'history') setOffset(0)
      setPage(currentPage())
      select(null)
      window.scrollTo(0, 0)
      document.getElementById('ag-main')?.focus()
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])
  useEffect(() => {
    let active = true
    async function load() {
      try {
        const [stats, recent, previous] = await Promise.all([
          getSummary(), getRuns(20), start ? getRuns(20, start) : Promise.resolve([])
        ])
        if (active) {
          setSummary(stats)
          setRuns(recent)
          setOlder(previous)
        }
      } catch {
        if (active) setError('Could not refresh results. Check the backend and try again.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [revision, start])
  function refreshDashboard() {
    setLoading(true)
    setError('')
    setRevision(n => n + 1)
  }
  const total = summary.reduce((n, s) => n + s.total_tests, 0)
  const passed = summary.reduce((n, s) => n + s.passed_tests, 0)
  const failed = summary.reduce((n, s) => n + s.failed_tests, 0)
  const batch = start ? older : runs
  function move(next: number) {
    setOlder([])
    setOffset(next)
    setLoading(true)
    setError('')
  }
  const visible = overview ? runs.slice(0, 5) : batch.filter(run =>
    (kind === 'all' || kind === run.test_type) &&
    (status === 'all' || run.passed === (status === 'passed')) &&
    ('#' + run.id + ' ' + target(run)).toLowerCase().includes(query.trim().toLowerCase()))
  return <div className="ag-shell">
    <a className="ag-skip" href="#ag-main" onClick={e => {
      e.preventDefault()
      document.getElementById('ag-main')?.focus()
    }}>Skip to content</a>
    <aside className="ag-sidebar">
      <a className="ag-brand" href="#home">
        <svg width="32" height="36" viewBox="0 0 32 36" aria-hidden="true">
          <path fill="#538aff" d="M16 1 30 6v11q0 11-14 18Q2 28 2 17V6Z"/>
          <path fill="none" stroke="white" strokeWidth="3" d="m9 17 5 5 9-10"/>
        </svg>AgentGuard
      </a>
      <nav aria-label="Workspace">
        {(Object.keys(pages) as Page[]).map(key =>
          <a key={key} href={'#' + key} aria-current={key === page ? 'page' : undefined}>
            <Icon page={key} />{pages[key][0]}
          </a>)}
      </nav>
    </aside>
    <main id="ag-main" tabIndex={-1}>
      <header className="ag-row ag-header">
        <div><h1>{pages[page][0]}</h1><p>{pages[page][1]}</p></div>
        {(overview || history || page === 'suites' || page === 'performance' || error) &&
          <button className="add-step-button" disabled={loading} onClick={refreshDashboard}>
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>}
      </header>
      {error && <p role="alert" className="error-message">{error}</p>}
      {selected !== null && <RunDetails key={selected} runId={selected} onClose={() => select(null)} />}
      {overview && <>
        <div className="metrics-grid">
          {['Total runs', 'Passed', 'Failed', 'Pass rate'].map((label, i) =>
            <div className="metric-card" key={label}><p>{label}</p>
              <h2 className={['', 'success', 'danger', ''][i]}>
                {!total && (loading || error) ? '—' : [total, passed, failed,
                  total ? (passed / total * 100).toFixed(1) + '%' : '—'][i]}
              </h2></div>)}
        </div>
        <div className="ag-row ag-title"><h2>Start a test</h2><a href="#guide">Quick start →</a></div>
        <div className="engine-grid">{engines.map(key => {
          const s = summary.find(item => item.test_type === key)
          return <a href={'#' + key} className="engine-card ag-engine" key={key}>
            <h3><Icon page={key}/>{pages[key][0]} <span>→</span></h3>
            <p>{pages[key][1]}</p>
            {s && s.total_tests > 0 ? <>
              <div className="ag-row"><strong>{s.passed_tests} of {s.total_tests} passed</strong>
                <span>{s.pass_rate}%</span></div>
              <div className="progress-track"><div className="progress-fill" style={{width:s.pass_rate + '%'}}/></div>
              <small>{s.failed_tests} failed · Avg {latency(s.avg_latency)} · P95 {latency(s.p95_latency)}</small>
            </> : <small>{loading ? 'Loading…' : error ? 'Results unavailable' : 'No runs yet'}</small>}
          </a>
        })}</div>
      </>}
      <div className="ag-form" hidden={page !== 'api'}><ApiTestForm onCompleted={refreshDashboard}/></div>
      <div className="ag-form" hidden={page !== 'browser'}><BrowserTestForm onCompleted={refreshDashboard}/></div>
      <div className="ag-form" hidden={page !== 'llm'}><AiEvaluationForm onCompleted={refreshDashboard}/></div>
      <div hidden={page !== 'suites'}><SuitePanel onCompleted={refreshDashboard} revision={revision}/></div>
      {page === 'performance' && <PerformancePanel revision={revision}/>}
      {(page === 'about' || page === 'guide') && <Help about={page === 'about'}/>}
      {(overview || history) && <>
        {overview ? <div className="ag-row ag-title"><h2>Recent runs</h2><a href="#history">View history →</a></div> :
          <div className="ag-filters">
            <input type="search" aria-label="Search by target or run number" placeholder="Search this page by target or run number" value={query} onChange={e => setQuery(e.target.value)}/>
            <select aria-label="Test type" value={kind} onChange={e => setKind(e.target.value)}>
              <option value="all">All types</option>{engines.map(k => <option key={k} value={k}>{pages[k][0]}</option>)}
            </select>
            <select aria-label="Result" value={status} onChange={e => setStatus(e.target.value)}>
              <option value="all">All results</option><option value="passed">Passed</option><option value="failed">Failed</option>
            </select>
            <small aria-live="polite">{visible.length} of {batch.length} on page {1 + offset / 20}</small>
          </div>}
        <div className="table-container">
          <table aria-label="Test runs"><thead><tr>
            {['Run', 'Type', 'Target', 'Result', 'Latency', 'Executed'].map(h => <th key={h}>{h}</th>)}
          </tr></thead><tbody>
            {visible.map(run => <tr key={run.id}>
              <td><button className="run-link" aria-label={'View test run ' + run.id} onClick={() => select(run.id)}>#{run.id}</button></td>
              <td>{run.test_type === 'llm' ? 'AI' : run.test_type === 'api' ? 'API' : 'Browser'}</td>
              <td className="target-cell">{target(run)}</td>
              <td><span className={run.passed ? 'badge passed' : 'badge failed'}>{run.passed ? 'Passed' : 'Failed'}</span></td>
              <td>{latency(run.latency_seconds)}</td><td>{new Date(run.executed_at).toLocaleString()}</td>
            </tr>)}
            {!visible.length && <tr><td colSpan={6}>{loading ? 'Loading…' : error ? 'Results unavailable' : batch.length ? 'No matching runs on this page.' : start ? 'No older runs.' : 'No runs yet. Try the quick start.'}</td></tr>}
          </tbody></table>
        </div>
        {history && <div className="ag-row ag-more">
          <button className="add-step-button" disabled={loading || !offset} onClick={() => move(offset - 20)}>← Newer</button>
          <button className="add-step-button" disabled={loading || batch.length < 20} onClick={() => move(offset + 20)}>Older →</button>
        </div>}
      </>}
    </main>
  </div>
}
