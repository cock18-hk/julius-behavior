import { FaceDetector, FilesetResolver, type BoundingBox } from '@mediapipe/tasks-vision'

const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm'
const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite'

let detectorPromise: Promise<FaceDetector> | null = null

function detector(): Promise<FaceDetector> {
  if (!detectorPromise) {
    detectorPromise = FilesetResolver.forVisionTasks(WASM).then((vision) =>
      FaceDetector.createFromOptions(vision, {
        baseOptions: { modelAssetPath: MODEL },
        runningMode: 'IMAGE',
        minDetectionConfidence: 0.5,
      }),
    ).catch((error: unknown) => {
      detectorPromise = null
      throw error
    })
  }
  return detectorPromise
}

function area(box: BoundingBox): number {
  return Math.max(0, box.width) * Math.max(0, box.height)
}

function smear(ctx: CanvasRenderingContext2D, box: BoundingBox) {
  const canvas = ctx.canvas
  const x = Math.max(0, Math.floor(box.originX))
  const y = Math.max(0, Math.floor(box.originY))
  const width = Math.min(canvas.width - x, Math.ceil(box.width))
  const height = Math.min(canvas.height - y, Math.ceil(box.height))
  if (width < 2 || height < 2) return
  const tiny = document.createElement('canvas')
  tiny.width = Math.max(1, Math.round(width / 14))
  tiny.height = Math.max(1, Math.round(height / 14))
  const tinyCtx = tiny.getContext('2d')
  if (!tinyCtx) return
  tinyCtx.drawImage(canvas, x, y, width, height, 0, 0, tiny.width, tiny.height)
  ctx.imageSmoothingEnabled = true
  ctx.drawImage(tiny, 0, 0, tiny.width, tiny.height, x, y, width, height)
}

export async function blurOtherFaces(canvas: HTMLCanvasElement): Promise<boolean> {
  try {
    const found = (await detector()).detect(canvas).detections
    const boxes = found.flatMap((item) => (item.boundingBox ? [item.boundingBox] : []))
    if (boxes.length < 2) return true
    const keep = boxes.reduce((best, box) => (area(box) > area(best) ? box : best))
    const ctx = canvas.getContext('2d')
    if (!ctx) return true
    for (const box of boxes) {
      if (box === keep) continue
      smear(ctx, box)
    }
    return true
  } catch {
    return false
  }
}
