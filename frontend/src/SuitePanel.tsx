import { useEffect, useState } from 'react'
import { getSuites, runSuite } from './api'
import type { TestSuite, SuiteRunResult } from './api'

interface Props {
  onCompleted: () => void
}

export default function SuitePanel({
  onCompleted
}: Props) {

  const [suites, setSuites] = useState<TestSuite[]>([])
  const [loading, setLoading] = useState(true)
  const [runningId, setRunningId] = useState<number | null>(null)
  const [result, setResult] = useState<SuiteRunResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    getSuites()
      .then(data => {
        if (active) setSuites(data)
      })
      .catch(err => {
        if (active) setError(String(err))
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  async function executeSuite(suiteId: number) {
    setRunningId(suiteId)
    setError(null)
    setResult(null)

    try {
      const data = await runSuite(suiteId)

      setResult(data)
      onCompleted()
    } catch (err) {
      setError(String(err))
    } finally {
      setRunningId(null)
    }
  }

  return (
    <section className="suite-section">
      <h2 className="section-title">Test Suites</h2>

      {error && (
        <p className="error-message">{error}</p>
      )}

      {loading && <p>Loading test suites...</p>}

      {!loading && !error && suites.length === 0 && (
        <p>No test suites found.</p>
      )}

      {suites.map(suite => (
        <div className="suite-card" key={suite.id}>

          <div>
            <h3>{suite.name}</h3>

            {suite.description && (
              <p>{suite.description}</p>
            )}

            <p>{suite.total_cases} saved tests</p>
          </div>

          <button
            className="refresh-button"
            disabled={
              runningId !== null ||
              suite.total_cases === 0
            }
            onClick={() => executeSuite(suite.id)}
          >
            {runningId === suite.id
              ? 'Running...'
              : 'Run Suite'}
          </button>

        </div>
      ))}

      {result && (
        <div className="suite-result" aria-live="polite">

          <h3>Quality Gate Result</h3>

          <span className={
            result.quality_gate_passed
              ? 'badge passed'
              : 'badge failed'
          }>
            {result.quality_gate_passed
              ? 'Gate Passed'
              : 'Gate Failed'}
          </span>

          <p>Pass rate: {result.pass_rate}%</p>
          <p>Required: {result.required_pass_rate}%</p>

          <p>
            {result.passed_tests} of {result.total_tests}
            {' '}tests passed
          </p>

        </div>
      )}
    </section>
  )
}