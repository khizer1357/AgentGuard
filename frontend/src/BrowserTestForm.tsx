import { useState } from 'react'
import type { FormEvent } from 'react'
import { executeBrowserTest } from './api'
import type {
  BrowserAction,
  BrowserStep,
  BrowserTestResult
} from './api'

interface Props {
  onCompleted: () => void
}

const initialSteps: BrowserStep[] = [
  {
    action: 'fill',
    selector: 'input.new-todo',
    value: 'AgentGuard Test'
  },
  {
    action: 'press',
    selector: 'input.new-todo',
    value: 'Enter'
  },
  {
    action: 'check_text',
    value: 'AgentGuard Test'
  }
]

const actionNames: Record<BrowserAction, string> = {
  fill: 'Fill Input',
  click: 'Click Element',
  press: 'Press Key',
  check_text: 'Verify Text'
}

function BrowserTestForm({ onCompleted }: Props) {
  const [url, setUrl] = useState(
    'https://demo.playwright.dev/todomvc/'
  )

  const [steps, setSteps] = useState<BrowserStep[]>(
    initialSteps
  )

  const [running, setRunning] = useState(false)

  const [error, setError] = useState<string | null>(null)

  const [result, setResult] =
    useState<BrowserTestResult | null>(null)

  function clearResults() {
    setError(null)
    setResult(null)
  }

  function addStep() {
    if (steps.length >= 20) return

    clearResults()

    setSteps(previous => [
      ...previous,
      {
        action: 'click',
        selector: ''
      }
    ])
  }

  function removeStep(index: number) {
    if (steps.length <= 1) return

    clearResults()

    setSteps(previous =>
      previous.filter((_, i) => i !== index)
    )
  }

  function updateStep(
    index: number,
    changes: Partial<BrowserStep>
  ) {
    clearResults()

    setSteps(previous =>
      previous.map((step, i) =>
        i === index
          ? { ...step, ...changes }
          : step
      )
    )
  }

  function changeAction(
    index: number,
    action: BrowserAction
  ) {
    clearResults()

    setSteps(previous =>
      previous.map((step, i) =>
        i === index
          ? {
              action,
              ...(action !== 'check_text'
                ? { selector: '' }
                : {}),
              ...(action !== 'click'
                ? { value: '' }
                : {})
            }
          : step
      )
    )
  }

  function validateSteps() {
    for (const [index, step] of steps.entries()) {
      if (
        step.action !== 'check_text' &&
        !step.selector?.trim()
      ) {
        return `Step ${index + 1} requires a selector.`
      }

      if (
        step.action !== 'click' &&
        !step.value?.trim()
      ) {
        return `Step ${index + 1} requires a value.`
      }
    }

    return null
  }

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault()

    clearResults()

    const validationError = validateSteps()

    if (validationError) {
      setError(validationError)
      return
    }

    setRunning(true)

    try {
      const response = await executeBrowserTest({
        url: url.trim(),
        steps
      })

      setResult(response)
      onCompleted()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to execute browser test'
      )
    } finally {
      setRunning(false)
    }
  }

  const failedStep = result?.steps?.find(
    step => !step.passed
  )

  return (
    <section>
      <h2 className="section-title">
        Browser Test Builder
      </h2>

      <form
        className="api-form-card"
        onSubmit={handleSubmit}
      >
        <label>
          Website URL

          <input
            type="url"
            value={url}
            onChange={event => {
              clearResults()
              setUrl(event.target.value)
            }}
            placeholder="https://example.com"
            disabled={running}
            required
          />
        </label>

        <p className="form-hint">
          Only authorized HTTPS destinations are allowed.
        </p>

        <div className="browser-steps-header">
          <h3>Test Steps</h3>

          <span>{steps.length}/20 steps</span>
        </div>

        {steps.map((step, index) => (
          <div
            className="browser-step-card"
            key={index}
          >
            <div className="browser-step-header">
              <h4>Step {index + 1}</h4>

              <button
                type="button"
                className="remove-step-button"
                onClick={() => removeStep(index)}
                disabled={running || steps.length === 1}
              >
                Remove
              </button>
            </div>

            <div className="browser-step-fields">
              <label>
                Action

                <select
                  value={step.action}
                  disabled={running}
                  onChange={event =>
                    changeAction(
                      index,
                      event.target.value as BrowserAction
                    )
                  }
                >
                  <option value="fill">
                    Fill Input
                  </option>

                  <option value="click">
                    Click Element
                  </option>

                  <option value="press">
                    Press Key
                  </option>

                  <option value="check_text">
                    Verify Text
                  </option>
                </select>
              </label>

              {step.action !== 'check_text' && (
                <label>
                  Element Selector

                  <input
                    value={step.selector ?? ''}
                    placeholder="input.new-todo"
                    disabled={running}
                    onChange={event =>
                      updateStep(index, {
                        selector: event.target.value
                      })
                    }
                    required
                  />
                </label>
              )}

              {step.action !== 'click' && (
                <label>
                  {step.action === 'press'
                    ? 'Keyboard Key'
                    : step.action === 'check_text'
                      ? 'Expected Text'
                      : 'Input Value'}

                  <input
                    value={step.value ?? ''}
                    disabled={running}
                    placeholder={
                      step.action === 'press'
                        ? 'Enter'
                        : step.action === 'check_text'
                          ? 'Text expected on the page'
                          : 'Text to enter'
                    }
                    onChange={event =>
                      updateStep(index, {
                        value: event.target.value
                      })
                    }
                    required
                  />
                </label>
              )}
            </div>
          </div>
        ))}

        <div className="browser-form-actions">
          <button
            type="button"
            className="add-step-button"
            onClick={addStep}
            disabled={running || steps.length >= 20}
          >
            + Add Step
          </button>

          <button
            type="submit"
            className="refresh-button"
            disabled={running}
          >
            {running
              ? 'Running Browser Test...'
              : 'Run Browser Test'}
          </button>
        </div>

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

            {result.steps?.map((step, index) => (
              <div
                className="browser-step-result"
                key={index}
              >
                <span>
                  Step {index + 1} —{' '}
                  {actionNames[
                    step.action as BrowserAction
                  ] ?? step.action}
                </span>

                <span
                  className={
                    step.passed
                      ? 'badge passed'
                      : 'badge failed'
                  }
                >
                  {step.passed ? 'Passed' : 'Failed'}
                </span>
              </div>
            ))}

            {!result.passed && (
              <div className="browser-failure">
                <h4>Failure Reason</h4>

                <p>
                  {failedStep?.error ||
                    'The browser test could not be completed.'}
                </p>

                {result.error && (
                  <details className="technical-details">
                    <summary>
                      View Technical Details
                    </summary>

                    <pre>{result.error}</pre>
                  </details>
                )}
              </div>
            )}

            {result.screenshot && (
              <p className="screenshot-notice">
                Failure screenshot captured.
              </p>
            )}
          </div>
        )}
      </form>
    </section>
  )
}

export default BrowserTestForm