import { readFileSync, writeFileSync } from 'node:fs'

const path = 'src/Site.tsx'
let text = readFileSync(path, 'utf8')
for (const [from, to] of [
  [/<a href="#overview"[^>]*>Launch Dashboard/, '<a href="#overview">Try Demo'],
  ['<a href="#guide">Try the demo</a>', '<a href="/signin.html">Sign In</a>'],
  ['<a href="#about">About</a>', '<a href="#about">About</a><a href="/signin.html">Sign In</a>'],
  ['Turn a plain English description into a browser test. Review the steps, run them on an approved site and see exactly where a check failed.',
   'Run a sample browser test, check an API or validate AI output. Sign in as the owner to manage saved tests and review past runs.'],
  ['Start with a template, build steps by hand or review a draft from Gemini.',
   'Create a task in Chromium and verify the text that appears.']
]) {
  const changed = text.replace(from, to)
  if (changed === text && String(from).includes('href')) throw new Error('Unexpected landing markup: ' + from)
  text = changed
}
writeFileSync(path, text)
