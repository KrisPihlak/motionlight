import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'

// Leave space for LittleFS metadata in the default 0x160000-byte partition.
export const MAX_PAYLOAD_BYTES = 1024 * 1024
const COMPRESS = /\.(js|css)$/i

async function collectFiles(root, directory = root) {
  const files = []
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isSymbolicLink()) throw new Error(`Symlinks are not supported: ${path}`)
    if (entry.isDirectory()) files.push(...await collectFiles(root, path))
    else if (entry.isFile()) files.push(relative(root, path).replaceAll('\\', '/'))
  }
  return files.sort()
}

export async function prepareLittleFs({ distDir, dataDir, maxBytes = MAX_PAYLOAD_BYTES }) {
  const files = await collectFiles(distDir)
  if (!files.includes('index.html')) throw new Error('dist/index.html is missing; run npm run build first')
  const output = []
  for (const path of files) {
    // Only expose files served by the firmware. Never upload maps or local config.
    if (!(path === 'index.html' || path === 'favicon.svg' || path === 'manifest.webmanifest'
      || path.startsWith('assets/') || path.startsWith('icons/')) || /\.(map|gz)$/i.test(path)) {
      throw new Error(`Unexpected production file: ${path}`)
    }
    const original = await readFile(join(distDir, path))
    if (/\.(html|css)$/i.test(path)) {
      const source = original.toString('utf8')
      // Runtime HTML and CSS dependencies must be local, including fonts.
      if (/(?:\b(?:src|href)\s*=\s*["']\s*|url\(\s*["']?\s*|@import\s*["']\s*)(?:https?:)?\/\//i.test(source)) {
        throw new Error(`External dependency in ${path}; bundle it locally before uploading`)
      }
    }
    const compressed = COMPRESS.test(path)
    output.push({ path: path + (compressed ? '.gz' : ''),
      bytes: compressed ? gzipSync(original, { level: 9 }) : original,
      originalBytes: original.length })
  }
  const payloadBytes = output.reduce((sum, file) => sum + file.bytes.length, 0)
  if (payloadBytes > maxBytes) {
    throw new Error(`Dashboard needs ${payloadBytes} bytes; payload budget is ${maxBytes}. Check the partition before raising it.`)
  }
  // All validation precedes replacing the generated data directory.
  const target = resolve(dataDir)
  const source = resolve(distDir)
  if (target === source || source.startsWith(target + '/') || source.startsWith(target + '\\')) {
    throw new Error('The output directory must not contain dist')
  }
  await rm(target, { recursive: true, force: true })
  for (const file of output) {
    const destination = join(target, file.path)
    await mkdir(dirname(destination), { recursive: true })
    await writeFile(destination, file.bytes)
  }
  return {
    originalBytes: output.reduce((sum, file) => sum + file.originalBytes, 0),
    payloadBytes,
    budgetBytes: maxBytes,
    files: output.map(file => ({ path: file.path, bytes: file.bytes.length })),
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const webRoot = fileURLToPath(new URL('../', import.meta.url))
  const repoRoot = resolve(webRoot, '..')
  const dataDir = join(repoRoot, 'firmware/Motionlight/data')
  const report = await prepareLittleFs({ distDir: join(webRoot, 'dist'), dataDir })
  await mkdir(join(repoRoot, 'build'), { recursive: true })
  await writeFile(join(repoRoot, 'build/esp32-assets.json'), JSON.stringify(report, null, 2) + '\n')
  console.log(`LittleFS files: ${dataDir}`)
  console.log(`${report.originalBytes} bytes built -> ${report.payloadBytes} bytes to upload (${report.files.length} files)`)
  console.log(`Payload budget: ${report.budgetBytes} bytes; filesystem metadata is additional.`)
  console.log('Next: upload the firmware and use Arduino IDE: Upload LittleFS to Pico/ESP8266/ESP32.')
}
