// Read-only hardware smoke check. No control commands, uploads or flash writes.
import assert from 'node:assert/strict'

const input = process.argv[2]
if (!input) throw new Error('Usage: npm run check:esp32 -- http://<device-ip>')
const base = new URL(input)
if (!['http:', 'https:'].includes(base.protocol)) throw new Error('Use an HTTP(S) device URL')

async function get(path) {
  const url = new URL(path, base)
  assert.equal(url.origin, base.origin, `External dependency: ${url}`)
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(15000) })
  const bytes = await response.arrayBuffer()
  assert.ok(response.ok, `${url}: HTTP ${response.status}`)
  return { response, text: new TextDecoder().decode(bytes) }
}

async function diagnostics() {
  const { text } = await get('/api/diagnostics')
  return JSON.parse(text)
}

const before = await diagnostics()
assert.equal(before.filesystemMounted, true, 'LittleFS is not mounted')
const { text: statusText } = await get('/api/status')
const status = JSON.parse(statusText)
assert.equal(typeof status.power, 'boolean', 'Unexpected status response')
assert.ok(['auto', 'manual'].includes(status.mode), 'Unexpected mode')
console.log(`Device: ${before.chipModel}, flash ${before.flashBytes} bytes, firmware ${before.firmwareBytes} bytes`)

// Re-download the entry point and dependency graph three times without a browser
// cache. Groups of three approximate a browser's concurrent asset requests.
for (let round = 1; round <= 3; round++) {
  const started = performance.now()
  const { response, text: html } = await get('/')
  assert.match(response.headers.get('content-type') ?? '', /text\/html/)
  assert.match(response.headers.get('cache-control') ?? '', /no-cache/)
  const paths = [...html.matchAll(/\b(?:src|href)=["']([^"']+)["']/g)].map(match => new URL(match[1], base).href)
  const seen = new Set()
  while (paths.length) {
    const batch = paths.splice(0, 3).filter(path => !seen.has(path))
    batch.forEach(path => seen.add(path))
    const resources = await Promise.all(batch.map(async path => ({ path, ...await get(path) })))
    for (const { path, response: asset, text } of resources) {
      const url = new URL(path)
      if (url.pathname.startsWith('/assets/')) {
        assert.match(asset.headers.get('cache-control') ?? '', /immutable/)
      }
      if (/\.(css|js)$/.test(url.pathname)) {
        assert.equal(asset.headers.get('content-encoding'), 'gzip', `${path} is not gzip encoded`)
        const type = url.pathname.endsWith('.css') ? /text\/css/ : /(?:application|text)\/javascript/
        assert.match(asset.headers.get('content-type') ?? '', type, `${path} has the wrong MIME type`)
      }
      if (url.pathname.endsWith('.css')) {
        for (const match of text.matchAll(/url\(\s*["']?([^\s"')]+)["']?\s*\)/g)) {
          if (!match[1].startsWith('data:')) paths.push(new URL(match[1], url).href)
        }
      }
      if (url.pathname.endsWith('.webmanifest')) {
        assert.match(asset.headers.get('content-type') ?? '', /application\/manifest\+json/)
        for (const icon of JSON.parse(text).icons ?? []) paths.push(new URL(icon.src, url).href)
      }
    }
  }
  console.log(`Cold load ${round}: ${Math.round(performance.now() - started)} ms, ${seen.size} dependencies`)
  await new Promise(resolve => setTimeout(resolve, 2000))
}
const missing = await fetch(new URL('/assets/missing-file.js', base), { signal: AbortSignal.timeout(15000) })
await missing.arrayBuffer()
assert.equal(missing.status, 404, 'Missing assets must return 404, not the dashboard HTML')
const after = await diagnostics()
assert.ok(after.uptimeMs >= before.uptimeMs, 'The device may have rebooted during the check')
console.table([before, after].map((sample, index) => ({
  sample: index ? 'after' : 'before',
  freeHeapBytes: sample.freeHeapBytes,
  minFreeHeapBytes: sample.minFreeHeapBytes,
  largestFreeBlockBytes: sample.largestFreeBlockBytes,
  maxLoopGapMs: sample.maxLoopGapUs / 1000,
  maxHttpHandleMs: sample.maxHttpHandleUs / 1000,
  uptimeMs: sample.uptimeMs,
})))
console.log('HTTP checks passed. Observe LED smoothness and PIR response on the board; timing values are cumulative since boot.')
