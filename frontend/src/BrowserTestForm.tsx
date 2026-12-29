import { shoppingTemplates, shopUrl } from './shoppingTemplates'
import AiBrowserDraft from './AiBrowserDraft'
import SaveTestCase from './SaveTestCase'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { executeBrowserTest } from './api'
import { browserTemplates } from './browserTemplates'
import type {
  BrowserAction,
  BrowserStep,
  BrowserTestResult
} from './api'

interface Props {
  onCompleted: () => void
}

const templates = [...shoppingTemplates, ...browserTemplates]
const defaultTemplate = templates.find(
  template => template.id === 'todo-demo'
)!

const actionNames: Record<BrowserAction, string> = {
  fill: 'Fill Input',
  click: 'Click Element',
  press: 'Press Key',
  check_text: 'Verify Text'
}

function BrowserTestForm({ onCompleted }: Props) {
  const [shopGoal, setShopGoal] = useState(shoppingTemplates[0].goal)
  const [url, setUrl] = useState(defaultTemplate.url)

  const [steps, setSteps] = useState<BrowserStep[]>(
    () => structuredClone(defaultTemplate.steps)
  )

  const [selectedTemplateId, setSelectedTemplateId] =
    useState(defaultTemplate.id)

  const [hasChanges, setHasChanges] = useState(false)

  const [running, setRunning] = useState(false)

  const [error, setError] = useState<string | null>(null)

  const [result, setResult] =
    useState<BrowserTestResult | null>(null)

  const selectedTemplate = templates.find(
    template => template.id === selectedTemplateId
  )

  function clearResults() {
    setError(null)
    setResult(null)
  }

  function markChanged() {
    clearResults()
    setHasChanges(true)
  }

  function loadTemplate() {
    if (!selectedTemplate || running) return

    if (
      hasChanges &&
      !window.confirm(
        'Loading this template will replace your current steps. Continue?'
      )
    ) {
      return
    }

    setShopGoal(shoppingTemplates.find(t => t.id === selectedTemplate.id)?.goal ?? shoppingTemplates[0].goal)
    setUrl(selectedTemplate.url || url)

    setSteps(
      structuredClone(selectedTemplate.steps)
    )

    setHasChanges(false)
    clearResults()
  }

  function addStep() {
    if (steps.length >= 20) return

    markChanged()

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

    markChanged()

    setSteps(previous =>
      previous.filter((_, i) => i !== index)
    )
  }

  function updateStep(
    index: number,
    changes: Partial<BrowserStep>
  ) {
    markChanged()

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
    markChanged()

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

      <div className="api-form-card">
        <form onSubmit={handleSubmit}>
          <div className="template-panel">
            <h3>Test Templates</h3>

            <p className="template-intro">
              Start with a reusable template or create
              your own browser test.
            </p>

            <div className="template-controls">
              <label>
                Select Template

                <select
                  value={selectedTemplateId}
                  disabled={running}
                  onChange={event =>
                    setSelectedTemplateId(
                      event.target.value
                    )
                  }
                >
                  {templates.map(template => (
                    <option
                      key={template.id}
                      value={template.id}
                    >
                      {template.name}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                className="load-template-button"
                onClick={loadTemplate}
                disabled={running}
              >
                Load Template
              </button>
            </div>

            {selectedTemplate && (
              <div className="template-description">
                <p>{selectedTemplate.description}</p>

                <span>
                  {selectedTemplate.steps.length}{' '}
                  {selectedTemplate.steps.length === 1
                    ? 'step'
                    : 'steps'}
                </span>
              </div>
            )}
          </div>

          <label>
            Website URL

            <input
              type="url"
              value={url}
              onChange={event => {
                markChanged()
                setUrl(event.target.value)
              }}
              placeholder="https://example.com"
              disabled={running}
              required
            />
          </label>

          <p className="form-hint">
            {url === shopUrl
              ? 'Automation Exercise practice store. Use sample product names only. Each browser run has a fresh cart.'
              : 'Only approved HTTPS destinations are allowed. Review the steps before running.'}
          </p>

          <AiBrowserDraft
            key={url === shopUrl ? shopGoal : url}
            initialGoal={url === shopUrl ? shopGoal : undefined}
            url={url}
            disabled={running}
            onApply={draftSteps => {
              markChanged()
              setSteps(draftSteps)
            }}
          />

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
        </form>

        <SaveTestCase
          disabled={running}
          onSaved={onCompleted}
          buildTestCase={name => {
            if (!url.trim()) {
              throw new Error('Please enter a website URL.')
            }

            const validationError = validateSteps()

            if (validationError) {
              throw new Error(validationError)
            }

            return {
              name,
              test_type: 'browser',
              configuration: {
                url: url.trim(),
                steps
              }
            }
          }}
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
      </div>
    </section>
  )
}

export default BrowserTestForm