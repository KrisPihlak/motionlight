import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createServer } from 'node:http'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { test } from 'node:test'

const run = promisify(execFile)
const checker = fileURLToPath(new URL('./check-esp32.mjs', import.meta.url))

async function fixture(t, { omitGzipHeader = false } = {}) {
  const visited = new Set()
  const server = createServer((request, response) => {
    visited.add(request.url)
    const json = data => { response.setHeader('Content-Type', 'application/json'); response.end(JSON.stringify(data)) }
    response.setHeader('Cache-Control', 'no-store')
    if (request.url === '/api/status') return json({ power: false, mode: 'auto' })
    if (request.url === '/api/diagnostics') return json({
      chipModel: 'test fixture', flashBytes: 4194304, firmwareBytes: 1000000,
      filesystemMounted: true, freeHeapBytes: 150000, minFreeHeapBytes: 140000,
      largestFreeBlockBytes: 100000, maxLoopGapUs: 30000, maxHttpHandleUs: 20000, uptimeMs: 10000,
    })
    if (request.url === '/') {
      response.setHeader('Content-Type', 'text/html')
      response.setHeader('Cache-Control', 'no-cache')
      return response.end('<link href="/manifest.webmanifest" rel="manifest"><link href="/assets/style-hash.css" rel="stylesheet"><script src="/assets/app-hash.js"></script>')
    }
    if (request.url === '/manifest.webmanifest') {
      response.setHeader('Content-Type', 'application/manifest+json')
      return response.end(JSON.stringify({ icons: [{ src: '/icons/icon.png' }] }))
    }
    if (request.url === '/icons/icon.png') return response.end(Buffer.from([0, 1, 2]))
    response.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
    if (request.url === '/assets/font-hash.woff2') return response.end(Buffer.from([0, 1, 2]))
    if (['/assets/style-hash.css', '/assets/app-hash.js'].includes(request.url)) {
      response.setHeader('Content-Type', request.url.endsWith('.css') ? 'text/css' : 'application/javascript')
      if (!omitGzipHeader) response.setHeader('Content-Encoding', 'gzip')
      return response.end(gzipSync(request.url.endsWith('.css')
        ? '@font-face{src:url(/assets/font-hash.woff2)}' : 'console.log("dashboard")'))
    }
    response.writeHead(404)
    response.end('{"error":"Not found"}')
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections() }))
  return { url: `http://127.0.0.1:${server.address().port}`, visited }
}

test('hardware checker follows CSS dependencies and reports three cold loads', async t => {
  const { url, visited } = await fixture(t)
  const { stdout } = await run(process.execPath, [checker, url], { timeout: 20000 })
  assert.match(stdout, /Cold load 3:/)
  assert.match(stdout, /HTTP checks passed/)
  assert.ok(visited.has('/assets/font-hash.woff2'))
  assert.ok(visited.has('/icons/icon.png'))
  assert.ok(visited.has('/assets/missing-file.js'))
})

test('hardware checker fails when gzip response headers are missing', async t => {
  const { url } = await fixture(t, { omitGzipHeader: true })
  await assert.rejects(run(process.execPath, [checker, url], { timeout: 20000 }), error => {
    assert.match(error.stderr, /not gzip encoded/)
    return true
  })
})
