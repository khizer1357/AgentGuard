import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  getSuites,
  runSuite,
  createSuite
} from './api'

import type {
  TestSuite,
  SuiteRunResult
} from './api'

interface Props {
  onCompleted: () => void
  revision?: number
}

export default function SuitePanel({
  onCompleted,
  revision = 0
}: Props) {

  const [suites, setSuites] = useState<TestSuite[]>([])

  const [loading, setLoading] = useState(true)

  const [runningId, setRunningId] =
    useState<number | null>(null)

  const [result, setResult] =
    useState<SuiteRunResult | null>(null)

  const [error, setError] =
    useState<string | null>(null)

  const [showForm, setShowForm] = useState(false)

  const [suiteName, setSuiteName] = useState('')

  const [description, setDescription] = useState('')

  const [creating, setCreating] = useState(false)

  const [success, setSuccess] =
    useState<string | null>(null)

  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    let active = true

    async function loadSuites() {
      try {
        const data = await getSuites()

        if (active) {
          setSuites(data)
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load test suites'
          )
        }
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    void loadSuites()

    return () => {
      active = false
    }
  }, [refreshKey, revision])

  async function handleCreateSuite(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault()

    setError(null)
    setSuccess(null)

    if (!suiteName.trim()) {
      setError('Please enter a suite name.')
      return
    }

    setCreating(true)

    try {
      await createSuite({
        name: suiteName.trim(),
        description: description.trim() || undefined
      })

      setSuccess(
        `Suite "${suiteName.trim()}" created successfully.`
      )

      setSuiteName('')
      setDescription('')
      setShowForm(false)

      setLoading(true)
      setRefreshKey(previous => previous + 1)

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to create test suite'
      )
    } finally {
      setCreating(false)
    }
  }

  async function executeSuite(suiteId: number) {
    setRunningId(suiteId)
    setError(null)
    setSuccess(null)
    setResult(null)

    try {
      const data = await runSuite(suiteId)

      setResult(data)
      onCompleted()

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to execute test suite'
      )
    } finally {
      setRunningId(null)
    }
  }

  function cancelCreation() {
    setShowForm(false)
    setSuiteName('')
    setDescription('')
    setError(null)
  }

  return (
    <section className="suite-section">

      <div className="suite-section-header">
        <h2>Test Suites</h2>

        {!showForm && (
          <button
            className="refresh-button"
            onClick={() => {
              setShowForm(true)
              setError(null)
              setSuccess(null)
            }}
          >
            + Create Suite
          </button>
        )}
      </div>

      {showForm && (
        <div className="api-form-card suite-create-card">

          <form onSubmit={handleCreateSuite}>

            <h3>Create Test Suite</h3>

            <label>
              Suite Name

              <input
                type="text"
                placeholder="E-commerce Regression Suite"
                value={suiteName}
                onChange={event =>
                  setSuiteName(event.target.value)
                }
                maxLength={100}
                disabled={creating}
                required
              />
            </label>

            <label>
              Description (optional)

              <textarea
                placeholder="Describe what this suite validates..."
                value={description}
                onChange={event =>
                  setDescription(event.target.value)
                }
                maxLength={500}
                disabled={creating}
                rows={3}
              />
            </label>

            <div className="browser-form-actions">

              <button
                type="submit"
                className="refresh-button"
                disabled={creating}
              >
                {creating
                  ? 'Creating...'
                  : 'Create Suite'}
              </button>

              <button
                type="button"
                className="add-step-button"
                onClick={cancelCreation}
                disabled={creating}
              >
                Cancel
              </button>

            </div>

          </form>

        </div>
      )}

      {error && (
        <div className="error-message" role="alert">
          {error}
        </div>
      )}

      {success && (
        <div
          className="success-message"
          role="status"
        >
          {success}
        </div>
      )}

      {loading && (
        <p>Loading test suites...</p>
      )}

      {!loading && !error && suites.length === 0 && (
        <div className="suite-card">
          <div>
            <h3>No test suites yet</h3>
            <p>
              Create your first suite to organize
              reusable tests.
            </p>
          </div>
        </div>
      )}

      {suites.map(suite => (
        <div className="suite-card" key={suite.id}>

          <div>
            <h3>{suite.name}</h3>

            {suite.description && (
              <p>{suite.description}</p>
            )}

            <p>
              {suite.total_cases}{' '}
              {suite.total_cases === 1
                ? 'saved test'
                : 'saved tests'}
            </p>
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
        <div
          className="suite-result"
          aria-live="polite"
        >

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

          <p>
            Required: {result.required_pass_rate}%
          </p>

          <p>
            {result.passed_tests} of {result.total_tests}
            {' '}tests passed
          </p>

        </div>
      )}

    </section>
  )
}