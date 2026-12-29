import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  createSuite, getSuites, getSuiteCases, runSavedCase, runSuite
} from './api'
import type { SavedTestCase, SuiteRunResult, TestSuite } from './api'

interface Props {
  onCompleted: () => void
  revision?: number
}

interface Outcome {
  run_id: number
  passed: boolean
}

function message(error: unknown) {
  return error instanceof Error ? error.message : 'Request failed. Please try again.'
}

function CaseList({ suite, busy, runningCase, outcomes, onRun }: {
  suite: TestSuite
  busy: boolean
  runningCase: number | null
  outcomes: Record<number, Outcome>
  onRun: (test: SavedTestCase) => void
}) {
  const [cases, setCases] = useState<SavedTestCase[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getSuiteCases(suite.id)
      .then(data => {
        if (active) setCases(data)
      })
      .catch(err => {
        if (active) setError(message(err))
      })
    return () => { active = false }
  }, [suite.id])

  if (error) return <p className="error-message" role="alert">{error}</p>
  if (!cases) return <p role="status">Loading saved tests…</p>
  if (!cases.length) return <p>No saved tests yet.</p>

  return (
    <div className="table-container">
      <table aria-label={'Saved tests in ' + suite.name}>
        <thead>
          <tr>
            <th>Test name</th>
            <th>Type</th>
            <th>Target</th>
            <th>Result this session</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {cases.map(test => {
            const outcome = outcomes[test.id]
            const running = runningCase === test.id
            return (
              <tr key={test.id}>
                <td>{test.name}</td>
                <td>{test.test_type === 'api' ? 'API' : 'Browser'}</td>
                <td className="target-cell">{test.configuration.url}</td>
                <td aria-live="polite">
                  {running ? 'Running…' : outcome ? (
                    <span className={outcome.passed ? 'badge passed' : 'badge failed'}>
                      #{outcome.run_id} {outcome.passed ? 'Passed' : 'Failed'}
                    </span>
                  ) : '—'}
                </td>
                <td>
                  <button
                    type="button"
                    className="refresh-button"
                    disabled={busy}
                    aria-label={'Run test ' + test.name}
                    onClick={() => onRun(test)}
                  >
                    {running ? 'Running…' : 'Run Test'}
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export default function SuitePanel({ onCompleted, revision = 0 }: Props) {
  const [suites, setSuites] = useState<TestSuite[] | null>(null)
  const [reload, setReload] = useState(0)
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [creating, setCreating] = useState(false)
  const [expanded, setExpanded] = useState<number | null>(null)
  const [runningSuite, setRunningSuite] = useState<number | null>(null)
  const [runningCase, setRunningCase] = useState<number | null>(null)
  const [gate, setGate] = useState<SuiteRunResult | null>(null)
  const [outcomes, setOutcomes] = useState<Record<number, Outcome>>({})
  const busy = runningSuite !== null || runningCase !== null

  useEffect(() => {
    let active = true
    getSuites()
      .then(data => {
        if (active) {
          setSuites(data)
          setLoadError('')
        }
      })
      .catch(err => {
        if (active) setLoadError(message(err))
      })
    return () => { active = false }
  }, [revision, reload])

  function clearMessages() {
    setError('')
    setSuccess('')
  }

  function closeForm() {
    setShowForm(false)
    setName('')
    setDescription('')
    setError('')
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (creating || busy) return
    clearMessages()
    const title = name.trim()
    if (!title) {
      setError('Please enter a suite name.')
      return
    }
    setCreating(true)
    try {
      await createSuite({ name: title, description: description.trim() || undefined })
      closeForm()
      setSuccess('Created “' + title + '”.')
      setReload(value => value + 1)
    } catch (err) {
      setError(message(err))
    } finally {
      setCreating(false)
    }
  }

  async function executeCase(test: SavedTestCase) {
    if (busy || creating) return
    clearMessages()
    setGate(null)
    setRunningCase(test.id)
    try {
      const result = await runSavedCase(test.id)
      setOutcomes(previous => ({
        ...previous,
        [test.id]: { run_id: result.run_id, passed: result.passed }
      }))
      onCompleted()
    } catch (err) {
      setError(test.name + ' — ' + message(err))
    } finally {
      setRunningCase(null)
    }
  }

  async function executeSuite(id: number) {
    if (busy || creating) return
    clearMessages()
    setGate(null)
    setRunningSuite(id)
    try {
      const result = await runSuite(id)
      setGate(result)
      setOutcomes(previous => {
        const next = { ...previous }
        for (const row of result.results) {
          next[row.test_case_id] = { run_id: row.run_id, passed: row.passed }
        }
        return next
      })
      onCompleted()
    } catch (err) {
      setError(message(err))
    } finally {
      setRunningSuite(null)
    }
  }

  return (
    <section className="suite-section">
      <div className="suite-section-header">
        <h2>Test Suites</h2>
        {!showForm && (
          <button type="button" className="refresh-button" disabled={busy}
            onClick={() => { clearMessages(); setShowForm(true) }}>
            + Create Suite
          </button>
        )}
      </div>

      {showForm && (
        <div className="api-form-card suite-create-card">
          <form onSubmit={handleCreate}>
            <h3>Create Test Suite</h3>
            <label>
              Suite Name
              <input required maxLength={100} value={name} disabled={creating}
                placeholder="E-commerce Regression Suite"
                onChange={event => setName(event.target.value)} />
            </label>
            <label>
              Description (optional)
              <textarea rows={3} maxLength={500} value={description} disabled={creating}
                placeholder="Describe what this suite validates..."
                onChange={event => setDescription(event.target.value)} />
            </label>
            <div className="browser-form-actions">
              <button type="submit" className="refresh-button" disabled={creating || busy}>
                {creating ? 'Creating…' : 'Create Suite'}
              </button>
              <button type="button" className="add-step-button"
                onClick={closeForm} disabled={creating}>Cancel</button>
            </div>
          </form>
        </div>
      )}

      {error && <div className="error-message" role="alert">{error}</div>}
      {success && <div className="success-message" role="status">{success}</div>}
      {loadError && (
        <div className="error-message" role="alert">
          {loadError}{' '}
          <button type="button" className="run-link"
            onClick={() => setReload(value => value + 1)}>Retry</button>
        </div>
      )}
      {!suites && !loadError && <p>Loading test suites…</p>}
      {suites?.length === 0 && <p>Create your first suite to organize reusable tests.</p>}

      {suites?.map(suite => {
        const open = expanded === suite.id
        return (
          <div key={suite.id} style={{ marginBottom: 16 }}>
            <div className="suite-card">
              <div>
                <h3>{suite.name}</h3>
                {suite.description && <p>{suite.description}</p>}
                <p>{suite.total_cases} saved {suite.total_cases === 1 ? 'test' : 'tests'}</p>
              </div>
              <div className="browser-form-actions">
                <button type="button" className="add-step-button"
                  aria-expanded={open} disabled={busy || !suite.total_cases}
                  onClick={() => setExpanded(open ? null : suite.id)}>
                  {open ? 'Hide Tests' : 'View Tests'}
                </button>
                <button type="button" className="refresh-button"
                  disabled={creating || busy || !suite.total_cases}
                  onClick={() => executeSuite(suite.id)}>
                  {runningSuite === suite.id ? 'Running…' : 'Run Suite'}
                </button>
              </div>
            </div>
            {open && (
              <CaseList key={suite.total_cases} suite={suite} busy={busy || creating}
                runningCase={runningCase} outcomes={outcomes} onRun={executeCase} />
            )}
            {gate && gate.suite_id === suite.id && (
              <div className="suite-result" aria-live="polite" style={{ marginTop: 16 }}>
                <h3>Quality Gate Result — {suite.name}</h3>
                <span className={gate.quality_gate_passed ? 'badge passed' : 'badge failed'}>
                  {gate.quality_gate_passed ? 'Gate Passed' : 'Gate Failed'}
                </span>
                <p>Pass rate: {gate.pass_rate}%</p>
                <p>Required: {gate.required_pass_rate}%</p>
                <p>{gate.passed_tests} of {gate.total_tests} tests passed</p>
              </div>
            )}
          </div>
        )
      })}
    </section>
  )
}
