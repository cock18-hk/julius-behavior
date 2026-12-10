import { createWriteStream } from 'node:fs'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const pack = JSON.parse(await readFile(new URL('../src/behavior/picture-pack.json', import.meta.url), 'utf8'))
const root = join(here, '..', 'models', 'picture', pack.repo)
const remote = `https://huggingface.co/${pack.repo}/resolve/main/`

for (const file of pack.files) {
  const dest = join(root, file.path)
  await mkdir(dirname(dest), { recursive: true })
  let size = 0
  try {
    size = (await stat(dest)).size
  } catch {
    size = 0
  }
  if (size === file.bytes) {
    console.log('ok', file.path)
    continue
  }
  console.log('get', file.path)
  const res = await fetch(remote + file.path, { headers: { 'User-Agent': 'julius-picture-pack' } })
  if (!res.ok || !res.body) throw new Error(`${file.path} ${res.status}`)
  await pipeline(Readable.fromWeb(res.body), createWriteStream(dest))
  const got = (await stat(dest)).size
  if (got !== file.bytes) throw new Error(`${file.path} size ${got} != ${file.bytes}`)
  console.log('saved', file.path, got)
}

const bytes = pack.files.reduce((sum, file) => sum + file.bytes, 0)
await writeFile(join(root, 'pack.json'), JSON.stringify({ repo: pack.repo, bytes }))
console.log('ready', bytes)
