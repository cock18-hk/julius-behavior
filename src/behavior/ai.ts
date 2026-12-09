import { hideNegatedDanger, looksDangerous, negatedDanger } from './advice.ts'
import { askParent, loadParentAi, seesPictures } from './parentAi.ts'

export function aiAvailable() {
  return seesPictures()
}

export function parentAiHint() {
  const ai = loadParentAi()
  if (!ai) return '未接 AI。照樣用到，答多幾句就得。'
  if (ai.kind === 'deepseek') return 'DeepSeek 睇唔到片。照樣用到，答多幾句就得。'
  if (ai.kind === 'openai') return '已接 ChatGPT。如果問唔到，照樣用到，答多幾句就得。'
  if (ai.kind === 'other' && !ai.base) return '未填網址。照樣用到，答多幾句就得。'
  return ''
}

export type Seen = {
  sceneStart: string
  actions: string
  sceneEnd: string
  soundNote: string
  count: number | null
  durationTotalSec: number | null
  danger: boolean
  text: string
  leads: string[]
  place: string
  people: string
  activity: string
  adult: string
  signs: string
  outcome: string
  recovery: string
  before: string[]
  peoplePresent: boolean
  childYears: number | null
  sameChild: boolean | null
}

export type ClipReject = 'empty' | 'age' | 'person'

export const RETRY_TITLE = '呢條片用唔到。'

export function retryLine(kind: ClipReject): string {
  if (kind === 'empty') return '片入面見唔到人。'
  if (kind === 'age') return '入面個孩子，同你寫嘅歲數唔似。'
  return '同上條片入面，唔似同一個人。'
}

export function ageMismatch(given: number | null, seenYears: number | null): boolean {
  if (given == null || seenYears == null) return false
  return Math.abs(given - seenYears) >= 5
}

export function clipReject(seen: Seen, ageYears: number | null): ClipReject | null {
  if (!seen.peoplePresent) return 'empty'
  if (ageMismatch(ageYears, seen.childYears)) return 'age'
  if (seen.sameChild === false) return 'person'
  return null
}

type Content = string | { type: string; text?: string; image_url?: { url: string } }[]

async function chat(messages: { role: string; content: Content }[]): Promise<string> {
  return askParent(messages)
}

function parseJson(text: string): Record<string, unknown> {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/)
  const raw = fenced?.[1] ?? text
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start < 0 || end < start) throw new Error('無 JSON')
  return JSON.parse(raw.slice(start, end + 1)) as Record<string, unknown>
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function boolOrNull(value: unknown): boolean | null {
  if (value === true) return true
  if (value === false) return false
  return null
}

function years(value: unknown): number | null {
  const number = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN
  if (!Number.isFinite(number)) return null
  const rounded = Math.round(number)
  if (rounded < 0 || rounded > 25) return null
  return rounded
}

function strings(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const found: string[] = []
  for (const item of value) {
    const text = str(item).replace(/[。！!？?]$/, '')
    if (!text || text.length > 16 || found.includes(text)) continue
    found.push(text)
    if (found.length === 4) break
  }
  return found
}

