import { looksDangerous } from './advice.ts'
import type { Seen } from './ai.ts'
import { PICTURE_REPO, servePackFromCache } from './picturePack.ts'
import { knownEvent, readTelling } from './telling.ts'

const ASK = 'Answer exactly three lines.\nPlace: living room, bedroom, bathroom, classroom, corridor, playground, car, or none.\nPerson: mum, dad, teacher, or none.\nDoing: crying, hitting, throwing, covering ears, stop the iPad, or none.'

const PLACE_WORDS: [RegExp, string][] = [
  [/living room|客廳/i, '客廳'],
  [/bedroom|房間/i, '房間'],
  [/bathroom|washroom|廁所|洗手間/i, '廁所'],
  [/classroom|課室/i, '課室'],
  [/corridor|hallway|走廊/i, '走廊'],
  [/playground|操場/i, '操場'],
  [/\bcar\b|車上/i, '車上'],
]
const PERSON_WORDS: [RegExp, string][] = [
  [/\bmum\b|\bmom\b|\bmother\b|mummy|mommy|媽媽|媽咪/i, '媽媽'],
  [/\bdad\b|\bfather\b|daddy|爸爸|爹哋/i, '爸爸'],
  [/\bteacher\b|老師/i, '老師'],
]
const ACTION_WORDS: [RegExp, string][] = [
  [/covering ears|掩耳/i, '孩子掩耳'],
  [/crying|\bcried\b|\bcry\b|喊|哭/i, '孩子喊'],
  [/throwing|\bthrow\b|掉|掟/i, '孩子掉'],
  [/hitting|\bhit\b|打人/i, '孩子打'],
]
const EVENT_WORDS: [RegExp, string][] = [
  [/stop the ipad|stop the tablet|turn off the ipad|turn off the tablet|關機|停打機|收平板/i, '孩子打緊機，我叫孩子關機'],
]

type Bit = {
  place: string[]
  people: string[]
  actions: string[]
  event: string
  body: string
  placeSet: boolean
  peopleSet: boolean
  eventSet: boolean
  bodySet: boolean
}

function hits(raw: string, table: [RegExp, string][]): string[] {
  return [...new Set(table.filter(([pattern]) => pattern.test(raw)).map(([, label]) => label))]
}

function lineValue(text: string, name: string): string | null {
  const found = text.match(new RegExp(`(?:^|\\n)\\s*(?:${name})\\s*[:：]\\s*([^\\n]+)`, 'i'))
  return found ? found[1].trim() : null
}

function parseStructured(text: string): Bit {
  const placeLine = lineValue(text, 'place|地')
  const personLine = lineValue(text, 'person|人')
  const doingLine = lineValue(text, 'doing|做')
  const places = placeLine == null ? [] : hits(placeLine, PLACE_WORDS)
  const people = personLine == null ? [] : hits(personLine, PERSON_WORDS)
  const foundActions = doingLine == null ? [] : hits(doingLine, ACTION_WORDS)
  const events = doingLine == null ? [] : hits(doingLine, EVENT_WORDS)
  const menu = foundActions.length >= 3
  const event = menu || events.length !== 1 ? '' : events[0]
  return {
    place: places,
    people,
    actions: menu ? [] : foundActions,
    event,
    body: '',
    placeSet: placeLine != null,
    peopleSet: personLine != null,
    eventSet: !menu && doingLine != null,
    bodySet: false,
  }
}

function parseFrame(text: string): Bit {
  if (/place\s*[:：]|person\s*[:：]|doing\s*[:：]|地\s*[:：]|人\s*[:：]|做\s*[:：]/i.test(text)) return parseStructured(text)
  const telling = readTelling(text)
  const event = knownEvent(telling.lead) ? telling.lead : ''
  return {
    place: telling.place ? [telling.place] : [],
    people: telling.people ? telling.people.split('、') : [],
    actions: telling.emotion ? telling.emotion.split('、') : [],
    event,
    body: telling.body,
    placeSet: Boolean(telling.place),
    peopleSet: Boolean(telling.people),
    eventSet: Boolean(event),
    bodySet: Boolean(telling.body),
  }
}

function columnKey(values: string[]): string {
  return [...new Set(values.filter(Boolean))].sort().join('\0')
}

