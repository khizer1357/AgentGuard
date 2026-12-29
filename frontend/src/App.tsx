import AiEvaluationForm from './AiEvaluationForm'
import BrowserTestForm from './BrowserTestForm'
import ApiTestForm from './ApiTestForm'
import PerformancePanel from './PerformancePanel'
import SuitePanel from './SuitePanel'
import RunDetails from './RunDetails'
import { useEffect, useState } from 'react'
import { getSummary, getRuns } from './api'
import type { TestSummary, TestRun } from './api'
import './App.css'

const testNames = {
  api: 'API Testing',
  browser: 'Browser Testing',
  llm: 'AI Evaluation'
}

function formatLatency(seconds: number | null) {
  return seconds === null
    ? '—'
    : `${Math.round(seconds * 1000)} ms`
}

function App() {
  const [summary, setSummary] = useState<TestSummary[]>([])
  const [runs, setRuns] = useState<TestRun[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [revision, setRevision] = useState(0)
  const [selectedRunId, setSelectedRunId] = useState<number | null>(null)

  useEffect(() => {
    let active = true

    async function loadData() {
      try {
        const [summaryData, runData] = await Promise.all([
          getSummary(),
          getRuns()
        ])

        if (active) {
          setSummary(summaryData)
          setRuns(runData)
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load dashboard'
          )
        }
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    void loadData()

    return () => {
      active = false
    }
  }, [revision])

  function refreshDashboard() {
    setLoading(true)
    setError(null)
    setRevision(previous => previous + 1)
  }

  const total = summary.reduce(
    (sum, item) => sum + item.total_tests, 0
  )

  const passed = summary.reduce(
    (sum, item) => sum + item.passed_tests, 0
  )

  const failed = summary.reduce(
    (sum, item) => sum + item.failed_tests, 0
  )

  const passRate = total === 0
    ? '—'
    : `${((passed / total) * 100).toFixed(1)}%`

  return (
    <div className="dashboard">
      <header className="dashboard-header">
        <div>
          <h1>AgentGuard</h1>
          <p>Regression Testing Dashboard</p>
        </div>

        <button
          onClick={refreshDashboard}
          disabled={loading}
          className="refresh-button"
        >
          {loading ? 'Loading...' : 'Refresh'}
        </button>
      </header>
      
      {selectedRunId !== null && (
  <RunDetails
    key={selectedRunId}
    runId={selectedRunId}
    onClose={() => setSelectedRunId(null)}
  />
)}

      {error && (
        <div className="error-message" role="alert">
          {error}
        </div>
      )}

      {!error && loading && total === 0 ? (
        <p>Loading test results...</p>
      ) : (
        <>
          <section className="metrics-grid">
            <div className="metric-card">
              <p>Total Tests</p>
              <h2>{total}</h2>
            </div>

            <div className="metric-card">
              <p>Passed</p>
              <h2 className="success">{passed}</h2>
            </div>

            <div className="metric-card">
              <p>Failed</p>
              <h2 className="danger">{failed}</h2>
            </div>

            <div className="metric-card">
              <p>Pass Rate</p>
              <h2>{passRate}</h2>
            </div>
          </section>

          <h2 className="section-title">Testing Engines</h2>

          <section className="engine-grid">
            {summary.map(item => (
              <div
                className="engine-card"
                key={item.test_type}
              >
                <h3>{testNames[item.test_type]}</h3>

                <p>Total tests: {item.total_tests}</p>
                <p>Passed: {item.passed_tests}</p>
                <p>Failed: {item.failed_tests}</p>
                <p>Pass rate: {item.pass_rate}%</p>

                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{
                      width: `${item.pass_rate}%`
                    }}
                  />
                </div>

                <p>
                  Average latency:{' '}
                  {formatLatency(item.avg_latency)}
                </p>

                <p>
                  P95 latency:{' '}
                  {formatLatency(item.p95_latency)}
                </p>
              </div>
            ))}
          </section>
          <ApiTestForm onCompleted={refreshDashboard} />
          <BrowserTestForm onCompleted={refreshDashboard} />
          <AiEvaluationForm onCompleted={refreshDashboard} />
          <PerformancePanel revision={revision} />
          <SuitePanel
            onCompleted={refreshDashboard}
            revision={revision}
          />
          <h2 className="section-title">Recent Test Runs</h2>

          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Run ID</th>
                  <th>Type</th>
                  <th>Target</th>
                  <th>Result</th>
                  <th>Latency</th>
                  <th>Executed At</th>
                </tr>
              </thead>

              <tbody>
                {runs.map(run => (
                  <tr key={run.id}>
                  <td>
  <button
    className="run-link"
    onClick={() => setSelectedRunId(run.id)}
    aria-label={`View test run ${run.id}`}
  >
    #{run.id}
  </button>
</td>
                    <td>{run.test_type.toUpperCase()}</td>
                    <td className="target-cell">
                      {run.target_url ===
                        'evaluation://submitted-response'
                        ? 'Submitted AI response'
                        : run.target_url}
                    </td>
                    <td>
                      <span className={
                        run.passed
                          ? 'badge passed'
                          : 'badge failed'
                      }>
                        {run.passed ? 'Passed' : 'Failed'}
                      </span>
                    </td>
                    <td>
                      {formatLatency(run.latency_seconds)}
                    </td>
                    <td>
                      {new Date(
                        run.executed_at
                      ).toLocaleString()}
                    </td>
                  </tr>
                ))}

                {runs.length === 0 && (
                  <tr>
                    <td colSpan={6}>
                      No test runs found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}

export default App