const SEE_RULES =
  '你幫父母睇一段孩子爆發情緒的畫面。只用繁體中文，句子短，唔用 emoji。' +
  '只寫畫面裡看得到的。見不到的欄位留空字串，不要估，不要寫「看不到」。畫面聽唔到聲，soundNote 留空字串。' +
  'place 是地方，例如客廳、房。people 是在場的人，例如媽媽、孩子。activity 是當時在做的事，要寫是誰，例如孩子打機、孩子做功課。' +
  'actions 是爆發時看得到的動作，要寫是誰、做了甚麼，例如孩子喊、孩子打身旁的人、孩子掉平板。' +
  'adult 是成人即時做的事，要寫是誰、做了甚麼，例如我留低陪孩子、我鬧孩子、我畀返平板給孩子。' +
  'signs 是片裡已經出現的先兆，要寫是誰、變成怎樣，例如孩子坐唔定、孩子的聲變大、孩子的聲變尖。不要寫「聲變了」。' +
  'outcome 是爆發完結之後眼前見到的，要寫是誰、是哪一件，例如孩子又攞返平板、孩子沒有做功課、我即刻留低陪孩子。不要寫「要做的事沒有做」。見不到就空字串。' +
  'recovery 是片裡已經看到孩子恢復，就寫大約幾耐。片未見到恢復就空字串。' +
  'scene 各欄不要寫爆發前 30 分鐘，片沒有這段。before 另行寫可能發生過的事。' +
  'leads 仍然寫爆發前其他人先做的事，要寫是誰、做哪一件。每句最多 16 字，最多 4 句。' +
  '從畫面推，例如平板被合上就寫「我叫孩子停打機」，你話打機不可以就寫「我話打機唔得」。不要寫「我叫佢做」，不要寫「打機唔得」。不要把孩子的喊、打、掉東西寫進 leads。推不到就空陣列。' +
  'before 跟 place、people、activity，寫爆發前大約 30 分鐘可能發生過的事。每句寫是誰、做哪一件，最多 16 字，最多 4 句。這幾件是可能發生過的事。推不到就空陣列。不要把孩子的喊、打、掉東西寫進 before。' +
  'peoplePresent：今次這幾格入面有沒有人。沒有人就是 false。' +
  'childYears：畫面裡孩子看起來大概幾歲，寫整數。看不到孩子就 null。' +
  'sameChild：只有附上上次對照圖才填。同一個孩子是 true，明顯另一個人是 false，分不清是 null。沒有對照圖就 null。' +
  '唔准講原因，唔准講診斷，唔准估孩子心裡面想講咩，唔准把無字的聲寫成一句說話。' +
  '如果畫面有自傷、打到傷、或者當刻危險，danger 設為 true。' +
  '只回一個 JSON：{"sceneStart":"","actions":"","sceneEnd":"","soundNote":"","leads":[],"before":[],"place":"","people":"","activity":"","adult":"","signs":"","outcome":"","recovery":"","count":1,"durationTotalSec":0,"danger":false,"peoplePresent":true,"childYears":null,"sameChild":null,"text":""}。' +
  'text 係一段觀察，唔好包含原因或意見。count 係你數到的次數，數唔到就 null。'

export async function seeFrames(frames: string[], reference: string | null = null): Promise<Seen> {
  const content: Content = [
    { type: 'text', text: `以下 ${frames.length} 格係同一條今次的片，按時間先後。第一格係開頭，最後一格係結尾，中間係畫面郁得最多的時刻。寫你見到的。peoplePresent 同 childYears 只看這幾格。` },
    ...frames.map((url) => ({ type: 'image_url', image_url: { url } })),
  ]
  if (reference) {
    content.push({ type: 'text', text: '最後這一張係上次片段入面的孩子，只用來填 sameChild。不要把這張寫進 sceneStart、actions、leads 或 before。' })
    content.push({ type: 'image_url', image_url: { url: reference } })
  }
  const text = await chat([
    { role: 'system', content: SEE_RULES },
    { role: 'user', content },
  ])
  const json = parseJson(text)
  const seen: Seen = {
    sceneStart: str(json.sceneStart),
    actions: str(json.actions),
    sceneEnd: str(json.sceneEnd),
    soundNote: '',
    count: num(json.count),
    durationTotalSec: num(json.durationTotalSec),
    danger: json.danger === true,
    text: str(json.text),
    leads: strings(json.leads),
    place: str(json.place),
    people: str(json.people),
    activity: str(json.activity),
    adult: str(json.adult),
    signs: str(json.signs),
    outcome: str(json.outcome),
    recovery: str(json.recovery),
    before: strings(json.before).filter((item) => !bannedOption(item)),
    peoplePresent: json.peoplePresent !== false,
    childYears: years(json.childYears),
    sameChild: reference ? boolOrNull(json.sameChild) : null,
  }
  const blob = `${seen.text}\n${seen.actions}\n${seen.sceneStart}\n${seen.sceneEnd}`
  if (looksDangerous(blob)) seen.danger = true
  else if (negatedDanger(blob)) seen.danger = false
  return seen
}

export type AnswerKey = 'A' | 'P' | 'W' | 'G' | 'N' | 'B' | 'C' | 'V' | 'O'

export type ParentQuestion = {
  slot: 'R' | 'A' | 'D' | 'F' | 'P' | 'W' | 'G' | 'N' | 'B' | 'C' | 'V' | 'O' | 'S'
  ask: string
  options: string[]
  many: boolean
}

export const EMPTY_ANSWERS: Record<AnswerKey, string> = { A: '', P: '', W: '', G: '', N: '', B: '', C: '', V: '', O: '' }

const HURT: ParentQuestion = {
  slot: 'S',
  ask: '有冇人受傷？',
  options: ['冇人受傷', '孩子弄亂咗物件', '孩子受傷或當時危險', '其他人受傷或當時危險'],
  many: false,
}

