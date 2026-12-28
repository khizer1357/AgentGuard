import { useEffect, useRef, useState } from 'react'
import { getRun } from './api'
import type { TestRunDetails } from './api'

interface Props {
  runId: number
  onClose: () => void
}

export default function RunDetails({
  runId,
  onClose
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  const [run, setRun] = useState<TestRunDetails | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    dialog?.showModal()

    return () => {
      dialog?.close()
    }
  }, [])

  useEffect(() => {
    let active = true

    getRun(runId)
      .then(result => {
        if (active) setRun(result)
      })
      .catch(err => {
        if (active) setError(String(err))
      })

    return () => {
      active = false
    }
  }, [runId])

  return (
    <dialog
      ref={dialogRef}
      className="run-dialog"
      aria-labelledby="run-details-title"
      onCancel={event => {
        event.preventDefault()
        onClose()
      }}
    >
      <div className="dialog-header">
        <h2 id="run-details-title">
          Test Run #{runId}
        </h2>

        <button
          className="refresh-button"
          onClick={onClose}
        >
          Close
        </button>
      </div>

      {error && (
        <p className="error-message">{error}</p>
      )}

      {!run && !error && <p>Loading details...</p>}

      {run && (
        <>
          <p>Type: {run.test_type.toUpperCase()}</p>

          <p>
            Result:{' '}
            <span className={
              run.passed
                ? 'badge passed'
                : 'badge failed'
            }>
              {run.passed ? 'Passed' : 'Failed'}
            </span>
          </p>

          <p className="detail-target">
            Target: {run.target_url}
          </p>

          {run.error && (
            <p className="error-message">
              {run.error}
            </p>
          )}

          <h3>Execution Steps</h3>

          {run.steps.length === 0 && (
            <p>No individual steps recorded.</p>
          )}

          {run.steps.map(step => (
            <div
              className="detail-step"
              key={step.step_number}
            >
              <strong>
                {step.step_number}. {step.action}
              </strong>

              <span className={
                step.passed
                  ? 'badge passed'
                  : 'badge failed'
              }>
                {step.passed ? 'Passed' : 'Failed'}
              </span>

              {step.error && (
                <p className="danger">
                  {step.error}
                </p>
              )}
            </div>
          ))}

          {Object.keys(run.details).length > 0 && (
            <>
              <h3>Additional Details</h3>
              <pre>
                {JSON.stringify(run.details, null, 2)}
              </pre>
            </>
          )}
        </>
      )}
    </dialog>
  )
}