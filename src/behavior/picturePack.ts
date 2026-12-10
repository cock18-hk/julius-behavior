import pack from './picture-pack.json' with { type: 'json' }

export const PICTURE_REPO = pack.repo
const FILES = pack.files
const CACHE = 'julius-picture-pack'

export function pictureFileUrl(path: string): string {
  return `/models/${PICTURE_REPO}/${path}`
}

function packPath(url: string): string {
  const mark = `/models/${PICTURE_REPO}/`
  const at = url.indexOf(mark)
  return at >= 0 ? url.slice(at) : ''
}

const MARK = pictureFileUrl('verified.json')

function allowedPackUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' && /(^|\.)huggingface\.co$|(^|\.)hf\.co$/i.test(parsed.hostname)
  } catch {
    return false
  }
}

async function sha256(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map((part) => part.toString(16).padStart(2, '0')).join('')
}

async function originHasPack(): Promise<boolean> {
  try {
    const res = await fetch(pictureFileUrl('pack.json'), { cache: 'no-store' })
    if (!res.ok) return false
    const data = (await res.json()) as { repo?: string }
    return data.repo === PICTURE_REPO
  } catch {
    return false
  }
}

async function cacheHasPack(): Promise<boolean> {
  if (!('caches' in window)) return false
  const store = await caches.open(CACHE)
  const mark = await store.match(MARK)
  if (!mark) return false
  const saved = (await mark.json()) as { files?: { path: string; sha256: string }[] }
  const got = new Map((saved.files ?? []).map((file) => [file.path, file.sha256]))
  for (const file of FILES) {
    if (got.get(file.path) !== file.sha256) return false
    if (!(await store.match(pictureFileUrl(file.path)))) return false
  }
  return true
}

export async function picturePackReady(): Promise<boolean> {
  if (await originHasPack()) return true
  return cacheHasPack()
}

let patched = false

export function servePackFromCache(): void {
  if (patched || !('caches' in window)) return
  patched = true
  const orig = window.fetch.bind(window)
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const path = packPath(url)
    if (path) {
      const store = await caches.open(CACHE)
      const hit = await store.match(path)
      if (hit) return hit.clone()
    }
    return orig(input, init)
  }
}

export async function downloadPicturePack(onStep: (done: number, total: number) => void): Promise<void> {
  if (await originHasPack()) {
    onStep(FILES.length, FILES.length)
    return
  }
  if (!('caches' in window)) throw new Error('no cache')
  const store = await caches.open(CACHE)
  const total = FILES.length
  let done = 0
  for (const file of FILES) {
    const localUrl = pictureFileUrl(file.path)
    const saved = await store.match(localUrl)
    if (saved) {
      const kept = await saved.arrayBuffer()
      if (kept.byteLength === file.bytes && (await sha256(kept)) === file.sha256) {
        done += 1
        onStep(done, total)
        continue
      }
      await store.delete(localUrl)
    }
    const remote = `https://huggingface.co/${PICTURE_REPO}/resolve/main/${file.path}`
    if (!allowedPackUrl(remote)) throw new Error(file.path)
    const res = await fetch(remote)
    if (!res.ok || !res.url || !allowedPackUrl(res.url)) throw new Error(file.path)
    const bytes = await res.arrayBuffer()
    if (bytes.byteLength !== file.bytes || (await sha256(bytes)) !== file.sha256) throw new Error(file.path)
    await store.put(localUrl, new Response(bytes, { headers: { 'Content-Type': 'application/octet-stream' } }))
    done += 1
    onStep(done, total)
  }
  await store.put(MARK, new Response(JSON.stringify({ files: FILES.map((file) => ({ path: file.path, sha256: file.sha256 })) }), { headers: { 'Content-Type': 'application/json' } }))
}