export const ASKS = {
  A: '爆發前大約 30 分鐘，發生了什麼？',
  P: '當時在哪裡？',
  W: '當時有誰在？',
  G: '當時在做什麼？',
  N: '爆發前大約 5 分鐘，有什麼先兆？',
  B: '孩子做了什麼？只寫看得到的。',
  C: '你即時做了什麼？',
  V: '大約幾耐先恢復？',
  O: '爆發完結之後，孩子得到了什麼？你叫孩子做的事，孩子有沒有做？',
} as const

export const BODY_OPTIONS = ['孩子肚餓', '孩子冇瞓好', '孩子唔舒服']

export const ANTECEDENT_OPTIONS = ['我叫孩子做一件事', '我叫孩子轉去另一件事', '我話一件事唔得', '突然有一種聲', '我拿走一件物件', ...BODY_OPTIONS]

const OUTCOME: ParentQuestion = {
  slot: 'O',
  ask: ASKS.O,
  options: ['孩子又攞返一件物件', '孩子沒有做你叫佢做的事', '我即刻留低陪孩子', '孩子沒有攞返物件，你叫佢做的事仍然要做'],
  many: false,
}

const DETAIL: Record<string, { ask: string; options: string[] }> = {
  我叫孩子做一件事: { ask: '你叫孩子做甚麼？', options: ['我叫孩子停打機', '我叫孩子做功課', '我叫孩子收玩具', '我叫孩子去沖涼', '我叫孩子食飯'] },
  我叫孩子轉去另一件事: { ask: '你叫孩子轉去甚麼事？', options: ['我叫孩子轉去做功課', '我叫孩子轉去沖涼', '我叫孩子轉去食飯', '我叫孩子出門'] },
  我話一件事唔得: { ask: '你話邊樣唔得？', options: ['我話打機唔得', '我話再玩唔得', '我話零食唔得', '我話出街唔得'] },
  我拿走一件物件: { ask: '你拿走甚麼？', options: ['我拿走平板', '我拿走玩具', '我拿走食物'] },
  突然有一種聲: { ask: '邊種聲突然大？', options: ['電視突然大聲', '有人大聲叫孩子', '火警鐘或演習', '舞獅或煙花', '港鐵或巴士廣播'] },
}

const OUTCOME_DETAIL: Record<string, { ask: string; options: string[] }> = {
  孩子又攞返一件物件: { ask: '孩子攞返甚麼？', options: ['孩子又攞返平板', '孩子又攞返玩具', '孩子又攞返食物'] },
  孩子沒有做你叫佢做的事: { ask: '孩子沒有做哪一件？', options: ['孩子沒有做功課', '孩子沒有去沖涼', '孩子沒有食飯', '孩子沒有收玩具'] },
  '孩子沒有攞返物件，你叫佢做的事仍然要做': { ask: '哪一件仍然要做？', options: ['孩子沒有攞返物件，功課仍然要做', '孩子沒有攞返物件，沖涼仍然要做', '孩子沒有攞返物件，食飯仍然要做'] },
}

function categoryOf(answer: string): string | null {
  const key = answer.trim().replace(/他/g, '佢').replace(/了/g, '咗').replace(/[\s，。、！？?：:「」]/g, '')
  for (const name of Object.keys(DETAIL)) {
    const folded = name.replace(/了/g, '咗')
    if (key === folded) return name
  }
  return null
}

function sameMatter(category: string, earlier: string): boolean {
  if (category === '我叫孩子做一件事') return /叫/.test(earlier)
  if (category === '我叫孩子轉去另一件事') return /轉|出門/.test(earlier)
  if (category === '我話一件事唔得') return /唔得|不得/.test(earlier)
  if (category === '我拿走一件物件') return /拿走|搶/.test(earlier)
  if (category === '突然有一種聲') return /聲|嘈|電視/.test(earlier)
  return false
}

export function detailFor(answer: string, earlier: string[] = [], fromClip: string[] = []): ParentQuestion | null {
  const category = categoryOf(answer)
  if (!category) return null
  const row = DETAIL[category]
  const seen = fromClip.map((item) => item.trim()).filter((item) => item && sameMatter(category, item))
  const prior = earlier.map((item) => item.trim()).filter((item) => item && sameMatter(category, item) && item !== category)
  const options: string[] = []
  for (const item of [...seen, ...prior, ...row.options]) {
    if (options.includes(item)) continue
    options.push(item)
    if (options.length === 6) break
  }
  return { slot: 'D', ask: row.ask, options, many: false }
}

export function outcomeDetail(answer: string): ParentQuestion | null {
  const row = OUTCOME_DETAIL[answer.trim()]
  if (!row) return null
  return { slot: 'F', ask: row.ask, options: row.options, many: false }
}

