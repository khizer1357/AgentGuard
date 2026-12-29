import { useState } from 'react'
import type { BrowserStep } from './api'

interface Draft {
  name: string
  description: string
  steps: BrowserStep[]
}

interface Props {
  initialGoal?: string
  url: string
  disabled: boolean
  onApply: (steps: BrowserStep[]) => void
}

const labels = {
  fill: 'Fill input',
  press: 'Press key',
  click: 'Click element',
  check_text: 'Verify text'
}

export default function AiBrowserDraft({ url, disabled, onApply, initialGoal }: Props) {
  const [goal, setGoal] = useState(
    initialGoal ?? (
    'Create a task called Buy groceries and verify that Buy groceries appears on the page.'
    )
  )
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [message, setMessage] = useState('')

  async function generate() {
    if (busy || disabled || !goal.trim() || !url.trim()) return
    setBusy(true)
    setMessage('')
    setDraft(null)
    try {
      const response = await fetch('/api/tests/browser/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url.trim(), requirement: goal.trim() })
      })
      const data = await response.json().catch(() => null)
      if (!response.ok || !Array.isArray(data?.steps) || !data.steps.length) {
        throw new Error(typeof data?.detail === 'string'
          ? data.detail
          : 'Could not create a draft. Check the URL and instructions. HTTP ' + response.status)
      }
      setDraft(data)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not reach AgentGuard.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <details className="template-panel">
      <summary style={{ cursor: 'pointer', color: '#93c5fd', fontWeight: 600 }}>
        Generate with AI (optional)
      </summary>
      <p className="template-intro" style={{ marginTop: 12 }}>
        AgentGuard opens the approved page and sends your instructions and control IDs
        to Gemini. Leave out passwords and private data. You review the draft before running it.
      </p>
      <label>
        What should the browser do and what text should appear?
        <textarea value={goal} rows={3} maxLength={2000} disabled={disabled || busy}
          onChange={event => {
            setGoal(event.target.value)
            setDraft(null)
            setMessage('')
          }} />
      </label>
      <button type="button" className="load-template-button" style={{ marginTop: 14 }}
        disabled={disabled || busy || !goal.trim() || !url.trim()}
        onClick={generate}>
        {busy ? 'Preparing draft…' : 'Generate Draft'}
      </button>
      <div aria-live="polite">
        {message && <p style={{ marginTop: 12 }}>{message}</p>}
        {draft && (
          <div className="api-test-result" style={{ overflowWrap: 'anywhere' }}>
            <h3>{draft.name}</h3>
            <p>{draft.description}</p>
            <ol style={{ paddingLeft: 24, marginBottom: 16 }}>
              {draft.steps.map((step, index) => (
                <li key={index} style={{ paddingBlock: 6 }}>
                  {labels[step.action]}
                  {step.selector && <code> {step.selector}</code>}
                  {step.value && <strong> “{step.value}”</strong>}
                </li>
              ))}
            </ol>
            <p>This replaces the steps below. You can edit them before running or saving.</p>
            <div className="browser-form-actions">
              <button type="button" className="refresh-button" disabled={disabled}
                onClick={() => {
                  if (!window.confirm('Replace the current test steps with this draft?')) return
                  onApply(draft.steps)
                  setDraft(null)
                  setMessage('Steps loaded below. Review them, then choose Run Browser Test or Save to Suite.')
                }}>
                Use These Steps
              </button>
              <button type="button" className="add-step-button"
                onClick={() => setDraft(null)}>Discard</button>
            </div>
          </div>
        )}
      </div>
    </details>
  )
}
