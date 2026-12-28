import { useEffect, useState } from 'react'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from 'recharts'

import { getRegressionHistory } from './api'
import type { RegressionRecord } from './api'

interface Props {
  revision: number
}

export default function PerformancePanel({
  revision
}: Props) {

  const [history, setHistory] = useState<RegressionRecord[]>([])
  const [selectedCase, setSelectedCase] = useState<number | null>(null)
  const [completedRevision, setCompletedRevision] = useState(-1)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    getRegressionHistory()
      .then(data => {
        if (active) {
          setHistory(data)
          setError(null)
        }
      })
      .catch(err => {
        if (active) setError(String(err))
      })
      .finally(() => {
        if (active) setCompletedRevision(revision)
      })

    return () => {
      active = false
    }
  }, [revision])

  const cases = Array.from(
    new Map(
      history.map(item => [
        item.test_case_id,
        {
          id: item.test_case_id,
          name: item.test_name
        }
      ])
    ).values()
  )

  const currentCase =
    cases.find(item => item.id === selectedCase) ??
    cases[0]

  const selectedHistory = history
    .filter(item => item.test_case_id === currentCase?.id)
    .reverse()

  const chartData = selectedHistory
    .filter(item => item.latency_seconds !== null)
    .map(item => ({
      run: `#${item.run_id}`,
      latencyMs: Math.round(
        (item.latency_seconds ?? 0) * 1000
      )
    }))

  const regressions = selectedHistory.filter(item =>
    item.status_regression || item.latency_regression
  )

  return (
    <section>
      <h2 className="section-title">
        Performance & Regressions
      </h2>

      <div className="performance-card">

        <div className="performance-header">
          <h3>Test Case History</h3>

          <select
            className="case-select"
            aria-label="Select test case"
            value={currentCase?.id ?? ''}
            onChange={event =>
              setSelectedCase(Number(event.target.value))
            }
          >
            {cases.map(item => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </div>

        {completedRevision !== revision ? (
          <p>Loading performance data...</p>
        ) : error ? (
          <p className="error-message">{error}</p>
        ) : (
          <>
            {chartData.length > 0 ? (

              <ResponsiveContainer
                width="100%"
                height={280}
              >
                <LineChart data={chartData}>
                  <CartesianGrid
                    stroke="#27374c"
                    strokeDasharray="4 4"
                    vertical={false}
                  />

                  <XAxis
                    dataKey="run"
                    tick={{ fill: '#9aaac0' }}
                    axisLine={false}
                  />

                  <YAxis
                    unit=" ms"
                    width={75}
                    tick={{ fill: '#9aaac0' }}
                    axisLine={false}
                  />

                  <Tooltip
                    contentStyle={{
                      background: '#192639',
                      border: '1px solid #37475d',
                      borderRadius: '8px',
                      color: '#e9eef5'
                    }}
                    labelStyle={{ color: '#e9eef5' }}
                  />

                  <Line
                    type="linear"
                    dataKey="latencyMs"
                    name="Response time (ms)"
                    stroke="#60a5fa"
                    strokeWidth={3}
                    dot={{ r: 4 }}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>

            ) : (
              <p>No latency measurements for this test case.</p>
            )}

            <h3 className="regression-title">
              Regression Alerts
            </h3>

            {regressions.length === 0 && (
              <p className="success">
                No regressions detected in the displayed history.
              </p>
            )}

            {regressions.map(item => (
              <div
                className="regression-alert"
                key={item.run_id}
              >
                <strong>Run #{item.run_id}</strong>

                {item.status_regression && (
                  <p>Functional regression detected</p>
                )}

                {item.latency_regression && (
                  <p>
                    Latency increased by{' '}
                    {item.latency_change_percent}%
                  </p>
                )}
              </div>
            ))}
          </>
        )}
      </div>
    </section>
  )
}