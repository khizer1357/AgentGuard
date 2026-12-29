import {useEffect, useState} from 'react'

type Row = {
  id:number, test_type:string, test_name:string|null, test_case_id:number|null,
  passed:boolean, executed_at:string, target_url:string, latency_seconds:number|null,
  error:string|null, steps:{action:string, passed:boolean, error?:string}[],
  details:{status_passed?:boolean, latency_passed?:boolean, json_passed?:boolean, actual_status?:number}
}
const ms = (r:Row) => r.latency_seconds == null ? '—' : Math.round(1000*r.latency_seconds)+' ms'
function badge(ok:boolean) {
  return <span className={ok?'badge passed':'badge failed'}>{ok?'Passed':'Failed'}</span>
}
export function RunDetails({runId,onClose}:{runId:number,onClose:()=>void}) {
  const [row,set] = useState<Row|null>(null)
  const [error,fail] = useState(false)
  useEffect(()=>{
    void fetch('/api/runs/'+runId).then(async r=>r.ok ? set(await r.json()) : fail(true)).catch(()=>fail(true))
  },[runId])
  return <section className="api-form-card" aria-label="Test run details">
    <div className="ag-row"><h2>Run #{runId}</h2><button className="add-step-button" onClick={onClose}>Close</button></div>
    {error && <p role="alert">Run no longer available in this tab.</p>}
    {row && <>
      <div className="ag-row"><strong>{row.test_name || row.test_type.toUpperCase()}</strong>{badge(row.passed)}</div>
      <p>{row.test_type==='llm'?'Submitted JSON':row.target_url}</p>
      {row.test_type==='api' && <>
        <p>HTTP {row.details.actual_status ?? 'unavailable'} · {ms(row)}</p>
        {(['status_passed','latency_passed','json_passed'] as const).map((key,i)=>{
          const value=row.details[key]
          return typeof value==='boolean' && <div className="ag-row" key={key}>{['Status','Response time','JSON'][i]}{badge(value)}</div>
        })}
      </>}
      {row.steps.map((s,i)=><div key={i}><div className="ag-row">{i+1}. {s.action.replaceAll('_',' ')}{badge(s.passed)}</div>
        {s.error && <p className="danger">{s.error}</p>}</div>)}
      {row.error && <p className="danger">{row.error}</p>}
    </>}
  </section>
}
export function PerformancePanel({revision}:{revision:number}) {
  const [rows,set] = useState<Row[]>([])
  const [chosen,select] = useState('')
  useEffect(()=>{
    let active=true
    void fetch('/api/analytics/regressions').then(r=>r.json()).then(data=>{if(active)set(data)})
    return ()=>{active=false}
  },[revision])
  const options = new Map(rows.map(r=>[String(r.test_case_id),r.test_name]))
  const id = options.has(chosen)?chosen:String(rows[0]?.test_case_id)
  const history=rows.filter(r=>String(r.test_case_id)===id).reverse()
  const max=Math.max(.001,...history.map(r=>r.latency_seconds??0))
  const regressions=history.filter((r,i)=>i>0 && history[i-1].passed && !r.passed)
  return <section className="api-form-card">
    {!rows.length?<p>Run a saved test in <a href="#suites">Test Suites</a> to track its performance here.</p>:<>
      <label>Saved test<select value={id} onChange={e=>select(e.target.value)}>
        {[...options].map(([key,title])=><option key={key} value={key}>#{key} · {title}</option>)}
      </select></label>
      <h3>Regression alerts</h3>
      {regressions.length ? regressions.map(r=><p key={r.id} className="danger">Run #{r.id} failed after a passing run.</p>) :
        <p>No pass to fail changes in this history.</p>}
      <h3>Run history</h3>
      {history.map((r,i)=>{
        const prev=history[i-1]?.latency_seconds
        const diff=prev!=null && r.latency_seconds!=null ? Math.round((r.latency_seconds-prev)*1000) : null
        return <div key={r.id}>
          <div className="ag-row"><span>#{r.id} · {new Date(r.executed_at).toLocaleTimeString()}</span>
            {r.latency_seconds!=null && <span>{ms(r)} {diff!=null && '('+(diff>0?'+':'')+diff+' ms)'}</span>}
            {badge(r.passed)}</div>
          {r.latency_seconds!=null && <div className="progress-track"><div className="progress-fill"
            style={{width:(100*r.latency_seconds/max)+'%',background:r.passed?'#34d399':'#f87171'}}/></div>}
        </div>
      })}
    </>}
  </section>
}
