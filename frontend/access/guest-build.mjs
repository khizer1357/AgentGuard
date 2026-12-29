import {readFileSync, writeFileSync} from 'node:fs'
function change(file, from, to) {
  const path = 'src/'+file
  const source = readFileSync(path,'utf8')
  if (!source.includes(from)) throw Error('Unexpected source in '+file+' for '+from)
  writeFileSync(path, source.replace(from,to))
}
change('main.tsx','import ', "import './guest.mjs'\nimport ")
change('App.tsx','<main id="ag-main" tabIndex={-1}>',`<main id="ag-main" tabIndex={-1}>
  <div style={{marginBottom:20,fontSize:14,color:'#b7c8df',lineHeight:1.6}}>
    <strong style={{color:'#93c5fd'}}>Public demo</strong> · Use sample data. Suites and the last 100 runs clear on reload. <a href="/signin.html">Owner sign in</a>
    {page === 'browser' && <p>2 Gemini drafts per network daily, subject to a shared limit. Up to 2 browser runs per minute and 12 daily. Try either template below.</p>}
    {page === 'api' && <p>Use https://jsonplaceholder.typicode.com/posts/1 or try users and todos with IDs 1–10. Simulate POST on /posts or PUT, PATCH and DELETE on /posts/1. Use sample data only.</p>}
    {page === 'suites' && <p>Up to 10 tests per suite. Each test uses its usual demo allowance. Run up to 2 browser and 6 API tests per minute.</p>}
  </div>`)
change('AiBrowserDraft.tsx','<details className="template-panel">','<details open className="template-panel">')
change('AiBrowserDraft.tsx','Generate with AI (optional)','Generate with Gemini')
change('BrowserTestForm.tsx',"import { browserTemplates } from './browserTemplates'",`
const browserTemplates: {id:string, name:string, description:string, url:string, steps:BrowserStep[]}[] = [
  {id:'todo-demo', name:'Todo Demo', url:'https://demo.playwright.dev/todomvc/',
   description:'Add tasks with input.new-todo, press Enter and verify text. Click .toggle to complete a task.',
   steps:[{action:'fill',selector:'input.new-todo',value:'Buy groceries'},
          {action:'press',selector:'input.new-todo',value:'Enter'},
          {action:'check_text',value:'Buy groceries'}]},
  {id:'feedback',name:'Feedback Form',url:'https://sample.invalid/feedback',
   description:'Built-in Chromium sample. Fill #message, click #submit and verify “Sent Hello”. Click #reset to clear.',
   steps:[{action:'fill',selector:'#message',value:'Hello'},
          {action:'click',selector:'#submit'},
          {action:'check_text',value:'Sent Hello'}]}
]`)
change('Site.tsx','Run a sample browser test, check an API or validate AI output. Sign in as the owner to manage saved tests and review past runs.',
'Draft a browser test with Gemini, check an API and run a suite. Try the full dashboard with temporary sample data.')
change('App.tsx',"import RunDetails from './RunDetails'", "import {RunDetails} from './GuestReports'")
change('App.tsx',"import PerformancePanel from './PerformancePanel'", "import {PerformancePanel} from './GuestReports'")
change('AiBrowserDraft.tsx',"'Create a task called Buy groceries and verify that Buy groceries appears on the page.'",
  "url === 'https://sample.invalid/feedback' ? 'Fill the message with Hello, click Submit and verify Sent Hello.' : 'Create a task called Buy groceries and verify that Buy groceries appears on the page.'")
