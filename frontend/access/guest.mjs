// Installed only in the visitor bundle. Closing or reloading the tab discards all records.
export function workspace(send, origin) {
  const runs = [], suites = [], cases = []
  let next = 1
  const json = (value, status = 200) => new Response(JSON.stringify(value), {
    status, headers: {'Content-Type':'application/json'}
  })
  const fail = (detail, status = 400) => json({detail}, status)
  const now = () => new Date().toISOString()
  function summary(type) {
    const set = runs.filter(r => r.test_type === type)
    const passed = set.filter(r => r.passed).length
    const times = set.map(r => r.latency_seconds).filter(Number.isFinite).sort((a,b) => a-b)
    return {
      test_type:type, total_tests:set.length, passed_tests:passed, failed_tests:set.length-passed,
      pass_rate:set.length ? +(100*passed/set.length).toFixed(2) : 0,
      avg_latency:times.length ? times.reduce((a,b) => a+b,0)/times.length : null,
      p95_latency:times[Math.ceil(times.length*.95)-1] ?? null
    }
  }
  async function run(type, config, saved) {
    if (!['browser','llm','api'].includes(type)) return fail('Unknown test type.')
    const response = await send('/api/tests/'+type, {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(config)
    })
    if (!response.ok) return response
    const data = await response.json()
    const id = next++
    const test_case_id = saved?.id ?? null
    const test_name = saved?.name ?? null
    const target_url = type === 'llm' ? 'evaluation://submitted-response' : config.url
    runs.unshift({id, run_id:id, test_type:type, target_url, test_case_id, test_name,
      passed:data.passed, latency_seconds:data.latency ?? null, executed_at:now(),
      steps:data.steps || [], error:data.error ?? null, details:data, status_code:data.actual_status ?? null})
    runs.splice(100)
    return json({...data,run_id:id,test_case_id,test_name,url:target_url})
  }
  return async function guest(input, init) {
    const url = new URL(input instanceof Request ? input.url : input, origin)
    if (url.origin !== origin || !url.pathname.startsWith('/api/')) return send(input,init)
    const path = url.pathname.slice(5).replace(/\/$/,'')
    const q = url.searchParams
    const method = (init?.method || input.method || 'GET').toUpperCase()
    if (['health','tests/browser/generate'].includes(path)) return send(input,init)
    const raw = init?.body ?? (input instanceof Request ? await input.clone().text() : '')
    const body = raw ? JSON.parse(raw) : {}
    const [kind, key, op] = path.split('/')
    const id = Number(key)
    const selected = cases.filter(c => c.suite_id === id)
    const suite = suites.find(s => s.id === id)
    if (method === 'GET') {
      if (path === 'analytics/summary') return json(['api','browser','llm'].map(summary))
      if (path === 'analytics/regressions') return json(runs.filter(r => r.test_case_id))
      if (path === 'runs') {
        const start = Number(q.get('offset') || 0)
        return json(runs.slice(start,start+Number(q.get('limit') || 20)))
      }
      if (kind === 'runs') {
        const r = runs.find(r => r.id === id)
        return r ? json(r) : fail('Run no longer in this tab.',404)
      }
      if (path === 'suites') return json(suites)
      if (suite && op === 'cases') return json(selected)
    }
    if (method === 'POST') {
      if (kind === 'tests') return run(key,body)
      if (path === 'suites' || (suite && op === 'cases')) {
        const name = body.name?.trim()
        if (!name || name.length > 100) return fail('Enter a name up to 100 characters.')
        if ((suite ? selected : suites).some(s => s.name === name)) return fail('Name already in use.',409)
        if (suites.length >= 20 && !suite) return fail('This tab holds 20 suites.')
        if (suite && selected.length >= 10) return fail('This suite holds 10 tests.')
        const item = {...body, name, id:next++, created_at:now()}
        if (suite) {
          item.suite_id = id
          cases.push(item)
          suite.total_cases++
        } else {
          item.total_cases = 0
          suites.unshift(item)
        }
        return json(item,201)
      }
      if (kind === 'cases' && op === 'run') {
        const c = cases.find(c => c.id === id)
        return c ? run(c.test_type,c.configuration,c) : fail('Case missing.',404)
      }
      if (kind === 'suites' && suite && op === 'run') {
        if (!selected.length) return fail('Save a test in this suite first.')
        const results = []
        for (const c of selected) {
          const res = await run(c.test_type,c.configuration,c)
          if (!res.ok) return res
          results.push(await res.json())
        }
        const total = results.length, passed = results.filter(r => r.passed).length
        const rate = 100*passed/total, threshold = Number(q.get('min_pass_rate') ?? 95)
        return json({suite_id:id,total_tests:total,passed_tests:passed,failed_tests:total-passed,
          pass_rate:+rate.toFixed(2),required_pass_rate:threshold,quality_gate_passed:rate>=threshold,results})
      }
    }
    return fail('This action is unavailable in the demo.',404)
  }
}
if (typeof window !== 'undefined') window.fetch = workspace(window.fetch.bind(window), window.location.origin)
