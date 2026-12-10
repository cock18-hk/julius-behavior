function downsample(data: Float32Array, sampleRate: number): Float32Array {
  if (data.length === 0) return data
  if (sampleRate === 16000) return data
  const ratio = sampleRate / 16000
  const length = Math.max(1, Math.floor(data.length / ratio))
  const out = new Float32Array(length)
  for (let index = 0; index < length; index++) out[index] = data[Math.min(data.length - 1, Math.floor(index * ratio))]
  return out
}

async function samplesFrom(blob: Blob): Promise<Float32Array> {
  const ctx = new AudioContext()
  try {
    const audio = await ctx.decodeAudioData(await blob.arrayBuffer())
    return downsample(audio.getChannelData(0), audio.sampleRate)
  } finally {
    await ctx.close()
  }
}

function record(ms: number): Promise<Blob> {
  return startListening(ms).then((session) => {
    window.setTimeout(session.stop, ms)
    return session.result
  })
}

export function startListening(maxMs = 180000): Promise<{ stop: () => void; result: Promise<Blob> }> {
  return navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => {
    const rec = new MediaRecorder(stream)
    const chunks: Blob[] = []
    rec.addEventListener('dataavailable', (event) => {
      if (event.data.size > 0) chunks.push(event.data)
    })
    const result = new Promise<Blob>((resolve, reject) => {
      rec.addEventListener('stop', () => {
        stream.getTracks().forEach((track) => track.stop())
        resolve(new Blob(chunks, { type: rec.mimeType || 'audio/webm' }))
      })
      rec.addEventListener('error', () => {
        stream.getTracks().forEach((track) => track.stop())
        reject(new Error('聽唔到'))
      })
    })
    rec.start()
    const timer = window.setTimeout(() => {
      if (rec.state === 'recording') rec.stop()
    }, maxMs)
    return {
      result,
      stop: () => {
        window.clearTimeout(timer)
        if (rec.state === 'recording') rec.stop()
      },
    }
  })
}

export type Mic = {
  stop: () => void
  level: () => number
  take: () => Float32Array
  done: Promise<Blob>
  others: string[]
  whenEnded: (fn: () => void) => void
}

function rankOthers(inputs: MediaDeviceInfo[], currentId: string): string[] {
  const skip = new Set([currentId, 'default', 'communications'])
  return inputs
    .filter((item) => item.deviceId && !skip.has(item.deviceId))
    .sort((a, b) => micScore(b.label) - micScore(a.label))
    .map((item) => item.deviceId)
}

function micScore(label: string): number {
  if (/array|內建|built-in|smart sound|iphone|ipad/i.test(label)) return 3
  if (/headset|headphone|dock/i.test(label)) return 0
  return 1
}

