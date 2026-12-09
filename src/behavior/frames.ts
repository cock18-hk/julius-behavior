import { blurOtherFaces } from './blur.ts'

const PER_MINUTE = 8
const SAMPLE_GAP = 0.4
const STILL = 6

function seek(video: HTMLVideoElement, time: number): Promise<void> {
  if (Math.abs(video.currentTime - time) < 0.05) return Promise.resolve()
  return new Promise((resolve) => {
    let timer = 0
    const done = () => {
      if (Math.abs(video.currentTime - time) > 0.08) return
      window.clearTimeout(timer)
      video.removeEventListener('seeked', done)
      resolve()
    }
    timer = window.setTimeout(() => {
      video.removeEventListener('seeked', done)
      resolve()
    }, 800)
    video.addEventListener('seeked', done)
    video.currentTime = time
  })
}

function sampleTimes(duration: number): number[] {
  const end = Math.max(duration - 0.05, 0)
  const times = [0]
  for (let time = SAMPLE_GAP; time < end - 0.05; time += SAMPLE_GAP) times.push(time)
  if (end - times[times.length - 1] > 0.05) times.push(end)
  return times
}

export function chooseIndexes(times: number[], motion: number[], duration: number): number[] {
  const last = motion.length - 1
  if (last < 0) return []
  if (last === 0) return [0]
  const minuteCount = Math.max(1, Math.ceil(duration / 60))
  const chosen = new Set<number>()
  for (let minute = 0; minute < minuteCount; minute++) {
    const from = minute * 60
    const to = Math.min(duration, from + 60)
    const indexes: number[] = []
    for (let index = 0; index < times.length; index++) {
      const time = times[index]
      const inside =
        minute === minuteCount - 1 ? time >= from - 0.001 && time <= to + 0.05 : time >= from - 0.001 && time < to
      if (inside) indexes.push(index)
    }
    const must = [0, last].filter((index) => indexes.includes(index))
    const ranked = indexes
      .filter((index) => !must.includes(index) && motion[index] >= STILL)
      .sort((a, b) => motion[b] - motion[a] || a - b)
      .slice(0, Math.max(0, PER_MINUTE - must.length))
    for (const index of [...must, ...ranked]) chosen.add(index)
  }
  if (chosen.size < 4) {
    chosen.add(0)
    chosen.add(last)
    chosen.add(Math.round(last / 3))
    chosen.add(Math.round((last * 2) / 3))
  }
  return [...chosen].sort((a, b) => a - b)
}

function gray(ctx: CanvasRenderingContext2D, width: number, height: number): Uint8Array {
  const { data } = ctx.getImageData(0, 0, width, height)
  const out = new Uint8Array(data.length / 4)
  for (let i = 0; i < out.length; i++) {
    const offset = i * 4
    out[i] = (data[offset] * 77 + data[offset + 1] * 150 + data[offset + 2] * 29) >> 8
  }
  return out
}

function motionBetween(prev: Uint8Array, next: Uint8Array): number {
  const count = Math.min(prev.length, next.length)
  let sum = 0
  for (let i = 0; i < count; i++) sum += Math.abs(prev[i] - next[i])
  return count === 0 ? 0 : sum / count
}

export async function readVideo(blob: Blob): Promise<{ duration: number | null; frames: string[]; blurOk: boolean }> {
  const url = URL.createObjectURL(blob)
  const video = document.createElement('video')
  video.src = url
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve()
      video.onerror = () => reject(new Error('片讀唔到'))
    })
    const duration = Number.isFinite(video.duration) ? video.duration : null
    const pictureWidth = 420
    const ratio = video.videoWidth > 0 ? video.videoHeight / video.videoWidth : 0.75
    const picture = document.createElement('canvas')
    picture.width = pictureWidth
    picture.height = Math.max(1, Math.round(pictureWidth * ratio))
    const pictureCtx = picture.getContext('2d')
    const scan = document.createElement('canvas')
    scan.width = 48
    scan.height = Math.max(1, Math.round(48 * ratio))
    const scanCtx = scan.getContext('2d', { willReadFrequently: true })
    if (!pictureCtx || !scanCtx || duration == null || duration <= 0) return { duration, frames: [], blurOk: true }

    const times = sampleTimes(duration)
    const samples: Uint8Array[] = []
    for (const time of times) {
      await seek(video, time)
      scanCtx.drawImage(video, 0, 0, scan.width, scan.height)
      samples.push(gray(scanCtx, scan.width, scan.height))
    }
    const motion = samples.map((sample, index) => (index === 0 ? 0 : motionBetween(samples[index - 1], sample)))
    const picked = chooseIndexes(times, motion, duration)
    const frames: string[] = []
    let blurOk = true
    for (const index of picked) {
      await seek(video, times[index])
      pictureCtx.drawImage(video, 0, 0, picture.width, picture.height)
      if (!(await blurOtherFaces(picture))) blurOk = false
      frames.push(picture.toDataURL('image/jpeg', 0.62))
    }
    return { duration, frames, blurOk }
  } finally {
    URL.revokeObjectURL(url)
    video.src = ''
  }
}

export async function posterFrame(blob: Blob): Promise<string | null> {
  const url = URL.createObjectURL(blob)
  const video = document.createElement('video')
  video.src = url
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve()
      video.onerror = () => reject(new Error('片讀唔到'))
    })
    if (!video.videoWidth || !Number.isFinite(video.duration) || video.duration <= 0) return null
    const width = 420
    const height = Math.max(1, Math.round(width * (video.videoHeight / video.videoWidth)))
    const picture = document.createElement('canvas')
    picture.width = width
    picture.height = height
    const ctx = picture.getContext('2d')
    if (!ctx) return null
    await seek(video, Math.min(0.4, Math.max(video.duration / 2, 0)))
    ctx.drawImage(video, 0, 0, width, height)
    if (!(await blurOtherFaces(picture))) return null
    return picture.toDataURL('image/jpeg', 0.62)
  } catch {
    return null
  } finally {
    URL.revokeObjectURL(url)
    video.src = ''
  }
}
