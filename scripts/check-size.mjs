// Checks what a player downloads before the game can start (Smaller first download 2).
// Run after `npm run build`: `npm run size`. Fails when the main script or the whole first load
// grows past its budget; the budgets live in the `sizeBudget` section of package.json.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const dist = 'dist'
const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const budget = pkg.sizeBudget
const html = readFileSync(join(dist, 'index.html'), 'utf8')

// Everything index.html fetches straight away: the entry script, preloaded scripts and styles.
const base = '/Procedural_Park/'
const files = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map((m) =>
  m[1].startsWith(base) ? m[1].slice(base.length) : m[1]
)
const entry = html.match(/<script[^>]+type="module"[^>]+src="([^"]+)"/)?.[1]?.slice(base.length)

const kb = (bytes) => `${(bytes / 1000).toFixed(1)} kB`
const sized = (path) => {
  const bytes = readFileSync(join(dist, path))
  return { path, raw: bytes.length, gzip: gzipSync(bytes).length }
}
const first = [{ path: 'index.html', ...sized('index.html') }, ...files.map(sized)]

console.log('First load (fetched before the game starts):')
for (const f of first) console.log(`  ${f.path.padEnd(40)} ${kb(f.raw).padStart(10)}  ${kb(f.gzip).padStart(9)} gzip`)
const total = first.reduce((sum, f) => sum + f.gzip, 0)
console.log(`  ${'total'.padEnd(40)} ${''.padStart(10)}  ${kb(total).padStart(9)} gzip`)

const main = first.find((f) => f.path === entry)
const problems = []
if (!main) problems.push('could not find the entry script in dist/index.html')
else if (main.raw > budget.mainScriptBytes)
  problems.push(`main script is ${kb(main.raw)}, over its ${kb(budget.mainScriptBytes)} budget`)
if (total > budget.firstLoadGzipBytes)
  problems.push(`first load is ${kb(total)} gzipped, over its ${kb(budget.firstLoadGzipBytes)} budget`)

if (problems.length > 0) {
  for (const p of problems) console.error(`✗ ${p}`)
  console.error('Load the new code on first use with import(), or raise the budget in package.json on purpose.')
  process.exit(1)
}
console.log(`✓ within budget (main script ${kb(budget.mainScriptBytes)}, first load ${kb(budget.firstLoadGzipBytes)} gzip)`)
