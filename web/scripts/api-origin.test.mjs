import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { build } from 'vite'

for (const dev of [false, true]) {
  test(`API default uses ${dev ? 'the development device' : 'the browser origin'}`, async t => {
    const previousWindow = globalThis.window
    globalThis.window = { location: { origin: 'http://smartled.local' } }
    t.after(() => {
      if (previousWindow === undefined) delete globalThis.window
      else globalThis.window = previousWindow
    })
    const result = await build({
      configFile: false,
      logLevel: 'silent',
      define: { 'import.meta.env.DEV': String(dev) },
      resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } },
      build: {
        write: false,
        minify: false,
        lib: { entry: fileURLToPath(new URL('../src/services/esp32Api.ts', import.meta.url)), formats: ['es'] },
      },
    })
    const outputs = (Array.isArray(result) ? result : [result]).flatMap(result => result.output)
    const code = outputs.find(output => output.type === 'chunk').code
    const api = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)
    assert.equal(api.DEFAULT_BASE_URL, dev ? 'http://192.168.0.19' : 'http://smartled.local')
    assert.equal(api.encodeControlParams({ power: true, color: '#ff8800' }).toString(), 'power=1&color=%23FF8800')
  })
}
