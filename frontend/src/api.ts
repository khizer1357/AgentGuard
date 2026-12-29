export type TestType = 'api' | 'browser' | 'llm'

export interface TestSummary {
  test_type: TestType
  total_tests: number
  passed_tests: number
  failed_tests: number
  pass_rate: number
  avg_latency: number | null
  p95_latency: number | null
}

export interface TestRun {
  id: number
  test_type: TestType
  target_url: string
  passed: boolean
  actual_status: number | null
  latency_seconds: number | null
  executed_at: string
}

async function request<T>(
  path: string,
  options?: RequestInit
): Promise<T> {
  const response = await fetch(`/api${path}`, options)

  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`)
  }

  return response.json()
}

export function getSummary() {
  return request<TestSummary[]>('/analytics/summary')
}

export function getRuns(limit = 20, offset = 0) {
  return request<TestRun[]>(
    `/runs?limit=${limit}&offset=${offset}`
  )
}

export interface TestStep {
    step_number: number
    action: string
    passed: boolean
    error: string | null
  }
  
  export interface TestRunDetails extends TestRun {
    test_case_id: number | null
    error: string | null
    screenshot: string | null
    details: Record<string, unknown>
    steps: TestStep[]
  }
  
  export function getRun(runId: number) {
    return request<TestRunDetails>(`/runs/${runId}`)
  }

  export interface TestSuite {
    id: number
    name: string
    description: string | null
    total_cases: number
    created_at: string
  }
  
  export interface SuiteRunResult {
    suite_id: number
    total_tests: number
    passed_tests: number
    failed_tests: number
    pass_rate: number
    required_pass_rate: number
    quality_gate_passed: boolean
    results: {
      run_id: number
      test_case_id: number
      test_name: string
      passed: boolean
    }[]
  }
  
  export function getSuites() {
    return request<TestSuite[]>('/suites')
  }
  
  export function runSuite(suiteId: number) {
    return request<SuiteRunResult>(
      `/suites/${suiteId}/run?min_pass_rate=95`,
      { method: 'POST' }
    )
  }

  export interface RegressionRecord {
    run_id: number
    test_case_id: number
    test_name: string
    previous_run_id: number | null
    passed: boolean
    previous_passed: boolean | null
    latency_seconds: number | null
    previous_latency: number | null
    latency_change_percent: number | null
    status_regression: boolean
    latency_regression: boolean
    executed_at: string
  }
  
  export function getRegressionHistory() {
    return request<RegressionRecord[]>(
      '/analytics/regressions?limit=200'
    )
  }

  export type HTTPMethod =
  | 'GET'
  | 'POST'
  | 'PUT'
  | 'PATCH'
  | 'DELETE'

export interface APITestRequest {
  url: string
  method: HTTPMethod
  expected_status: number
  max_latency: number
  expected_json: Record<string, unknown> | null
  payload: Record<string, unknown> | null
}

export interface APITestResult {
  url: string
  run_id: number
  passed: boolean
  expected_status?: number
  actual_status?: number
  latency?: number
  max_latency?: number
  status_passed?: boolean
  latency_passed?: boolean
  json_passed?: boolean | null
  error?: string
}

export async function executeApiTest(
  configuration: APITestRequest
): Promise<APITestResult> {

  const response = await fetch('/api/tests/api', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(configuration)
  })

  if (!response.ok) {
    const data = await response.json().catch(() => null)

    throw new Error(
      typeof data?.detail === 'string'
        ? data.detail
        : `API test request failed: ${response.status}`
    )
  }

  return response.json()
}

export type BrowserAction =
  | 'fill'
  | 'click'
  | 'press'
  | 'check_text'

export interface BrowserStep {
  action: BrowserAction
  selector?: string
  value?: string
}

export interface BrowserTestRequest {
  url: string
  steps: BrowserStep[]
}

export interface BrowserTestResult {
  url: string
  run_id: number
  passed: boolean
  steps: {
    action: string
    passed: boolean
    error?: string
  }[]
  error?: string
  screenshot?: string | null
}

export async function executeBrowserTest(
  configuration: BrowserTestRequest
): Promise<BrowserTestResult> {

  const response = await fetch('/api/tests/browser', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(configuration)
  })

  if (!response.ok) {
    const data = await response.json().catch(() => null)

    throw new Error(
      typeof data?.detail === 'string'
        ? data.detail
        : `Browser test request failed: ${response.status}`
    )
  }

  return response.json()
}

// Test Suite Management

export interface CreateSuiteRequest {
    name: string
    description?: string
  }
  
  export type CreateTestCaseRequest =
    | {
        name: string
        test_type: 'api'
        configuration: APITestRequest
      }
    | {
        name: string
        test_type: 'browser'
        configuration: BrowserTestRequest
      }
  
  export interface SavedTestCase {
    id: number
    suite_id: number
    name: string
    test_type: 'api' | 'browser'
    configuration: APITestRequest | BrowserTestRequest
  }
  
  async function submitRequest<T>(
    path: string,
    body: unknown
  ): Promise<T> {
    const response = await fetch(`/api${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    })
  
    if (!response.ok) {
      const data = await response.json().catch(() => null)
  
      throw new Error(
        typeof data?.detail === 'string'
          ? data.detail
          : `Request failed: ${response.status}`
      )
    }
  
    return response.json()
  }
  
  export function createSuite(
    configuration: CreateSuiteRequest
  ) {
    return submitRequest<{
      id: number
      name: string
    }>('/suites', configuration)
  }
  
  export function saveTestCase(
    suiteId: number,
    configuration: CreateTestCaseRequest
  ) {
    return submitRequest<{
      id: number
      name: string
    }>(
      `/suites/${suiteId}/cases`,
      configuration
    )
  }
  
  export function getSuiteCases(suiteId: number) {
    return request<SavedTestCase[]>(
      `/suites/${suiteId}/cases`
    )
  }
  
  export function runSavedCase(caseId: number) {
    return request<APITestResult | BrowserTestResult>(
      `/cases/${caseId}/run`,
      {
        method: 'POST'
      }
    )
  }