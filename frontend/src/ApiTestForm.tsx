import { useState } from 'react'
import type { FormEvent } from 'react'

import { executeApiTest } from './api'
import SaveTestCase from './SaveTestCase'

import type {
  HTTPMethod,
  APITestRequest,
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
    throw new Error(
      `${fieldName} contains invalid JSON`
    )
  }

  if (
    parsed === null ||
    typeof parsed !== 'object' ||
    Array.isArray(parsed)
  ) {
    throw new Error(
      `${fieldName} must be a JSON object`
    )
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

  function clearResults() {
    setError(null)
    setResult(null)
  }

  function buildConfiguration(): APITestRequest {

    if (!url.trim()) {
      throw new Error('Please enter an API URL.')
    }

    let parsedUrl: URL

    try {
      parsedUrl = new URL(url.trim())
    } catch {
      throw new Error('Please enter a valid API URL.')
    }

    if (parsedUrl.protocol !== 'https:') {
      throw new Error('Only HTTPS URLs are allowed.')
    }

    if (parsedUrl.username || parsedUrl.password) {
      throw new Error(
        'URLs containing credentials are not allowed.'
      )
    }

    const status = Number(expectedStatus)
    const latency = Number(maxLatency)

    if (
      !Number.isInteger(status) ||
      status < 100 ||
      status > 599
    ) {
      throw new Error(
        'Expected status must be between 100 and 599.'
      )
    }

    if (
      !Number.isFinite(latency) ||
      latency < 0.001
    ) {
      throw new Error(
        'Maximum latency must be at least 0.001 seconds.'
      )
    }

    return {
      url: url.trim(),
      method,
      expected_status: status,
      max_latency: latency,

      expected_json: parseJsonObject(
        expectedJson,
        'Expected JSON'
      ),

      payload: acceptsPayload
        ? parseJsonObject(payload, 'Request body')
        : null
    }
  }

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault()

    if (running) return

    setRunning(true)
    clearResults()

    try {
      const configuration = buildConfiguration()

      const response = await executeApiTest(
        configuration
      )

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
                onChange={event => {
                  clearResults()
                  setMethod(
                    event.target.value as HTTPMethod
                  )
                }}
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
                onChange={event => {
                  clearResults()
                  setUrl(event.target.value)
                }}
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
                onChange={event => {
                  clearResults()
                  setExpectedStatus(event.target.value)
                }}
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
                onChange={event => {
                  clearResults()
                  setMaxLatency(event.target.value)
                }}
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
                onChange={event => {
                  clearResults()
                  setPayload(event.target.value)
                }}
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
              onChange={event => {
                clearResults()
                setExpectedJson(event.target.value)
              }}
            />
          </label>

          <button
            type="submit"
            className="refresh-button"
            disabled={running}
          >
            {running
              ? 'Running Test...'
              : 'Run API Test'}
          </button>

        </form>

        <SaveTestCase
          disabled={running}
          onSaved={onCompleted}
          buildTestCase={name => ({
            name,
            test_type: 'api',
            configuration: buildConfiguration()
          })}
        />

        {error && (
          <div className="error-message" role="alert">
            {error}
          </div>
        )}

        {result && (
          <div
            className="api-test-result"
            aria-live="polite"
          >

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

            {result.actual_status != null && (
              <p>
                HTTP Status: {result.actual_status}
              </p>
            )}

            {result.latency != null && (
              <p>
                Response Time:{' '}
                {Math.round(result.latency * 1000)} ms
              </p>
            )}

            {result.status_passed != null && (
              <p className={
                result.status_passed
                  ? 'success'
                  : 'danger'
              }>
                Status validation:{' '}
                {result.status_passed
                  ? 'Passed'
                  : 'Failed'}
              </p>
            )}

            {result.latency_passed != null && (
              <p className={
                result.latency_passed
                  ? 'success'
                  : 'danger'
              }>
                Latency validation:{' '}
                {result.latency_passed
                  ? 'Passed'
                  : 'Failed'}
              </p>
            )}

            {result.json_passed != null && (
              <p className={
                result.json_passed
                  ? 'success'
                  : 'danger'
              }>
                JSON validation:{' '}
                {result.json_passed
                  ? 'Passed'
                  : 'Failed'}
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