export function latestSpecific(antecedents: string[]): string {
  for (const item of antecedents) {
    const text = item.trim()
    if (!text) continue
    return categoryOf(text) ? '' : text
  }
  return ''
}

export function sameAgainQuestion(prior: string): ParentQuestion {
  return {
    slot: 'R',
    ask: `今次爆發前，是不是又是「${prior}」？`,
    options: ['是，又是這一件', '不是，今次另一件'],
    many: false,
  }
}

export function withPriorCheck(questions: ParentQuestion[], antecedents: string[]): { questions: ParentQuestion[]; repeatOf: string } {
  const repeatOf = latestSpecific(antecedents)
  if (!repeatOf) return { questions, repeatOf: '' }
  return { questions: [sameAgainQuestion(repeatOf), ...questions.filter((item) => item.slot !== 'R')], repeatOf }
}

export function afterRepeatAnswer(written: string): 'same' | 'other' | 'written' {
  const text = written.trim()
  if (text.startsWith('不是')) return 'other'
  if (text.startsWith('是')) return 'same'
  return 'written'
}

export function specifyTrigger(category: string, choice: string): string {
  const picked = choice.trim()
  if (!picked) return category
  const kind = categoryOf(category)
  if (kind === '我叫孩子做一件事') {
    if (/我叫孩子/.test(picked)) return picked
    if (/^叫佢/.test(picked)) return `我${picked.replace('佢', '孩子')}`
    if (/叫/.test(picked)) return picked
    return `我叫孩子${picked}`
  }
  if (kind === '我叫孩子轉去另一件事') {
    if (/我叫孩子/.test(picked)) return picked
    if (/^轉去/.test(picked)) return `我叫孩子${picked}`
    return `我叫孩子轉去${picked}`
  }
  if (kind === '我話一件事唔得') {
    if (/我話/.test(picked)) return picked
    if (/唔得|不得/.test(picked)) return `我話${picked}`
    return `我話${picked}唔得`
  }
  if (kind === '我拿走一件物件') {
    if (/我拿走/.test(picked)) return picked
    if (/拿走|搶/.test(picked)) return picked.startsWith('我') ? picked : `我${picked}`
    return `我拿走${picked}`
  }
  if (kind === '突然有一種聲') return picked
  return picked
}

export function specifyOutcome(_category: string, choice: string): string {
  return choice.trim()
}

export function backupQuestions(): ParentQuestion[] {
  return settleQuestions([], null)
}

export function clipAnswers(seen: Seen | null): Record<AnswerKey, string> {
  const answers = { ...EMPTY_ANSWERS }
  if (!seen) return answers
  if (seen.place) answers.P = seen.place
  if (seen.people) answers.W = seen.people
  if (seen.activity) answers.G = seen.activity
  if (seen.signs) answers.N = seen.signs
  if (seen.actions) answers.B = seen.actions
  if (seen.adult) answers.C = seen.adult
  if (seen.recovery) answers.V = seen.recovery
  if (seen.outcome) answers.O = seen.outcome
  return answers
}

function bannedOption(text: string): boolean {
  return /逃避|引人注意|拿到物件或活動|感官|診斷|自閉|罰則|隔離|洪水/.test(text)
}

function cleanOptions(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const options: string[] = []
  for (const item of value) {
    const text = str(item).replace(/[。！!？?]$/, '')
    if (!text || text.length > 16 || text === '其他' || bannedOption(text) || seen.has(text)) continue
    seen.add(text)
    options.push(text)
    if (options.length === 4) break
  }
  return options
}

