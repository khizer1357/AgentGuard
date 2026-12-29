import { useState } from 'react'
import type { FormEvent } from 'react'

import {
  getSuites,
  saveTestCase
} from './api'

import type {
  TestSuite,
  CreateTestCaseRequest
} from './api'

interface Props {
  buildTestCase: (
    name: string
  ) => CreateTestCaseRequest

  onSaved: () => void
  disabled?: boolean
}

export default function SaveTestCase({
  buildTestCase,
  onSaved,
  disabled = false
}: Props) {

  const [showForm, setShowForm] = useState(false)

  const [suites, setSuites] =
    useState<TestSuite[]>([])

  const [suiteId, setSuiteId] = useState('')

  const [testName, setTestName] = useState('')

  const [loading, setLoading] = useState(false)

  const [saving, setSaving] = useState(false)

  const [error, setError] =
    useState<string | null>(null)

  const [success, setSuccess] =
    useState<string | null>(null)

  async function openSaveForm() {
    setLoading(true)
    setError(null)
    setSuccess(null)
    setShowForm(true)
    setSuiteId('')
    setSuites([])

    try {
      const data = await getSuites()

      setSuites(data)

      if (data.length === 1) {
        setSuiteId(String(data[0].id))
      }

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load test suites.'
      )
    } finally {
      setLoading(false)
    }
  }

  function cancelSave() {
    setShowForm(false)
    setTestName('')
    setSuiteId('')
    setError(null)
  }

  async function handleSave(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault()

    if (saving || disabled) return

    setError(null)
    setSuccess(null)

    if (!testName.trim()) {
      setError('Please enter a test name.')
      return
    }

    if (!suiteId) {
      setError('Please select a test suite.')
      return
    }

    setSaving(true)

    try {
      const configuration = buildTestCase(
        testName.trim()
      )

      await saveTestCase(
        Number(suiteId),
        configuration
      )

      const selectedSuite = suites.find(
        suite => suite.id === Number(suiteId)
      )

      setSuccess(
        `"${testName.trim()}" saved to "${
          selectedSuite?.name ?? 'selected suite'
        }" successfully.`
      )

      setShowForm(false)
      setTestName('')
      setSuiteId('')

      onSaved()

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to save test case.'
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="save-test-container">

      {!showForm && (
        <button
          type="button"
          className="add-step-button"
          onClick={openSaveForm}
          disabled={disabled || loading || saving}
        >
          Save to Suite
        </button>
      )}

      {showForm && (
        <div className="save-test-panel">

          <h3>Save Test Case</h3>

          <p className="save-test-description">
            Save your current test configuration
            to run it again later.
          </p>

          {loading && (
            <p>Loading test suites...</p>
          )}

          {!loading && suites.length === 0 && !error && (
            <p className="save-test-description">
              Create a test suite in the Test Suites
              section before saving a test.
            </p>
          )}

          {!loading && suites.length > 0 && (
            <form onSubmit={handleSave}>

              <div className="api-settings-row">

                <label>
                  Test Name

                  <input
                    type="text"
                    placeholder="Verify product search"
                    value={testName}
                    onChange={event =>
                      setTestName(event.target.value)
                    }
                    maxLength={100}
                    disabled={saving}
                    required
                  />
                </label>

                <label>
                  Select Test Suite

                  <select
                    value={suiteId}
                    onChange={event =>
                      setSuiteId(event.target.value)
                    }
                    disabled={saving}
                    required
                  >
                    <option value="">
                      Choose a suite
                    </option>

                    {suites.map(suite => (
                      <option
                        key={suite.id}
                        value={suite.id}
                      >
                        {suite.name}
                      </option>
                    ))}
                  </select>
                </label>

              </div>

              <div className="browser-form-actions">

                <button
                  type="submit"
                  className="refresh-button"
                  disabled={saving || disabled}
                >
                  {saving
                    ? 'Saving...'
                    : 'Save Test Case'}
                </button>

                <button
                  type="button"
                  className="add-step-button"
                  onClick={cancelSave}
                  disabled={saving}
                >
                  Cancel
                </button>

              </div>

            </form>
          )}

          {!loading && suites.length === 0 && (
            <button
              type="button"
              className="add-step-button"
              onClick={cancelSave}
            >
              Close
            </button>
          )}

          {error && (
            <div className="error-message" role="alert">
              {error}
            </div>
          )}

        </div>
      )}

      {success && (
        <div className="success-message" role="status">
          {success}
        </div>
      )}

    </div>
  )
}