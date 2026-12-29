import { useState } from 'react'
import type { FormEvent } from 'react'
import { executeApiTest } from './api'

import type {
  HTTPMethod,
  APITestResult
} from './api'


interface Props {
  onCompleted: () => void
}


function parseJsonObject(
  text: string,
  fieldName: string
): Record<string, unknown> | null {

  if (!text.trim()) {
    return null
  }

  let parsed: unknown

  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error(`${fieldName} contains invalid JSON`)
  }

  if (
    parsed === null ||
    typeof parsed !== 'object' ||
    Array.isArray(parsed)
  ) {
    throw new Error(`${fieldName} must be a JSON object`)
  }

  return parsed as Record<string, unknown>
}


function ApiTestForm({ onCompleted }: Props) {

  const [url, setUrl] = useState(
    'https://jsonplaceholder.typicode.com/posts/1'
  )

  const [method, setMethod] =
    useState<HTTPMethod>('GET')

  const [expectedStatus, setExpectedStatus] =
    useState('200')

  const [maxLatency, setMaxLatency] =
    useState('2')

  const [expectedJson, setExpectedJson] =
    useState('{\n  "id": 1\n}')

  const [payload, setPayload] = useState('')

  const [running, setRunning] = useState(false)

  const [error, setError] =
    useState<string | null>(null)

  const [result, setResult] =
    useState<APITestResult | null>(null)

  const acceptsPayload =
    method === 'POST' ||
    method === 'PUT' ||
    method === 'PATCH'


  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault()

    if (running) return

    setRunning(true)
    setError(null)
    setResult(null)

    try {
      const response = await executeApiTest({
        url: url.trim(),
        method,
        expected_status: Number(expectedStatus),
        max_latency: Number(maxLatency),

        expected_json: parseJsonObject(
          expectedJson,
          'Expected JSON'
        ),

        payload: acceptsPayload
          ? parseJsonObject(payload, 'Request body')
          : null
      })

      setResult(response)
      onCompleted()

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to execute API test'
      )
    } finally {
      setRunning(false)
    }
  }


  return (
    <section>
      <h2 className="section-title">
        Run API Test
      </h2>

      <div className="api-form-card">

        <form onSubmit={handleSubmit}>

          <div className="api-url-row">

            <label>
              HTTP Method

              <select
                value={method}
                disabled={running}
                onChange={event =>
                  setMethod(
                    event.target.value as HTTPMethod
                  )
                }
              >
                <option value="GET">GET</option>
                <option value="POST">POST</option>
                <option value="PUT">PUT</option>
                <option value="PATCH">PATCH</option>
                <option value="DELETE">DELETE</option>
              </select>
            </label>

            <label>
              API URL

              <input
                type="url"
                required
                disabled={running}
                value={url}
                placeholder="https://api.example.com/products"
                onChange={event =>
                  setUrl(event.target.value)
                }
              />
            </label>

          </div>

          <p className="api-form-hint">
            Only authorized HTTPS destinations are allowed.
          </p>

          <div className="api-settings-row">

            <label>
              Expected HTTP Status

              <input
                type="number"
                min="100"
                max="599"
                required
                disabled={running}
                value={expectedStatus}
                onChange={event =>
                  setExpectedStatus(event.target.value)
                }
              />
            </label>

            <label>
              Maximum Latency (seconds)

              <input
                type="number"
                min="0.001"
                step="any"
                required
                disabled={running}
                value={maxLatency}
                onChange={event =>
                  setMaxLatency(event.target.value)
                }
              />
            </label>

          </div>

          {acceptsPayload && (
            <label>
              Request Body (JSON)

              <textarea
                rows={5}
                disabled={running}
                value={payload}
                placeholder='{"title": "New post"}'
                onChange={event =>
                  setPayload(event.target.value)
                }
              />
            </label>
          )}

          <label>
            Expected JSON (optional)

            <textarea
              rows={5}
              disabled={running}
              value={expectedJson}
              placeholder='{"id": 1}'
              onChange={event =>
                setExpectedJson(event.target.value)
              }
            />
          </label>

          <button
            type="submit"
            className="refresh-button"
            disabled={running}
          >
            {running ? 'Running Test...' : 'Run API Test'}
          </button>

        </form>

        {error && (
          <div className="error-message" role="alert">
            {error}
          </div>
        )}

        {result && (
          <div className="api-test-result" aria-live="polite">

            <div className="api-result-header">

              <h3>Test Run #{result.run_id}</h3>

              <span
                className={
                  result.passed
                    ? 'badge passed'
                    : 'badge failed'
                }
              >
                {result.passed ? 'Passed' : 'Failed'}
              </span>

            </div>

            <p className="detail-target">
              {result.url}
            </p>

            {result.actual_status !== undefined && (
              <p>
                HTTP Status: {result.actual_status}
              </p>
            )}

            {result.latency !== undefined && (
              <p>
                Response Time:{' '}
                {Math.round(result.latency * 1000)} ms
              </p>
            )}

            {result.status_passed !== undefined && (
              <p className={
                result.status_passed ? 'success' : 'danger'
              }>
                Status validation:{' '}
                {result.status_passed ? 'Passed' : 'Failed'}
              </p>
            )}

            {result.latency_passed !== undefined && (
              <p className={
                result.latency_passed ? 'success' : 'danger'
              }>
                Latency validation:{' '}
                {result.latency_passed ? 'Passed' : 'Failed'}
              </p>
            )}

            {result.json_passed != null && (
              <p className={
                result.json_passed ? 'success' : 'danger'
              }>
                JSON validation:{' '}
                {result.json_passed ? 'Passed' : 'Failed'}
              </p>
            )}

            {result.error && (
              <p className="danger">
                {result.error}
              </p>
            )}

          </div>
        )}

      </div>
    </section>
  )
}

export default ApiTestForm