export async function questionsFor(seen: Seen, speaks: boolean | null): Promise<ParentQuestion[]> {
  const speech = speaks === false ? '孩子未有說話。B 的選項只可以是睇到的身體、手、面、聲，唔好寫一句說話，唔好寫「佢想講咩」。' : ''
  const text = await chat([
    {
      role: 'system',
      content:
        '你幫父母出選項。用繁體中文，唔用 emoji。唔好講原因，唔好寫診斷，唔好寫逃避、引人注意、拿到物件或活動、感官。' +
        '問題句子已固定，你只出選項。每題 2 至 4 個，每個唔好超過 12 個字。要直接，要深入，要跟這條片。片裡沒有的不要寫。' +
        '你只為片裡還沒有寫明的欄位出選項。片裡已經有的，不要再出。' +
        'B 是孩子看得到的動作。C 是成人即時做的事。O 是爆發完結之後眼前見到的，每句要寫是誰、是哪一件，例如孩子又攞返平板、孩子沒有做功課。不要寫「要做的事沒有做」。' +
        '不要出爆發前 30 分鐘。片沒有這段。不要寫「看不到」。' +
        '唔好問幾多次、幾秒、有冇人受傷。唔好把肚餓、冇瞓好、唔舒服寫進選項。' +
        speech +
        '只回 JSON：{"questions":[{"slot":"B","ask":"","options":["",""]}]}。',
    },
    {
      role: 'user',
      content: `片頭：${hideNegatedDanger(seen.sceneStart) || '無'}\n動作：${hideNegatedDanger(seen.actions) || '無'}\n片尾：${hideNegatedDanger(seen.sceneEnd) || '無'}\n片段分析到的具體前事：${seen.leads.filter((item) => !bannedOption(item)).join('、') || '無'}`,
    },
  ])
  const json = parseJson(text)
  const rows = Array.isArray(json.questions) ? json.questions : []
  const found: ParentQuestion[] = []
  for (const item of rows) {
    if (!item || typeof item !== 'object') continue
    const slot = (item as { slot?: unknown }).slot
    if (slot !== 'B' && slot !== 'C' && slot !== 'O') continue
    const key = slot as AnswerKey
    found.push({ slot: key, ask: ASKS[key], options: cleanOptions((item as { options?: unknown }).options), many: key === 'B' || key === 'W' || key === 'N' })
  }
  return settleQuestions(found, seen)
}

const GLUE = new Set(['的', '了', '在', '是', '和', '與', '或', '有', '沒', '不', '一', '個', '這', '那', '後', '前'])

export function tooClose(a: string, b: string): boolean {
  const left = [...a.replace(/[\s，。、！？?：:「」]/g, '')].filter((ch) => !GLUE.has(ch))
  const right = [...b.replace(/[\s，。、！？?：:「」]/g, '')].filter((ch) => !GLUE.has(ch))
  if (left.length < 2 || right.length < 2) return false
  const bag = new Map<string, number>()
  for (const ch of right) bag.set(ch, (bag.get(ch) ?? 0) + 1)
  let shared = 0
  for (const ch of left) {
    const n = bag.get(ch) ?? 0
    if (n > 0) {
      shared += 1
      bag.set(ch, n - 1)
    }
  }
  return shared >= 3 && shared / Math.min(left.length, right.length) >= 0.45
}

function mentionsInjury(text: string): boolean {
  return /受傷|自傷|危險|打自己|撞頭|傷害/.test(text)
}

function uniqueOptions(options: string[]): string[] {
  const kept: string[] = []
  for (const option of options) {
    if (kept.some((item) => tooClose(item, option))) continue
    kept.push(option)
  }
  return kept.slice(0, 4)
}

export const DEEP_ASK = ASKS.A

export function settleQuestions(found: ParentQuestion[], seen: Seen | null): ParentQuestion[] {
  const filled = clipAnswers(seen)
  const take = (slot: ParentQuestion['slot']): string[] => {
    const row = found.find((item) => item.slot === slot)
    if (!row || mentionsInjury(row.options.join(''))) return []
    return uniqueOptions(row.options.filter((option) => !bannedOption(option)))
  }
  const withExtra = (base: ParentQuestion, extra: string[]): ParentQuestion => {
    const options = [...extra]
    for (const option of base.options) {
      if (!options.includes(option)) options.push(option)
    }
    return { ...base, options }
  }
  const questions: ParentQuestion[] = []
  const guessed = (seen?.before ?? []).filter((item) => !bannedOption(item))
  const beforeOptions = guessed.length > 0 ? [...guessed] : [...ANTECEDENT_OPTIONS]
  if (guessed.length > 0) {
    for (const item of BODY_OPTIONS) {
      if (!beforeOptions.includes(item)) beforeOptions.push(item)
    }
  }
  questions.push({ slot: 'A', ask: ASKS.A, options: beforeOptions, many: false })
  if (!filled.B) {
    const extra = take('B')
    const options = extra.length > 0 ? extra : ['孩子喊', '孩子打身旁的人', '孩子掉平板', '孩子掉玩具', '孩子推開身旁的人']
    questions.push({ slot: 'B', ask: ASKS.B, options, many: true })
  }
  if (!filled.C) {
    const extra = take('C')
    const options = extra.length > 0 ? extra : ['我留低陪孩子', '我行開，離開孩子', '我鬧孩子', '我向孩子解釋', '我畀返平板給孩子', '我畀返玩具給孩子']
    questions.push({ slot: 'C', ask: ASKS.C, options, many: false })
  }
  if (!filled.O) questions.push(withExtra(OUTCOME, take('O')))
  if (!seen?.danger) questions.push(HURT)
  return questions
}

