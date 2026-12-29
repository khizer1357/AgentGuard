import { useState } from 'react'
import type { FormEvent } from 'react'

const types = ['string', 'integer', 'number', 'boolean', 'object', 'array', 'null'] as const
type Kind = typeof types[number]
type Rule = { field: string; type: Kind; exact: boolean; value: string }
type Evaluation = {
  run_id: number
  passed: boolean
  steps: { action: string; passed: boolean; error?: string | null }[]
}

const sample = `{
  "category": "billing",
  "priority": "high",
  "confidence": 0.95
}`

const starter: Rule[] = [
  { field: 'category', type: 'string', exact: true, value: 'billing' },
  { field: 'priority', type: 'string', exact: true, value: 'high' },
  { field: 'confidence', type: 'number', exact: false, value: '' }
]

function expectedLiteral(rule: Rule): string {
  if (rule.type === 'string') return JSON.stringify(rule.value)
  if (rule.type === 'null') return 'null'
  const raw = rule.value.trim()
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    throw new Error('Enter a valid ' + rule.type + ' for ' + rule.field + '.')
  }
  const valid = {
    integer: typeof value === 'number' && Number.isInteger(value) && /^-?\d+$/.test(raw),
    number: typeof value === 'number' && Number.isFinite(value),
    boolean: typeof value === 'boolean',
    array: Array.isArray(value),
    object: value !== null && typeof value === 'object' && !Array.isArray(value)
  }
  if (!valid[rule.type]) {
    throw new Error('Expected value for ' + rule.field + ' must be a ' + rule.type + '.')
  }
  // Preserve numeric spelling because the evaluator distinguishes 1 and 1.0.
  return raw
}

function buildBody(text: string, rules: Rule[]) {
  const required = new Map<string, Kind>()
  const expected: string[] = []
  for (const rule of rules) {
    const field = rule.field.trim()
    if (!field) throw new Error('Enter a name for every required field.')
    if (required.has(field)) throw new Error('Duplicate field name — ' + field)
    required.set(field, rule.type)
    if (rule.exact) expected.push(JSON.stringify(field) + ':' + expectedLiteral(rule))
  }
  // Send the response unchanged so malformed JSON gets a recorded failed check.
  return '{"response_text":' + JSON.stringify(text) +
    ',"required_fields":' + JSON.stringify(Object.fromEntries(required)) +
    ',"expected_values":{' + expected.join(',') + '}}'
}

function label(action: string) {
  if (action === 'json_format') return 'Valid JSON object'
  if (action.startsWith('field_type:')) return 'Field type · ' + action.slice(11)
  if (action.startsWith('expected_value:')) return 'Exact value · ' + action.slice(15)
  return action
}

export default function AiEvaluationForm({ onCompleted }: { onCompleted: (passed: boolean) => void }) {
  const [text, setText] = useState(sample)
  const [rules, setRules] = useState<Rule[]>(starter)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<Evaluation | null>(null)

  function clear() {
    setError('')
    setResult(null)
  }

  function update(index: number, change: Partial<Rule>) {
    clear()
    setRules(rows => rows.map((row, i) => i === index ? { ...row, ...change } : row))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    clear()
    setBusy(true)
    try {
      const response = await fetch('/api/tests/llm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: buildBody(text, rules)
      })
      if (!response.ok) {
        const data = await response.json().catch(() => null)
        throw new Error(typeof data?.detail === 'string'
          ? data.detail : 'Evaluation request failed (HTTP ' + response.status + ').')
      }
      const data: Evaluation = await response.json()
      setResult(data)
      onCompleted(data.passed)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to evaluate response.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section>
      <h2 className="section-title">AI Response Evaluation</h2>
      <div className="api-form-card">
        <form onSubmit={submit}>
          <label>
            AI response
            <textarea required maxLength={10000} rows={6} disabled={busy}
              value={text} onChange={e => { clear(); setText(e.target.value) }} />
          </label>
          <p className="api-form-hint">
            Paste a JSON response to check its structure and values. This does not call an AI model.
          </p>
          <div className="browser-steps-header">
            <h3>Required fields</h3>
            <span>{rules.length}/30</span>
          </div>
          <p className="form-hint">
            Use top-level field names. Choose Exact value to check the contents too.
            Enter strings without quotes. For numbers, 1 and 1.0 differ in exact checks.
          </p>
          {rules.map((rule, i) => (
            <div className="browser-step-card" key={i}>
              <div className="browser-step-header">
                <h4>Field {i + 1}</h4>
                <button type="button" className="remove-step-button"
                  aria-label={'Remove field ' + (i + 1)} disabled={busy || rules.length === 1}
                  onClick={() => { clear(); setRules(rows => rows.filter((_, j) => j !== i)) }}>
                  Remove
                </button>
              </div>
              <div className="browser-step-fields">
                <label>Field name
                  <input required disabled={busy} value={rule.field} placeholder="category"
                    onChange={e => update(i, { field: e.target.value })} />
                </label>
                <label>Data type
                  <select disabled={busy} value={rule.type}
                    onChange={e => update(i, { type: e.target.value as Kind, value: '', exact: false })}>
                    {types.map(type => <option key={type} value={type}>{type}</option>)}
                  </select>
                </label>
                <label>Check
                  <select disabled={busy} value={rule.exact ? 'exact' : 'type'}
                    onChange={e => update(i, { exact: e.target.value === 'exact' })}>
                    <option value="type">Type only</option>
                    <option value="exact">Exact value</option>
                  </select>
                </label>
              </div>
              {rule.exact && rule.type !== 'null' && (
                <label style={{ marginTop: 14 }}>
                  Expected value {rule.type === 'string' ? '(plain text)' : '(JSON)'}
                  <input disabled={busy} required={rule.type !== 'string'} value={rule.value}
                    placeholder={rule.type === 'string' ? 'Leave blank to require an empty string' : rule.type}
                    onChange={e => update(i, { value: e.target.value })} />
                </label>
              )}
            </div>
          ))}
          <div className="browser-form-actions">
            <button type="button" className="add-step-button" disabled={busy || rules.length >= 30}
              onClick={() => {
                clear()
                setRules(rows => [...rows, { field: '', type: 'string', exact: false, value: '' }])
              }}>+ Add Field</button>
            <button type="submit" className="refresh-button" disabled={busy}>
              {busy ? 'Evaluating…' : 'Evaluate Response'}
            </button>
          </div>
        </form>
        {error && <div role="alert" className="error-message">{error}</div>}
        {result && (
          <div className="api-test-result" aria-live="polite">
            <div className="api-result-header">
              <h3>Evaluation #{result.run_id}</h3>
              <span className={result.passed ? 'badge passed' : 'badge failed'}>
                {result.passed ? 'Passed' : 'Failed'}
              </span>
            </div>
            {result.steps.map((step, i) => (
              <div key={i}>
                <div className="browser-step-result">
                  <span style={{ overflowWrap: 'anywhere' }}>{label(step.action)}</span>
                  <span className={step.passed ? 'success' : 'danger'}>
                    {step.passed ? 'Passed' : 'Failed'}
                  </span>
                </div>
                {step.error && <p className="danger">{step.error}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
