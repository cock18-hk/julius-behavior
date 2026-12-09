function to16k(buffer: AudioBuffer): Float32Array {
  const data = buffer.getChannelData(0)
  if (buffer.sampleRate === 16000) return new Float32Array(data)
  const ratio = buffer.sampleRate / 16000
  const length = Math.max(1, Math.floor(data.length / ratio))
  const out = new Float32Array(length)
  for (let index = 0; index < length; index++) out[index] = data[Math.min(data.length - 1, Math.floor(index * ratio))]
  return out
}

async function samplesFrom(blob: Blob): Promise<Float32Array> {
  const ctx = new AudioContext()
  try {
    const audio = await ctx.decodeAudioData(await blob.arrayBuffer())
    return to16k(audio)
  } finally {
    await ctx.close()
  }
}

function record(ms: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    void navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => {
      const rec = new MediaRecorder(stream)
      const chunks: Blob[] = []
      rec.addEventListener('dataavailable', (event) => {
        if (event.data.size > 0) chunks.push(event.data)
      })
      rec.addEventListener('stop', () => {
        stream.getTracks().forEach((track) => track.stop())
        resolve(new Blob(chunks, { type: rec.mimeType || 'audio/webm' }))
      })
      rec.addEventListener('error', () => {
        stream.getTracks().forEach((track) => track.stop())
        reject(new Error('聽唔到'))
      })
      rec.start()
      window.setTimeout(() => {
        if (rec.state !== 'inactive') rec.stop()
      }, ms)
    }).catch(reject)
  })
}

type Heard = { text?: string } | Array<{ text?: string }>

export async function hearCantonese(): Promise<string> {
  const blob = await record(5000)
  const audio = await samplesFrom(blob)
  const { pipeline } = await import('@xenova/transformers')
  const transcriber = await pipeline('automatic-speech-recognition', 'Xenova/whisper-small')
  const out = await transcriber(audio, { language: 'chinese', task: 'transcribe' }) as Heard
  const text = Array.isArray(out) ? out[0]?.text ?? '' : out.text ?? ''
  return text.trim()
}
