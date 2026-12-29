import { useState } from 'react'
import type { FormEvent } from 'react'

const todo = 'https://demo.playwright.dev/todomvc/'
const post = 'https://jsonplaceholder.typicode.com/posts/1'
type Result = {
  run_id: number
  passed: boolean
  error?: string
  latency?: number
  actual_status?: number
  status_passed?: boolean
  latency_passed?: boolean
  json_passed?: boolean
  steps?: { passed: boolean }[]
}
type Draft = { name: string; steps: { action: string; value: string }[] }

async function send<T,>(path: string, body: object): Promise<T> {
  const response = await fetch('/api/tests/' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) {
    throw new Error(typeof data?.detail === 'string' ? data.detail :
      response.status === 429 ? 'Too many requests. Wait a minute before retrying.' :
        'The demo is unavailable. Try again later.')
  }
  return data
}

export default function Checks({ browser, ai, completed }: {
  browser: boolean; ai: boolean; completed: (passed: boolean) => void
}) {
  const [task, setTask] = useState('Buy groceries')
  const [expected, setExpected] = useState('Buy groceries')
  const [status, setStatus] = useState('200')
  const [seconds, setSeconds] = useState('2')
  const [expectedId, setExpectedId] = useState('1')
  const [goal, setGoal] = useState('')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState<Result | null>(null)

  function clear() {
    setError('')
    setResult(null)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    clear()
    setBusy('test')
    try {
      const response = browser ? await send<Result>('browser', {
        url: todo, steps: [
          { action: 'fill', selector: 'input.new-todo', value: task.trim() },
          { action: 'press', selector: 'input.new-todo', value: 'Enter' },
          { action: 'check_text', value: expected.trim() }
        ]
      }) : await send<Result>('api', {
        url: post, method: 'GET', expected_status: Number(status), max_latency: Number(seconds),
        expected_json: { id: Number(expectedId) }, payload: null
      })
      setResult(response)
      completed(response.passed)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to run test.')
    } finally {
      setBusy('')
    }
  }

  async function generate() {
    if (busy || !goal.trim()) return
    clear()
    setDraft(null)
    setBusy('draft')
    try {
      setDraft(await send<Draft>('browser/generate', { url: todo, requirement: goal.trim() }))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to generate draft.')
    } finally {
      setBusy('')
    }
  }

  const checks = browser ? ['Fill input', 'Press Enter', 'Verify text'].map((name, i) => ({
    name, passed: result?.steps?.[i]?.passed
  })) : [
    { name: 'HTTP status · ' + (result?.actual_status ?? 'Unavailable'), passed: result?.status_passed },
    { name: 'Response time · ' + (result?.latency == null ? 'Unavailable' : Math.round(result.latency * 1000) + ' ms'), passed: result?.latency_passed },
    { name: 'JSON field · id = ' + expectedId, passed: result?.json_passed }
  ]

  return <section className="api-form-card">
    <h2>{browser ? 'Create a task' : 'Get a sample post'}</h2>
    <p className="pv-note">{browser ? todo : 'GET  ' + post}</p>
    {browser && ai && <details className="pv-ai">
      <summary>Generate with Gemini</summary>
      <p className="pv-note">Your instructions and a fixed input ID go to Gemini. Use sample data only. Two drafts per network per day, subject to availability.</p>
      <label>Describe one task
        <textarea value={goal} placeholder="Create a task called Read a book, press Enter and verify Read a book appears."
          maxLength={500} disabled={!!busy} onChange={e => { setGoal(e.target.value); setDraft(null); setError('') }}/>
      </label>
      <button className="add-step-button" disabled={!!busy || !goal.trim()} onClick={generate}>
        {busy === 'draft' ? 'Generating…' : 'Generate Draft'}
      </button>
    </details>}
    {draft && <div className="pv-ai">
      <h3>{draft.name}</h3>
      <ol>{draft.steps.map((s, i) => <li key={i}>{['Fill input', 'Press key', 'Verify text'][i]} · {s.value}</li>)}</ol>
      <button className="refresh-button" onClick={() => {
        setTask(draft.steps[0].value)
        setExpected(draft.steps[2].value)
        setDraft(null)
        clear()
      }}>Use These Steps</button>{' '}
      <button className="add-step-button" onClick={() => setDraft(null)}>Discard</button>
    </div>}
    <form onSubmit={submit} onChange={clear}>
      {browser ? <>
        <label>1. Task to enter<input required pattern=".*\S.*" disabled={!!busy} value={task} maxLength={120} onChange={e => setTask(e.target.value)}/></label>
        <p>2. Playwright presses <kbd>Enter</kbd> in the task field.</p>
        <label>3. Text expected in the list<input required pattern=".*\S.*" disabled={!!busy} value={expected} maxLength={120} onChange={e => setExpected(e.target.value)}/></label>
        <small>Change the expected text to see a failed check. Limit of two runs per network per minute.</small>
      </> : <>
        <div className="api-settings-row">
          <label>Expected HTTP status<input required type="number" min="100" max="599" disabled={!!busy} value={status} onChange={e => setStatus(e.target.value)}/></label>
          <label>Maximum response time (seconds)<input required type="number" min="0.001" step="any" max="30" disabled={!!busy} value={seconds} onChange={e => setSeconds(e.target.value)}/></label>
        </div>
        <label>Expected post ID<input type="number" required min="1" max="999999" disabled={!!busy} value={expectedId} onChange={e => setExpectedId(e.target.value)}/></label>
        <small>The sample post has ID 1. Try 2 to see how a JSON mismatch appears.</small>
      </>}
      <button disabled={!!busy || !!draft} className="refresh-button">{busy === 'test' ? 'Running…' : browser ? 'Run Browser Test' : 'Run API Test'}</button>
    </form>
    {error && <p className="error-message" role="alert">{error}</p>}
    {result && <div className="api-test-result" role="status">
      <div className="api-result-header"><h3>Test Run #{result.run_id}</h3>
        <span className={result.passed ? 'badge passed' : 'badge failed'}>{result.passed ? 'Passed' : 'Failed'}</span>
      </div>
      {checks.map(check => <p className="ag-row" key={check.name}>{check.name}
        <span className={check.passed == null ? '' : check.passed ? 'success' : 'danger'}>
          {check.passed == null ? 'No result' : check.passed ? 'Passed' : 'Failed'}
        </span></p>)}
      {result.error && <p className="danger">{result.error}</p>}
    </div>}
  </section>
}