export function openMic(ctx: AudioContext, deviceId?: string): Promise<Mic> {
  const audio: boolean | MediaTrackConstraints = deviceId ? { deviceId: { exact: deviceId } } : true
  const stream = new Promise<MediaStream>((resolve, reject) => {
    let settled = false
    const timer = window.setTimeout(() => {
      if (settled) return
      settled = true
      reject(new Error('聽唔到'))
    }, 8000)
    navigator.mediaDevices.getUserMedia({ audio }).then((value) => {
      if (settled) {
        value.getTracks().forEach((track) => track.stop())
        return
      }
      settled = true
      window.clearTimeout(timer)
      resolve(value)
    }, (error) => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      reject(error)
    })
  })
  return stream.then(async (live) => {
    const devices = await Promise.race([
      navigator.mediaDevices.enumerateDevices(),
      new Promise<MediaDeviceInfo[]>((resolve) => window.setTimeout(() => resolve([]), 800)),
    ])
    const inputs = devices.filter((item) => item.kind === 'audioinput')
    const currentId = live.getAudioTracks()[0]?.getSettings().deviceId ?? ''
    const silent = ctx.createGain()
    silent.gain.value = 0
    const source = ctx.createMediaStreamSource(live)
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 1024
    source.connect(analyser)
    analyser.connect(silent)
    const pending: Float32Array[] = []
    const processor = typeof ctx.createScriptProcessor === 'function' ? ctx.createScriptProcessor(4096, 1, 1) : null
    if (processor) {
      processor.onaudioprocess = (event) => {
        pending.push(new Float32Array(event.inputBuffer.getChannelData(0)))
      }
      source.connect(processor)
      processor.connect(silent)
    }
    silent.connect(ctx.destination)
    void ctx.resume()

    const rec = new MediaRecorder(live)
    const chunks: Blob[] = []
    rec.addEventListener('dataavailable', (event) => {
      if (event.data.size > 0) chunks.push(event.data)
    })
    let onEnd = () => {}
    let settled = false
    let timer = 0
    let resolveDone: (blob: Blob) => void = () => {}
    const done = new Promise<Blob>((resolve) => {
      resolveDone = resolve
    })
    const finish = () => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      live.getTracks().forEach((track) => track.stop())
      resolveDone(new Blob(chunks, { type: rec.mimeType || 'audio/webm' }))
    }
    rec.addEventListener('stop', finish)
    rec.addEventListener('error', finish)
    try {
      rec.start()
    } catch {
      finish()
      throw new Error('聽唔到')
    }
    const wave = new Uint8Array(analyser.fftSize)
    timer = window.setTimeout(() => {
      stop()
      onEnd()
    }, 180000)

    function stop() {
      window.clearTimeout(timer)
      if (processor) processor.onaudioprocess = null
      try { processor?.disconnect() } catch { /* already stopped */ }
      try { source.disconnect() } catch { /* already stopped */ }
      try { analyser.disconnect() } catch { /* already stopped */ }
      if (rec.state === 'recording') {
        try { rec.stop() } catch { finish() }
      } else finish()
    }

    return {
      done,
      others: rankOthers(inputs, currentId),
      whenEnded: (fn) => {
        onEnd = fn
      },
      stop,
      level: () => {
        analyser.getByteTimeDomainData(wave)
        let sum = 0
        for (let index = 0; index < wave.length; index++) {
          const value = (wave[index] - 128) / 128
          sum += value * value
        }
        return Math.sqrt(sum / wave.length)
      },
      take: () => {
        const chunksNow = pending.splice(0, pending.length)
        if (!chunksNow.length) return new Float32Array()
        let total = 0
        for (const chunk of chunksNow) total += chunk.length
        const merged = new Float32Array(total)
        let offset = 0
        for (const chunk of chunksNow) {
          merged.set(chunk, offset)
          offset += chunk.length
        }
        return downsample(merged, ctx.sampleRate)
      },
    }
  })
}

export function loudEnough(samples: Float32Array): boolean {
  if (samples.length < 8000) return false
  let sum = 0
  for (let index = 0; index < samples.length; index++) sum += samples[index] * samples[index]
  return Math.sqrt(sum / samples.length) >= 0.008
}

type Heard = { text?: string } | Array<{ text?: string }>
type Transcriber = (audio: Float32Array, opts: { language: string; task: string }) => Promise<Heard>

let loading: Promise<Transcriber> | null = null

function loadTranscriber(): Promise<Transcriber> {
  if (!loading) {
    loading = import('@xenova/transformers').then(async ({ pipeline }) => {
      const transcriber = await pipeline('automatic-speech-recognition', 'Xenova/whisper-small')
      return transcriber as Transcriber
    })
    loading.catch(() => {
      loading = null
    })
  }
  return loading
}

function cleanHeard(value: Heard): string {
  const text = Array.isArray(value) ? value[0]?.text ?? '' : value.text ?? ''
  const trimmed = text.trim()
  if (/^(谢谢|謝謝|感謝收看|字幕|明镜|點贊|订阅|訂閱)+[。！!]*$/.test(trimmed)) return ''
  return trimmed
}

export async function transcribeSamples(samples: Float32Array): Promise<string> {
  if (!loudEnough(samples)) return ''
  const transcriber = await loadTranscriber()
  return cleanHeard(await transcriber(samples, { language: 'chinese', task: 'transcribe' }))
}

export async function transcribeCantonese(blob: Blob): Promise<string> {
  if (blob.size === 0) return ''
  return transcribeSamples(await samplesFrom(blob))
}

export async function hearCantonese(): Promise<string> {
  const blob = await record(5000)
  return transcribeCantonese(blob)
}