function agreedList(items: { set: boolean; values: string[] }[]): string[] {
  const answered = items.filter((item) => item.set)
  if (!answered.length) return []
  const first = columnKey(answered[0].values)
  if (!answered.every((item) => columnKey(item.values) === first)) return []
  return [...new Set(answered[0].values.filter(Boolean))]
}

function agreedText(items: { set: boolean; value: string }[]): string {
  const answered = items.filter((item) => item.set)
  if (!answered.length) return ''
  const first = answered[0].value
  if (!answered.every((item) => item.value === first)) return ''
  return first
}

export function seenFromFrames(lines: string[]): Seen | null {
  const bits = lines.map((line) => parseFrame(line))
  const place = agreedList(bits.map((bit) => ({ set: bit.placeSet, values: bit.place }))).filter((item) => item !== '屋企').join('、')
  const people = agreedList(bits.map((bit) => ({ set: bit.peopleSet, values: bit.people }))).join('、')
  const actions = [...new Set(bits.flatMap((bit) => bit.actions))].join('、')
  const event = agreedText(bits.map((bit) => ({ set: bit.eventSet, value: bit.event })))
  const signs = agreedText(bits.map((bit) => ({ set: bit.bodySet, value: bit.body })))
  if (!event && !actions && !place && !people && !signs) return null
  const text = lines.join('\n')
  return {
    sceneStart: text,
    actions,
    sceneEnd: '',
    soundNote: '',
    count: null,
    durationTotalSec: null,
    danger: looksDangerous(`${actions}${signs}`),
    text,
    leads: event ? [event] : [],
    place,
    people,
    activity: '',
    adult: '',
    signs,
    outcome: '',
    recovery: '',
    before: event ? [event] : [],
    peoplePresent: true,
    childYears: null,
    sameChild: null,
  }
}

export function seenFromCaption(text: string): Seen | null {
  return seenFromFrames([text])
}

type Reader = {
  describe(frame: string): Promise<string>
}

let opening: Promise<Reader> | null = null
let failed = false

async function openReader(): Promise<Reader> {
  servePackFromCache()
  const { env, AutoProcessor, AutoModelForImageTextToText, RawImage, Tensor } = await import('@huggingface/transformers')
  env.allowLocalModels = true
  env.allowRemoteModels = false
  env.useBrowserCache = false
  env.localModelPath = '/models/'
  const wasm = env.backends.onnx.wasm
  if (wasm) wasm.wasmPaths = `${import.meta.env.BASE_URL}ort/`
  const processor = await AutoProcessor.from_pretrained(PICTURE_REPO, { local_files_only: true })
  const model = await AutoModelForImageTextToText.from_pretrained(PICTURE_REPO, {
    local_files_only: true,
    device: 'wasm',
    dtype: {
      embed_tokens: 'fp32',
      vision_encoder: 'fp32',
      decoder_model_merged: 'fp32',
    },
  })
  return {
    async describe(frame: string) {
      const image = await RawImage.read(frame)
      const prompt = processor.apply_chat_template([{ role: 'user', content: `<image>${ASK}` }], { add_generation_prompt: true })
      if (typeof prompt !== 'string') return ''
      const inputs = await processor(prompt, image, { do_image_splitting: false })
      const generated = await model.generate({ ...inputs, max_new_tokens: 48 })
      if (!(generated instanceof Tensor)) return ''
      const start = Number(inputs.input_ids?.dims?.at?.(-1) ?? 0)
      const width = generated.dims.at(-1) ?? start
      const cut = start > 0 && start < width ? generated.slice(null, [start, width]) : generated
      const rows = processor.batch_decode(cut, { skip_special_tokens: true })
      return rows[0]?.trim() ?? ''
    },
  }
}

async function reader(): Promise<Reader | null> {
  if (failed) return null
  try {
    if (!opening) opening = openReader()
    return await opening
  } catch {
    failed = true
    opening = null
    return null
  }
}

export async function readLocalPicture(frames: string[]): Promise<Seen | null> {
  const live = await reader()
  if (!live) return null
  const lines: string[] = []
  for (const frame of frames) {
    try {
      const line = await live.describe(frame)
      if (line) lines.push(line)
    } catch {
      /* this frame stays a question */
    }
  }
  return seenFromFrames(lines)
}
