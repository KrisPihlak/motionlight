import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { prepareLittleFs } from './prepare-littlefs.mjs'

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'motionlight-littlefs-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const distDir = join(root, 'dist')
  const dataDir = join(root, 'data')
  await mkdir(join(distDir, 'assets'), { recursive: true })
  await writeFile(join(distDir, 'index.html'), '<script src="/assets/app-hash.js"></script>')
  return { distDir, dataDir }
}

test('prepares gzip-only JS/CSS, preserves binary assets and removes old hashes', async t => {
  const options = await fixture(t)
  const js = 'console.log("local dashboard");'.repeat(100)
  const css = 'body { color: red; }'.repeat(100)
  const font = Buffer.from([0, 1, 2, 255])
  await writeFile(join(options.distDir, 'assets/app-hash.js'), js)
  await writeFile(join(options.distDir, 'assets/app-hash.css'), css)
  await writeFile(join(options.distDir, 'assets/font-hash.woff2'), font)
  await mkdir(options.dataDir)
  await writeFile(join(options.dataDir, 'stale.js.gz'), 'old build')
  const report = await prepareLittleFs(options)
  assert.ok(report.payloadBytes < report.originalBytes)
  assert.equal(gunzipSync(await readFile(join(options.dataDir, 'assets/app-hash.js.gz'))).toString(), js)
  assert.equal(gunzipSync(await readFile(join(options.dataDir, 'assets/app-hash.css.gz'))).toString(), css)
  assert.deepEqual(await readFile(join(options.dataDir, 'assets/font-hash.woff2')), font)
  assert.deepEqual((await readdir(options.dataDir)).sort(), ['assets', 'index.html'])
  assert.deepEqual((await readdir(join(options.dataDir, 'assets'))).sort(),
    ['app-hash.css.gz', 'app-hash.js.gz', 'font-hash.woff2'])
})

test('rejects oversized payloads without replacing the previous upload folder', async t => {
  const options = await fixture(t)
  await mkdir(options.dataDir)
  await writeFile(join(options.dataDir, 'keep.txt'), 'previous build')
  await assert.rejects(prepareLittleFs({ ...options, maxBytes: 1 }), /payload budget/)
  assert.equal(await readFile(join(options.dataDir, 'keep.txt'), 'utf8'), 'previous build')
})

test('rejects external HTML and CSS dependencies', async t => {
  const options = await fixture(t)
  await writeFile(join(options.distDir, 'index.html'), '<link href="https://fonts.googleapis.com/font.css">')
  await assert.rejects(prepareLittleFs(options), /External dependency/)
  await writeFile(join(options.distDir, 'index.html'), '<div id="app"></div>')
  await writeFile(join(options.distDir, 'assets/style.css'), '@font-face{src:url(//example.com/font.woff2)}')
  await assert.rejects(prepareLittleFs(options), /External dependency/)
})

test('rejects missing entry points and unexpected files', async t => {
  const options = await fixture(t)
  await rm(join(options.distDir, 'index.html'))
  await assert.rejects(prepareLittleFs(options), /index.html is missing/)
  await writeFile(join(options.distDir, 'index.html'), '<div id="app"></div>')
  await writeFile(join(options.distDir, 'secrets.h'), 'not a frontend asset')
  await assert.rejects(prepareLittleFs(options), /Unexpected production file/)
})
