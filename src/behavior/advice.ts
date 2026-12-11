import type { Severity } from './store.ts'
import { COPY, spokenList } from './copy.ts'

export const SAFETY =
  '先保安全。有即時危險打 999，再搵識嘅專業人士。人留低，望住孩子。'

export type PlanKind = 'unseen' | 'sense' | 'throw' | 'hit' | 'danger'

const RANK: Record<PlanKind, number> = { unseen: 0, sense: 1, throw: 2, hit: 3, danger: 4 }

const DANGER_WORD = '自傷|打自己|撞頭|咬自己|扼|流血|打到傷|危險|傷害自己'
const NEGATED_SRC = `(?:沒有|並沒有|無|冇|未有|未見|唔係|不是|並非|并非)[^。！？\\n，,；;]{0,12}(?:${DANGER_WORD})`

export function looksDangerous(text: string): boolean {
  const stripped = text.replace(new RegExp(NEGATED_SRC, 'g'), '')
  return new RegExp(DANGER_WORD).test(stripped)
}

export function negatedDanger(text: string): boolean {
  return new RegExp(NEGATED_SRC).test(text)
}

export function hideNegatedDanger(text: string): string {
  return text.replace(new RegExp(NEGATED_SRC, 'g'), '')
}

export function showSafety(text: string, severity: Severity | null): boolean {
  if (looksDangerous(text)) return true
  if (severity !== 'severe') return false
  return !new RegExp(NEGATED_SRC).test(text)
}

export function comfortLines(hasImage: boolean): [string, string] {
  return hasImage ? [...COPY.comfort.withPhoto] : [...COPY.comfort.withoutPhoto]
}

export function firstRecordLines(): [string, string] {
  return [COPY.firstRecord.title, COPY.firstRecord.support]
}

export function planLines(kind: PlanKind): string[] {
  if (kind === 'danger') return [SAFETY]
  if (kind === 'hit') return ['身邊嘅硬物先移開，你陪住佢。', '少講兩句，聲線放輕。', '等佢手腳慢返，先再做下一件。']
  if (kind === 'throw') return ['易爛嘅嘢先移開，你陪住佢。', '少講兩句，聲線放輕。', '等佢手腳慢返，先再做下一件。']
  if (kind === 'sense') return ['做得到嘅話，先將嗰個聲或者觸感收細。', '可以去靜啲嘅地方，你陪住佢。', '少講兩句。']
  return ['身邊嘅硬物先移開，你陪住佢。', '少講兩句，聲線放輕。', '等佢手腳慢返，先再做下一件。']
}

export function planText(kind: PlanKind, speaks: boolean | null, hasImage: boolean): string {
  const steps = planLines(kind)
    .map((line, index) => (kind === 'danger' ? line : `${index + 1}. ${line}`))
    .join('\n')
  const speech = speaks === false ? '\n用動作或牌子。' : ''
  return `${comfortLines(hasImage).join('\n')}\n${steps}${speech}`
}

export function urgentKind(text: string, danger = false): PlanKind {
  if (danger || looksDangerous(text)) return 'danger'
  const cleaned = text.replace(/打開|打扮|打機|沒有聲|冇聲|無聲/g, '')
  if (/打|推|撞/.test(cleaned)) return 'hit'
  if (/掉|摔|掟|拋/.test(cleaned)) return 'throw'
  if (/聲|掩耳|摀耳|觸|嘈/.test(cleaned)) return 'sense'
  return 'unseen'
}

export function moreUrgent(current: PlanKind, next: PlanKind): PlanKind {
  return RANK[next] > RANK[current] ? next : current
}

export function triggerKey(text: string): string {
  return text
    .trim()
    .replace(/他/g, '佢')
    .replace(/了/g, '咗')
    .replace(/[\s，。、！？?：:「」]/g, '')
}

export function findRepeatedTrigger(labels: string[]): { found: true; label: string; count: number } | { found: false } {
  const counts = new Map<string, { label: string; n: number }>()
  for (const raw of labels) {
    const key = triggerKey(raw)
    if (!key) continue
    const row = counts.get(key)
    if (row) row.n += 1
    else counts.set(key, { label: raw.trim(), n: 1 })
  }
  const ranked = [...counts.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label, 'zh-HK'))
  const top = ranked[0]
  const second = ranked[1]
  if (!top || top.n < 2) return { found: false }
  if (second && second.n === top.n) return { found: false }
  return { found: true, label: top.label, count: top.n }
}

function methodFor(label: string): { reduce: string; replace: string } {
  if (/聲|嘈|掩耳|摀耳|觸/.test(label)) {
    return {
      reduce: '從源頭減低刺激：先減那個聲或觸。',
      replace: '教導替代行為：給一個可以接受的替代，例如去靜的角落。',
    }
  }
  if (/轉|叫/.test(label)) {
    return {
      reduce: '從源頭減低刺激：轉或提要求之前先預告。',
      replace: '教導替代行為：教一個「停」的動作或圖卡，做到就即刻停一陣。',
    }
  }
  if (/唔得|不得|拿走|搶|物件/.test(label)) {
    return {
      reduce: '從源頭減低刺激：想要的事先講明點先可以得到。',
      replace: '教導替代行為：教一個攞到的動作，做到先給。唔好等爆發完先給。',
    }
  }
  if (/肚餓|餓|瞓|睡|舒服|不適/.test(label)) {
    return {
      reduce: `從源頭減低刺激：下次先處理「${label}」，再開始下一件事。`,
      replace: '教導替代行為：教一個動作或圖卡表示這件，做到就先停。',
    }
  }
  return {
    reduce: `從源頭減低刺激：改已經重複出現的「${label}」，令它下次少出現，或者先預告。`,
    replace: '教導替代行為：教一個動作或圖卡，用來表達同一個需要。做到就先停，或者先給。',
  }
}

export function triggerAnswer(count: number, labels: string[], speaks: boolean | null, consequences: string[]): string {
  if (count < 2) {
    return `已記低。而家有 ${count} 條片。一次片只係一次觀察，次數未夠，所以未給答案。未找到觸發點，所以未從源頭減低刺激，亦未教導替代行為。沒有規定要記滿幾多次，可以繼續記。`
  }
  const found = findRepeatedTrigger(labels)
  if (!found.found) {
    return '未找到觸發點。這幾條片的「最先出現」不是同一件，所以未從源頭減低刺激，亦未教導替代行為。可以繼續記。沒有規定要記滿幾多次。'
  }
  const key = triggerKey(found.label)
  const scolded = labels.some((label, index) => triggerKey(label) === key && /鬧|責罵/.test(consequences[index] ?? ''))
  const pair = methodFor(found.label)
  const speech = speaks === false ? '用動作或圖卡，唔好叫孩子講一句說話。' : ''
  const extra = scolded ? '唔好加碼鬧。' : ''
  return `「${found.label}」在多過一條片出現。${pair.reduce}${pair.replace}${speech}${extra}`
}

export function severityLabel(value: Severity | null): string {
  if (value === 'mild') return '冇人受傷'
  if (value === 'moderate') return '孩子弄亂咗物件'
  if (value === 'severe') return '有人受傷或當時危險'
  return '未記'
}

export function durationLine(first: number | null, last: number | null): string {
  if (first == null || last == null) return ''
  return `片長：最早 ${first} 秒，最近 ${last} 秒。`
}

export function severityChangeLine(first: Severity | null, last: Severity | null): string {
  if (!first || !last) return ''
  return `有冇人受傷：最早${severityLabel(first)}，最近${severityLabel(last)}。`
}

export function shownTrigger(text: string): string {
  const trimmed = text.trim()
  const flat = trimmed.replace(/\s/g, '')
  if (/打機唔得|打機不得|停打機|停電腦/.test(flat)) return '孩子打緊機，我叫孩子關機'
  return trimmed
}

export function sameTriggerLine(labels: string[]): string {
  if (labels.length < 2) return ''
  const found = findRepeatedTrigger(labels)
  if (found.found) return `爆發點是「${shownTrigger(found.label)}」。`
  return '這幾次各有一句。再見到同一句，就寫成爆發點。'
}

const NAMED = ['平板', '玩具', '食物', '功課', '打機', '沖涼', '食飯', '收玩具', '零食', '出街', '出門', '電視']

export type HelpRow = {
  antecedent: string
  outcome: string
  consequence: string
  behavior: string
  severity: Severity | null
  activity?: string
  place?: string
  people?: string
  body?: string
  observation?: string
}

const SKIP_STIMULUS = new Set(['冇，唔係某一個人', '平常', '冇，環境平常', '冇，未見到'])
const CLOSE_PEOPLE = new Set(['我', '另一位家長', '兄弟姐妹', '同住長輩', '媽媽', '爸爸', '媽咪', '爹哋'])

export type Stimulus = { slot: '事' | '人' | '地' | '身體' | '環境'; label: string; count: number; body?: string; withPeople?: string }

function splitList(value: string | undefined): string[] {
  return (value ?? '').split(/、|，/).map((item) => item.trim()).filter(Boolean)
}

function countsOf(values: string[]): Map<string, { label: string; n: number }> {
  const counts = new Map<string, { label: string; n: number }>()
  for (const raw of values) {
    const label = raw.trim()
    const key = triggerKey(label)
    if (!key || SKIP_STIMULUS.has(label)) continue
    const row = counts.get(key)
    if (row) row.n += 1
    else counts.set(key, { label, n: 1 })
  }
  return counts
}

function repeating(values: string[]): { label: string; count: number }[] {
  return [...countsOf(values).values()]
    .filter((item) => item.n >= 2)
    .sort((a, b) => b.n - a.n || a.label.localeCompare(b.label, 'zh-HK'))
    .map((item) => ({ label: item.label, count: item.n }))
}

export function householdPeople(family: string): string[] {
  const people = ['我']
  if (family.includes('另一位家長')) people.push('另一位家長')
  if (family.includes('兄弟姐妹')) people.push('兄弟姐妹')
  if (family.includes('長輩')) people.push('同住長輩')
  return people
}

function residentPeople(rows: HelpRow[], household: string[]): Set<string> {
  const resident = new Set(household.filter((person) => CLOSE_PEOPLE.has(person)))
  const counts = countsOf(rows.flatMap((row) => splitList(row.people)))
  for (const item of counts.values()) {
    if (!CLOSE_PEOPLE.has(item.label)) continue
    if (item.n >= 2 && item.n * 2 >= rows.length) resident.add(item.label)
  }
  return resident
}

function repeatedValue(values: string[]): { label: string; count: number } | null {
  const found = findRepeatedTrigger(values.map((item) => item.trim()).filter((item) => item && !SKIP_STIMULUS.has(item)))
  return found.found ? { label: found.label, count: found.count } : null
}

export function stimulusOf(rows: HelpRow[], household: string[] = []): Stimulus | null {
  const event = repeatedValue(rows.map((row) => row.antecedent))
  const body = repeatedValue(rows.map((row) => row.body ?? ''))
  const resident = residentPeople(rows, household.length ? household : ['我'])
  if (event) {
    const matched = rows.filter((row) => triggerKey(row.antecedent) === triggerKey(event.label))
    const together = [...resident].filter((person) => {
      if (person === '我' && /我叫|我話|我拿走/.test(event.label)) return false
      return matched.every((row) => splitList(row.people).includes(person))
    })
    return { slot: '事', label: event.label, count: event.count, body: body?.label, withPeople: together.join('、') }
  }
  const uncommon = repeating(rows.flatMap((row) => splitList(row.people).filter((person) => !resident.has(person))))
  if (uncommon.length) return { slot: '人', label: uncommon.map((item) => item.label).join('、'), count: uncommon[0].count, body: body?.label }
  const places = repeating(rows.flatMap((row) => splitList(row.place).filter((place) => place !== '屋企')))
  if (places.length) return { slot: '地', label: places.map((item) => item.label).join('、'), count: places[0].count, body: body?.label }
  const sense = repeating(rows.flatMap((row) => splitList(row.activity)))
  if (sense.length) return { slot: '環境', label: sense.map((item) => item.label).join('、'), count: sense[0].count, body: body?.label }
  if (body) return { slot: '身體', label: body.label, count: body.count }
  return null
}

export function stimulusLine(rows: HelpRow[], household: string[] = []): string {
  if (rows.length < 2) return ''
  const hit = stimulusOf(rows, household)
  if (!hit) return '呢幾次未見到同一樣。再見到，就寫成爆發點。'
  const name = hit.slot === '事' ? shownTrigger(hit.label) : spokenList(hit.label)
  const people = hit.withPeople ? `「${spokenList(hit.withPeople)}」要連同這件事。` : ''
  const extra = hit.body && hit.slot !== '身體' ? `個身體都有「${spokenList(hit.body)}」。而家先處理身體。` : ''
  return `爆發點是「${name}」。${people}${extra}`
}

export type LaterStep = { title: string; text: string }

export type ParentHelp = {
  label: string
  count: number
  now: string[]
  later: LaterStep[]
  firstTime?: boolean
}

function namedIn(text: string): string {
  return NAMED.find((item) => text.includes(item)) ?? ''
}

function mostCommon(values: string[]): string {
  const counts = new Map<string, number>()
  for (const value of values) {
    const text = value.trim()
    if (!text) continue
    counts.set(text, (counts.get(text) ?? 0) + 1)
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-HK'))[0]?.[0] ?? ''
}

function taskPhrase(label: string): string {
  const named = namedIn(label)
  if (/停/.test(label) && named) return `停${named}`
  if (/轉去/.test(label) && named) return `轉去${named}`
  if (/收玩具/.test(label)) return '收玩具'
  if (/出門/.test(label)) return '出門'
  if (named) return named
  return '下一件'
}

function withBody(help: ParentHelp, body?: string): ParentHelp {
  if (!body || help.now[0] === SAFETY) return help
  return { ...help, now: [`先處理「${body}」。你陪住佢，先給水或者坐低。`, ...help.now].slice(0, 3) }
}

function planForStimulus(hit: Stimulus, speaks: boolean | null): ParentHelp {
  if (hit.slot === '身體') {
    const plan = categoryPlan('body', speaks, true)
    return { label: hit.label, count: hit.count, now: plan.now, later: plan.later }
  }
  if (hit.slot === '環境') {
    return withBody({
      label: hit.label,
      count: hit.count,
      now: ['你陪住佢，行去靜一點、暗一點的一邊。', '先關小聲，或者開窗。'],
      later: [{ title: '下次之前', text: `下次「${hit.label}」之前，先減低它。` }],
    }, hit.body)
  }
  if (hit.slot === '地') {
    const scene = sceneId(hit.label, '', hit.label, '')
    if (scene) {
      const plan = scenePlan(scene, speaks, true, '', hit.label)
      return withBody({ label: hit.label, count: hit.count, now: plan.now, later: plan.later }, hit.body)
    }
  }
  const who = hit.label
  const copy: SceneCopy = hit.slot === '人'
    ? {
        nowSay: '你陪住佢。只講幾個字，語氣平靜。',
        nowShow: '你陪住佢。',
        nowNext: '等佢手腳慢返，先再做下一件。',
        once: `今次先記低係「${who}」。同一個人再出現，先講會見到邊個。`,
        ahead: `下次見到「${who}」之前，你行到孩子面前，先講會見到邊個。`,
        teach: '孩子平靜時，練一句「我想走開」。',
        teachShow: '孩子平靜時，練一次指一指門口，或者指你。',
        after: '佢手腳慢返，你講「你慢下來了」。語氣平靜、簡短。',
      }
    : {
        nowSay: '你陪住佢，行去靜一點的一邊。',
        nowShow: '你指一指靜的一邊。',
        nowNext: '等佢手腳慢返，先再做下一件。',
        once: `今次先記低係「${who}」。同一個地方再出現，先講會喺度做咩。`,
        ahead: `下次去「${who}」之前，先講會喺度做咩、做完去邊。`,
        teach: '孩子平靜時，練一句「我想離開」。',
        teachShow: '孩子平靜時，練一次指一指出口。',
        after: '離開之後，你講「你離開那裡了」。語氣平靜、簡短。',
      }
  const plan = packPlan(copy, speaks, true)
  return withBody({ label: hit.label, count: hit.count, now: plan.now, later: plan.later }, hit.body)
}

export function helpFor(rows: HelpRow[], speaks: boolean | null, household: string[] = []): ParentHelp | null {
  const hit = stimulusOf(rows, household)
  if (!hit) return firstScene(rows, speaks)
  if (hit.slot !== '事') return planForStimulus(hit, speaks)
  const found = { label: hit.label, count: hit.count }
  const key = triggerKey(found.label)
  const matched = rows.filter((row) => triggerKey(row.antecedent) === key)
  const outcome = mostCommon(matched.map((row) => row.outcome))
  const blob = `${found.label}\n${outcome}\n${matched.map((row) => row.behavior).join('\n')}`
  const danger = matched.some((row) => row.severity === 'severe' || looksDangerous(`${row.behavior}\n${row.outcome}`))
  if (danger) {
    return {
      label: found.label,
      count: found.count,
      now: [SAFETY],
      later: [],
    }
  }
  const activity = mostCommon(matched.map((row) => row.activity ?? ''))
  const place = mostCommon(matched.map((row) => row.place ?? ''))
  const extra = matched.map((row) => row.behavior).join('\n')
  const scene = sceneId(found.label, activity, place, extra)
  if (scene) {
    const plan = scenePlan(scene, speaks, true, objectIn(matched), found.label)
    return withBody({ label: found.label, count: found.count, now: plan.now, later: plan.later }, hit.body)
  }
  const category = categoryId(found.label, activity, place, extra)
  if (category) {
    const plan = categoryPlan(category, speaks, true)
    return withBody({ label: found.label, count: found.count, now: plan.now, later: plan.later }, hit.body)
  }
  const thing = namedIn(found.label) || namedIn(outcome) || namedIn(blob)
  const gotBack = /攞返/.test(outcome) ? namedIn(outcome) : ''
  const skipped = /沒有做/.test(outcome) ? namedIn(outcome) : ''
  const taken = /拿走/.test(found.label) ? namedIn(found.label) : ''
  const loud = /聲|嘈|電視/.test(found.label)
  const body = /肚餓|瞓|舒服/.test(found.label)
  const asked = /叫孩子/.test(found.label)
  const now = ['你陪住佢。只講幾個字，語氣平靜。']
  if (gotBack) now.push(`${gotBack}留到孩子手腳慢下來，你先再決定。`)
  else if (taken) now.push(`${taken}留到孩子手腳慢下來，你先再決定。`)
  else if (skipped) now.push(`${skipped}留到孩子手腳慢下來，你先再講。`)
  else if (loud) now.push(thing === '電視' ? '而家先把電視關細。' : '而家先把那個聲關細。')
  else if (body) now.push('你陪住佢。下一件等佢手腳慢返先做。')
  else if (asked) now.push('新的要求等孩子手腳慢下來再講。')
  now.push('等孩子手腳慢下來。新做法留到平靜時再教。')
  const task = taskPhrase(found.label)
  const object = gotBack || taken || thing || '那一件'
  const ahead = aheadStep(found.label, task, thing)
  const instead = insteadStep(found.label, speaks, skipped, object)
  const after = afterStep(gotBack, skipped)
  return withBody({
    label: found.label,
    count: found.count,
    now: now.slice(0, 3),
    later: [
      { title: '下次這一句之前', text: ahead },
      { title: '平靜時教另一個做法', text: instead },
      { title: '你事後怎樣做', text: after },
    ],
  }, hit.body)
}

type SceneId =
  | 'gameOff'
  | 'showerOut'
  | 'outingBack'
  | 'screenOff'
  | 'homework'
  | 'transit'
  | 'noisyMeal'
  | 'market'
  | 'fireDrill'
  | 'festivalLoud'
  | 'relatives'
  | 'uniform'
  | 'hair'
  | 'clinic'
  | 'planChange'
  | 'schoolCrowd'
  | 'queue'
  | 'siblings'
  | 'bumped'
  | 'body'

function sceneId(label: string, activity: string, place = '', extra = ''): SceneId | null {
  const text = `${label}\n${activity}\n${place}\n${extra}`
  if (/打機唔得|打機不得|停打機|停電腦|關機/.test(label)) return 'gameOff'
  if (/打機|電腦/.test(activity) && /停|關|轉|收/.test(label)) return 'gameOff'
  if (/(睇片|電視)/.test(text) && /停|關|唔得/.test(label)) return 'screenOff'
  if (/功課/.test(text)) return 'homework'
  if (/沖涼/.test(activity) && /出|停|完|轉/.test(label)) return 'showerOut'
  if (/沖涼/.test(label) && /出|停|完|轉/.test(label) && !/去沖涼/.test(label)) return 'showerOut'
  if (/返屋|返去|回家|不肯返|唔肯返/.test(label)) return 'outingBack'
  if (/出街|出門|出面/.test(`${label}${activity}`) && /返|回/.test(label)) return 'outingBack'
  if (/出門|出街/.test(activity) && /返|回|停/.test(label)) return 'outingBack'
  if (/理髮|剪髮|剪頭髮|剪甲|洗頭/.test(text)) return 'hair'
  if (/診所|牙科|醫院|輪候|候診/.test(text)) return 'clinic'
  if (/火警|演習/.test(text)) return 'fireDrill'
  if (/舞獅|煙花|鞭炮|炮仗/.test(text)) return 'festivalLoud'
  if (/親戚|叫人|拜年|敬茶|問成績|摸頭|團年|年夜飯/.test(text)) return 'relatives'
  if (/茶樓|酒樓|火鍋|大排檔|飯堂|食堂/.test(text)) return 'noisyMeal'
  if (/街市|商場|年宵|廟宇|燒香|燈會/.test(text)) return 'market'
  if (/港鐵|地鐵|巴士|小巴|高鐵|車廂|八達通|乘車|坐車/.test(text)) return 'transit'
  if (/校服|領帶|更衣室|體育服|換衫/.test(text)) return 'uniform'
  if (/改期|代課|風球|復課|改路|臨時改|轉堂|改課室|補習/.test(text)) return 'planChange'
  if (/走廊|操場|小息/.test(text)) return 'schoolCrowd'
  if (/排隊|取籌|叫號|安檢/.test(text)) return 'queue'
  if (/哥哥|弟弟|姐姐|妹妹/.test(text) && /搶|爭/.test(text)) return 'siblings'
  if (/被人碰到|擠到|人太迫/.test(text)) return 'bumped'
  if (/肚餓|冇瞓|瞓|唔舒服|太熱|濕/.test(label)) return 'body'
  return null
}

function firstScene(rows: HelpRow[], speaks: boolean | null): ParentHelp | null {
  const latest = [...rows].reverse().find((row) => row.antecedent.trim())
  if (!latest) return null
  if (latest.severity === 'severe' || looksDangerous(`${latest.behavior}\n${latest.outcome}`)) return null
  const activity = latest.activity ?? ''
  const place = latest.place ?? ''
  const scene = sceneId(latest.antecedent, activity, place, latest.behavior)
  if (scene) {
    const plan = scenePlan(scene, speaks, false, objectIn([latest]), latest.antecedent)
    return { label: latest.antecedent.trim(), count: 1, now: plan.now, later: plan.later, firstTime: true }
  }
  const category = categoryId(latest.antecedent, activity, place, latest.behavior)
  if (!category) return null
  const plan = categoryPlan(category, speaks, false)
  return { label: latest.antecedent.trim(), count: 1, now: plan.now, later: plan.later, firstTime: true }
}

type CategoryId = 'sense' | 'shift' | 'talk' | 'hard' | 'social' | 'refused' | 'body'

function categoryId(label: string, activity: string, place: string, extra: string): CategoryId | null {
  const where = `${label}\n${activity}\n${place}\n${extra}`
  if (/痛|便秘|肚痛|肚餓|冇瞓|太熱|濕|唔舒服|口渴|攰/.test(label)) return 'body'
  if (/表達|誤解|講唔出|聽唔明|圖卡|AAC/.test(where)) return 'talk'
  if (/太難|太多|做唔切|趕時間|功課/.test(where)) return 'hard'
  if (/輸|贏|比賽|分享|輪流/.test(where)) return 'social'
  if (/拿走|取消|被逼|強迫/.test(where)) return 'refused'
  if (/冇預告|無預告|路線|時間表|突然變/.test(where)) return 'shift'
  if (/燈光|太光|閃燈|氣味|臭|掩耳|人多/.test(where)) return 'sense'
  if (/聲|嘈/.test(label) && !/聲變/.test(label)) return 'sense'
  return null
}

type SceneCopy = {
  nowSay: string
  nowShow: string
  nowNext: string
  nowLast?: string
  nowLastShow?: string
  once: string
  ahead: string
  teach: string
  teachShow: string
  after: string
}

const DISTRACTORS = ['電視', '平板', '手機', '電話', '電腦', '打機', '玩具', '零食', '食物']

function namedDistract(text: string): string {
  const found = DISTRACTORS.find((item) => text.includes(item)) ?? ''
  return found === '電話' ? '手機' : found
}

function objectIn(rows: HelpRow[]): string {
  const hands = rows.map((row) => [row.behavior, row.outcome, row.observation, row.activity].filter(Boolean).join('\n')).join('\n')
  const rest = rows.map((row) => [row.antecedent, row.consequence].filter(Boolean).join('\n')).join('\n')
  return namedDistract(hands) || namedDistract(rest)
}

function awayLine(object: string): string {
  if (object === '電視') return '關電視'
  if (object === '平板') return '收起平板'
  if (object === '手機') return '收起手機'
  if (object === '電腦') return '關電腦'
  if (object === '打機') return '停打機'
  if (object === '玩具') return '放好玩具'
  if (object === '零食') return '放好零食'
  if (object === '食物') return '放好食物'
  return ''
}

function homeworkCopy(object: string): SceneCopy {
  const away = awayLine(object)
  if (!away) {
    return {
      nowSay: '你先指一指他手上或眼前那一件。只講那一件的名。',
      nowShow: '你指一指他手上或眼前那一件。',
      nowNext: '然後只講「收起，開始做功課」。等他收起，桌上只留這一題。他做這一題，你陪住佢。',
      nowLast: '他未收起，你再指一指那一件，再講一次「收起，開始做功課」。你陪住佢。',
      once: '他開始做了，你講「你開始做功課了」。今次先記低是哪一件。同一句再出現，做功課之前他先收起那一件。',
      ahead: '下次做功課之前，他先收起上次那一件。位子固定、安靜，桌上只留要用的。每次 3 題，做完休息一下。',
      teach: '孩子平靜時，練一次：他先收起那一件，坐到那個位子，開始第一題。你在旁邊。',
      teachShow: '孩子平靜時，練一次：他指一指那一件，再指那個位子，再指第一題。',
      after: '他做完這一題，你講「你做完這一題了」。其餘等他平靜再講。語氣平靜、簡短。',
    }
  }
  return {
    nowSay: `你指一指${object}。只講「${away}，開始做功課」。`,
    nowShow: `你指一指${object}，再指一指這一題。`,
    nowNext: `等他${away}。然後桌上只留這一題。他做這一題，你陪住佢。`,
    nowLast: `他未${away}，你再指一指${object}，再講一次「${away}，開始做功課」。你陪住佢。`,
    nowLastShow: `他未開始，你再指一指${object}，再指一指這一題。你陪住佢。`,
    once: `他開始做了，你講「你開始做功課了」。今次先記低是${object}。同一句再出現，做功課之前他先${away}。`,
    ahead: `下次做功課之前，他先${away}。你只講「${away}，開始做功課」。位子固定、安靜，桌上只留要用的。每次 3 題，做完休息一下。`,
    teach: `孩子平靜時，練一次：他自己${away}，坐到那個位子，開始第一題。你在旁邊。`,
    teachShow: `孩子平靜時，練一次：他指一指${object}，再指那個位子，再指第一題。`,
    after: '他做完這一題，你講「你做完這一題了」。其餘等他平靜再講。語氣平靜、簡短。',
  }
}

const SCENES: Record<Exclude<SceneId, 'homework'>, SceneCopy> = {
  gameOff: {
    nowSay: '你把 5 分鐘沙漏放在螢幕旁邊，轉起。你陪住佢。只講「沙漏完，存檔，然後停」。',
    nowShow: '你把 5 分鐘沙漏放在螢幕旁邊，轉起。你指一指沙漏，再指一指存檔。',
    nowNext: '沙流完，等他存檔、關機。你留在旁邊。平板等他手放下，你先再決定。',
    nowLast: '他未停，你指一指沙漏，再講一次「沙漏完，存檔，然後停」。你陪住佢。',
    nowLastShow: '他未停，你指一指沙漏，再指一指存檔。你陪住佢。',
    once: '沙流完，他關了，你講「你存好了」。今次先記低他打到哪裡。同一句再出現，開機前沙漏就放在螢幕旁。',
    ahead: '開機前，5 分鐘沙漏放在螢幕旁邊，由他轉起。講明沙流完就存檔、關機。關機後第一件是他肯做的。沙還剩一截，你行到旁邊，指著沙漏講「沙漏完，存檔，然後停」。',
    teach: '孩子平靜時，沙漏放在螢幕旁，由他轉一次。沙流完，他自己存檔、關機、把平板放在講好的地方。你在旁邊。',
    teachShow: '孩子平靜時，練一次：他轉沙漏，沙流完，指存檔，再指關機，把平板放在講好的地方。',
    after: '他關了，你講「你存好了」，並講下次幾點可以再打。語氣平靜、簡短。',
  },
  showerOut: {
    nowSay: '你留在門外。只講「時間到，毛巾在這裡」。',
    nowShow: '你留在門外。把毛巾舉高，等孩子看到。',
    nowNext: '等孩子出來。你留在門外。',
    once: '孩子出來，你把毛巾遞給他，講「你出來了」。今次先記低沖了幾耐。同一句再出現，先由他選時間。',
    ahead: '入浴室前，由孩子選 8 分鐘或 10 分鐘。計時器放在孩子看到、又淋不到水的地方。響了，你留在門外，講「時間到，毛巾在這裡」。',
    teach: '孩子平靜時，和他練一次：計時器響了，自己出來，你在門外把毛巾遞給他。',
    teachShow: '孩子平靜時，練一次：計時器響了，自己出來，你在門外把毛巾舉給孩子。',
    after: '孩子出來，你把毛巾遞給他，講「你出來了」。語氣平靜、簡短。',
  },
  outingBack: {
    nowSay: '你行到孩子面前。只講「我們去車站」。',
    nowShow: '你行到孩子面前。指一指去車站的方向。',
    nowNext: '你站在講好的出口等。',
    once: '孩子走過來，你講「我們按時間走了」。今次先記低當時在哪裡。同一句再出現，先把行程寫低。',
    ahead: '出門前寫低去哪裡、玩到幾點、幾點去車站，讓孩子可以隨時看。結束前約 5 分鐘，你行到孩子面前講「還有 5 分鐘，我們去車站」。',
    teach: '孩子平靜時，和他看一次那張時間，由孩子講「去車站」。',
    teachShow: '孩子平靜時，和他看一次那張時間，由孩子指一指車站。',
    after: '孩子走過來，你講「我們按時間走了」。語氣平靜、簡短。',
  },
  screenOff: {
    nowSay: '你行到旁邊。只講「看完這一節就停」。',
    nowShow: '你行到旁邊。指一指畫面，再指一指停。',
    nowNext: '等這一節播完。遙控留到孩子手腳慢下來，你先再決定。',
    nowLast: '這一節未完，你再講一次「看完這一節就停」。你陪住佢。',
    nowLastShow: '這一節未完，你再指一指畫面，再指一指停。你陪住佢。',
    once: '停了，你講「你停好了」。今次先記低看到哪一節。同一句再出現，先寫低看到哪裡停。',
    ahead: '開播前，你和孩子寫低看到哪一集或哪一節。結束前約 5 分鐘，你行到旁邊講「還有 5 分鐘，看完這一節就停」，並講停了之後第一件是什麼。',
    teach: '孩子平靜時，和他練一次自己按停，把遙控放在講好的地方。',
    teachShow: '孩子平靜時，練一次用手按停，再把遙控放在講好的地方。',
    after: '孩子停了，你講「你停好了」，並講下次幾點可以再看。語氣平靜、簡短。',
  },
  transit: {
    nowSay: '你行到孩子旁邊。只講「我在這裡，下一站落車」。',
    nowShow: '你行到孩子旁邊。指一指車門。',
    nowNext: '你們移到車門旁人少的一邊。',
    once: '出了閘，你講「你離開那班車了」。今次先記低乘的是哪一線。同一句再出現，先寫低乘車安排。',
    ahead: '出門前寫低乘哪線、哪一站落。人多就等下一班，或者行到車頭。耳罩由孩子自己戴上。高鐵安檢前，先把步驟寫成三行給他看。',
    teach: '孩子平靜時，練一句「太迫，下一班」，或者由他自己戴上耳罩。',
    teachShow: '孩子平靜時，練一次指車門，或者自己戴上耳罩。',
    after: '出閘後你講「你離開那班車了」，再去講好的下一件。語氣平靜、簡短。',
  },
  noisyMeal: {
    nowSay: '你和孩子移到邊位，或者先到外面。只講「我們坐這邊」。',
    nowShow: '你指一指邊位，或者指一指門口。',
    nowNext: '先把孩子平時吃的那碟放在他面前。',
    once: '坐下之後你講「我們換了位子」。今次先記低是哪一間。同一句再出現，先約好坐邊和吃哪碟。',
    ahead: '去茶樓、酒樓、飯堂或火鍋前，和他寫低坐邊位、吃哪兩碟他肯吃的。人聲大就先到外面等叫號。',
    teach: '孩子平靜時，練一句「太嘈，去外面」，或者「這碟我吃」。',
    teachShow: '孩子平靜時，練一次指門口，再指他吃的那碟。',
    after: '你講「你坐在這邊了」。他吃了，你講明你見到的那碟。語氣平靜、簡短。',
  },
  market: {
    nowSay: '你行到孩子旁邊。只講「我們去出口」。',
    nowShow: '你指一指出口。',
    nowNext: '你們行去樓梯間或出口，離開最吵的一段。',
    once: '到了出口，你講「你出來了」。今次先記低是哪一層。同一句再出現，先寫低入口和出口。',
    ahead: '去商場、街市、年宵或廟宇前，寫低去哪一層、哪一個出口。燒香和人多的一段可以繞開。耳罩由孩子自己戴。',
    teach: '孩子平靜時，練一句「去出口」，並和他看一次那張路線。',
    teachShow: '孩子平靜時，練一次指出口。',
    after: '到了出口，你講「你出來了」，再去講好的下一件。語氣平靜、簡短。',
  },
  fireDrill: {
    nowSay: '你和他一起行去出口。只講「跟著我去出口」。',
    nowShow: '你指一指出口，和他一起行。',
    nowNext: '到了集合處，你留在他旁邊。',
    once: '到了集合處，你講「你行到這裡了」。今次先記低是演習還是響鐘。同一句再出現，先走一次那條路。',
    ahead: '學校有演習之前，和他走一次由課室去集合處的路，寫低沿路的標記。真的要離開，仍然一起行去出口。',
    teach: '孩子平靜時，再走一次那條路，由他講「去出口」。',
    teachShow: '孩子平靜時，再走一次那條路，由他指出口。',
    after: '到了集合處，你講「你行到這裡了」。語氣平靜、簡短。',
  },
  festivalLoud: {
    nowSay: '你和他退到講好的角落。只講「我們站這裡」。',
    nowShow: '你指一指那個角落。',
    nowNext: '等這一輪鼓聲或煙花停，你們再決定走不走。',
    once: '離開聲源之後，你講「你離開那段聲了」。今次先記低是舞獅、煙花還是炮仗。同一句再出現，先約好站哪裡。',
    ahead: '去之前寫低舞獅或煙花在哪裡，你們站在多遠。他可以自己戴耳罩。開始前你行到面前講「響的時候我們站那裡」。',
    teach: '孩子平靜時，練一句「太響，去那邊」。',
    teachShow: '孩子平靜時，練一次指那個角落。',
    after: '離開之後你講「你離開那段聲了」，再去講好的下一件。語氣平靜、簡短。',
  },
  relatives: {
    nowSay: '你站在孩子旁邊。只講「我在這裡」。',
    nowShow: '你站在孩子旁邊。舉手示意親戚等一等。',
    nowNext: '你們可以先去房或走廊，等孩子手腳慢下來再打招呼。',
    once: '打過招呼，你講「你打過招呼了」，再讓他去講好的座位。今次先記低是哪一場。同一句再出現，先寫低要叫誰。',
    ahead: '團年、拜年或親戚來到之前，和他寫低要叫的人、叫完坐哪裡。問成績和摸頭，你先和親戚講好：孩子點頭或講一句名就夠。',
    teach: '孩子平靜時，練一次點頭或講「你好」，練完去講好的座位。',
    teachShow: '孩子平靜時，練一次點頭，再指一指他的座位。',
    after: '你講「你打過招呼了」，再讓他去講好的座位。語氣平靜、簡短。',
  },
  uniform: {
    nowSay: '你和他去人少的地方。只講「先解領，再換」。',
    nowShow: '你指一指領，再指一指要換的衣服。',
    nowNext: '替換的衣服放在他看到的地方。',
    once: '換好了，你講「你換好了」。今次先記低是哪一件衣服。同一句再出現，先讓他選內搭。',
    ahead: '換校服或體育服前，由他選內搭。領帶和領可以最後才戴。更衣室人多時，早一分鐘進去，或者在人少的角落換。',
    teach: '孩子平靜時，練一次自己解領、換衫、把校服放在固定的地方。',
    teachShow: '孩子平靜時，練一次指領、換衫、把校服放在固定的地方。',
    after: '你講「你換好了」。語氣平靜、簡短。',
  },
  hair: {
    nowSay: '你坐在孩子看得到的位置。只講「還有這一截」。',
    nowShow: '你坐在孩子看得到的位置。用手比一比還剩的長度。',
    nowNext: '先停一停，等孩子手腳慢下來再繼續。',
    once: '剪完或洗完，你講「你做完了」。今次先記低做到哪一步。同一句再出現，先寫低中間可以停一次。',
    ahead: '去理髮前寫低剪到哪裡、中間可以停一次。帶他穿過的毛巾。選人少的時段。剪甲、洗頭也先講停一次的位置。',
    teach: '孩子平靜時，在家用梳子演一次坐定、停、再繼續。',
    teachShow: '孩子平靜時，在家演一次坐下、舉手表示停、再繼續。',
    after: '做完你講「你做完了」，再去做講好的下一件。語氣平靜、簡短。',
  },
  clinic: {
    nowSay: '你和他坐在較靜的一角。只講「輪到我們再入」。',
    nowShow: '你指一指角落的座位。',
    nowNext: '叫號前你再指一次房門。',
    once: '出了房，你講「這一步做完了」。今次先記低是看哪一科。同一句再出現，先把步驟寫成三行。',
    ahead: '去診所、牙科或醫院前，寫低今日見誰、會做哪一步、做完去吃哪一件他肯吃的。耳罩由他自己戴。叫號前你再講一次。',
    teach: '孩子平靜時，練一句「我想出外等」。',
    teachShow: '孩子平靜時，練一次指門口，表示出外等。',
    after: '出來你講「這一步做完了」，再去講好的那一件。語氣平靜、簡短。',
  },
  planChange: {
    nowSay: '你把新安排寫給他看。只講「今次改了這一件，其他照舊」。',
    nowShow: '你把新安排寫給他看。指一指改了的那一行。',
    nowNext: '下一件等孩子手腳慢下來再做。',
    once: '他看完那三行，你講「你看了新安排」。今次先記低改了哪一件。同一句再出現，先在前一天寫低。',
    ahead: '知道會改期、代課、轉堂、風球復課或補習加堂，前一天寫低新時間、新地方、誰會在。臨時改，你寫三行：改了什麼、照舊的是什麼、完成後去哪。',
    teach: '孩子平靜時，和他讀一次那三行，由他講「其他照舊」。',
    teachShow: '孩子平靜時，和他看一次那三行，由他指「照舊」的那行。',
    after: '你講「你跟了新的那一件」，再做寫低的下一件。語氣平靜、簡短。',
  },
  schoolCrowd: {
    nowSay: '你行到孩子旁邊。只講「我們行這邊」。',
    nowShow: '你指一指人少的那邊。',
    nowNext: '你們去課室或樓梯人少的一側。',
    once: '到了課室，你講「你入到課室了」。今次先記低是哪一段走廊。同一句再出現，先寫低行哪邊。',
    ahead: '轉堂或小息前，和他寫低行哪邊。可以早一分鐘出門，等人少了再過走廊和操場。',
    teach: '孩子平靜時，練一句「人多，行這邊」。',
    teachShow: '孩子平靜時，練一次指人少的那邊。',
    after: '到了課室，你講「你入到課室了」。語氣平靜、簡短。',
  },
  queue: {
    nowSay: '你告訴孩子前面還有幾個。只講人數。',
    nowShow: '你用手比出前面還有幾個。',
    nowNext: '你們站在隊的側邊，少一點人貼身。',
    once: '輪到了，你講「輪到我們了」。今次先記低等的是哪一隊。同一句再出現，先寫低等待時做的一件事。',
    ahead: '去排隊、取籌、叫號或安檢前，寫低可能要等，並寫低等待時做的一件事，例如數人數，或看講好的一頁。',
    teach: '孩子平靜時，練一句「我想坐低等」。',
    teachShow: '孩子平靜時，練一次指座位，表示坐低等。',
    after: '輪到你講「輪到我們了」。語氣平靜、簡短。',
  },
  siblings: {
    nowSay: '你走到兩人中間。只講「先分開，我在這裡」。',
    nowShow: '你走到兩人中間。用手示意各退一步。',
    nowNext: '爭的那一件先放在講好的地方，等兩人手腳慢下來。',
    once: '分開之後，你講「你們先分開了」。今次先記低爭的是哪一件。同一句再出現，先寫低誰先用。',
    ahead: '之前寫低這一件誰先用、用幾耐、完了放哪裡。計時器放在兩人都看到的地方。',
    teach: '孩子平靜時，練一句「輪到我」，或者指計時器。',
    teachShow: '孩子平靜時，練一次指計時器，再指自己。',
    after: '你講「你等到了」，或者「你的時間完了」，再按寫低的順序。語氣平靜、簡短。',
  },
  bumped: {
    nowSay: '你站到孩子和人潮中間。只講「我在這邊」。',
    nowShow: '你站到孩子和人潮中間。舉手示意他過來。',
    nowNext: '你們移到人少的一邊。',
    once: '離開人潮，你講「你出來了」。今次先記低是在哪裡被人碰到。同一句再出現，先約好站外側。',
    ahead: '人多的地方，你預先站在外側。他可以戴帽或背囊，減少貼身。開始前講「太迫就站我這邊」。',
    teach: '孩子平靜時，練一句「我想多些位」，或者舉手示意你過來。',
    teachShow: '孩子平靜時，練一次舉手，示意你過來。',
    after: '離開人潮，你講「你出來了」。語氣平靜、簡短。',
  },
  body: {
    nowSay: '你陪住佢。先給水，或者讓孩子坐低。只講「先休息」。',
    nowShow: '你把水放到他看到的地方，或者指一指椅子。',
    nowNext: '下一件等他吃過、喝過或休息過。',
    once: '他休息過，你講「你休息過了」。今次先記低是餓、渴、熱、濕衫還是睡眠。同一句再出現，先在開始前處理這一件。',
    ahead: '出門或上課前，先看餓、渴、熱、濕衫、睡眠。先處理這一件，再開始下一件。',
    teach: '孩子平靜時，練一句「我肚餓」或「我想休息」。',
    teachShow: '孩子平靜時，練一次指水，或者指椅子。',
    after: '他吃過或休息過，你講「你休息過了」，再做下一件。語氣平靜、簡短。',
  },
}

function packPlan(copy: SceneCopy, speaks: boolean | null, repeated: boolean): { now: string[]; later: LaterStep[] } {
  const gesture = speaks === false
  const last = gesture ? (copy.nowLastShow ?? copy.nowLast) : copy.nowLast
  const now = [gesture ? copy.nowShow : copy.nowSay, copy.nowNext, last ?? '新做法留到平靜時再教。']
  if (!repeated) return { now, later: [{ title: '今次先這樣', text: copy.once }] }
  return {
    now,
    later: [
      { title: '下次這一句之前', text: copy.ahead },
      { title: '平靜時教另一個做法', text: gesture ? copy.teachShow : copy.teach },
      { title: '你事後怎樣做', text: copy.after },
    ],
  }
}

function screenAlreadyOff(label: string): boolean {
  return /關了|關咗|已經關|突然關|關掉/.test(label)
}

function screenOffDone(): SceneCopy {
  return {
    nowSay: '電視保持關掉。你陪住佢。不再講「關電視」。',
    nowShow: '你陪住佢。',
    nowNext: '等手腳慢下來。',
    nowLast: '他未慢下來，你陪住佢。',
    once: '他慢下來，你講「你慢下來了」。今次先記低是關了電視。同一句再出現，關之前先講「看完這一節就停」。',
    ahead: '下次關之前，先講「看完這一節就停」。這一節完了才關，並講關了之後第一件是什麼。',
    teach: '孩子平靜時，和他練一次：看完這一節，他自己按停。',
    teachShow: '孩子平靜時，練一次他自己按停。',
    after: '他慢下來，你陪住佢。下次幾點可以再看，等他平靜再講。語氣平靜、簡短。',
  }
}

function scenePlan(id: SceneId, speaks: boolean | null, repeated: boolean, object = '', label = ''): { now: string[]; later: LaterStep[] } {
  const copy = id === 'homework' ? homeworkCopy(object) : id === 'screenOff' && screenAlreadyOff(label) ? screenOffDone() : SCENES[id]
  return packPlan(copy, speaks, repeated)
}

const CATEGORIES: Record<CategoryId, SceneCopy> = {
  sense: {
    nowSay: '你和他離開最嘈、最光或味道最重的位置。只講「我們去靜的一邊」。',
    nowShow: '你指一指靜的一邊。',
    nowNext: '耳罩或帽由他自己戴。聲可以關細的，你先關細。燈可以關掉的，你先關。',
    once: '到了靜的一邊，你講「你離開那裡了」。今次先記低是聲、光、人、觸還是味。同一句再出現，先寫低靜的一邊在哪裡。',
    ahead: '下次去之前，寫低靜的一邊在哪裡。耳罩放在他拿得到的地方，由他自己戴。',
    teach: '孩子平靜時，練一句「太嘈」或「太光」。',
    teachShow: '孩子平靜時，練一次指耳罩，或者指靜的一邊。',
    after: '你講「你離開那裡了」，再去講好的下一件。語氣平靜、簡短。',
  },
  shift: {
    nowSay: '你寫三行給他看：改了什麼、照舊的是什麼、完成後去哪。只講「其他照舊」。',
    nowShow: '你把三行寫給他看，指一指改了的那一行。',
    nowNext: '下一件等孩子手腳慢下來再做。',
    once: '他看完，你講「你看了新安排」。今次先記低改了哪一件。同一句再出現，前一天先寫這三行。',
    ahead: '知道路線或時間表會改，前一天寫低：改了什麼、照舊的是什麼、完成後去哪。',
    teach: '孩子平靜時，和他讀一次那三行，由他講「其他照舊」。',
    teachShow: '孩子平靜時，和他看一次那三行，由他指照舊的那行。',
    after: '你講「你跟了新的那一件」，再做寫低的下一件。語氣平靜、簡短。',
  },
  talk: {
    nowSay: '你寫兩個詞給他指：「休息」「幫忙」。只講「指一個」。',
    nowShow: '你舉起「休息」和「幫忙」，等他指。',
    nowNext: '他指了哪一個，你就先做那一個。',
    once: '你講明他指了的那一個。今次先記低他指了休息還是幫忙。同一句再出現，把這兩個詞放在固定的地方。',
    ahead: '「休息」和「幫忙」寫在紙上，放在固定、他拿得到的地方。',
    teach: '孩子平靜時，練一次指「休息」或「幫忙」，你立刻做那一個。',
    teachShow: '孩子平靜時，練一次指「休息」或「幫忙」，你立刻做那一個。',
    after: '他用了，你講明你見到的那一個。語氣平靜、簡短。',
  },
  hard: {
    nowSay: '你把其餘的先蓋住，只留眼前這一題或這一步。只講「先做這一個」。',
    nowShow: '你指一指眼前這一個，其餘用紙蓋住。',
    nowNext: '計時先放低。這一個做完再算。',
    once: '你講「你做完這一個了」。今次先記低是哪一題。同一句再出現，先拆開再做。',
    ahead: '下次拆開，每次只做 3 題，或者把步驟寫成三行。做完這三個先停。',
    teach: '孩子平靜時，練一句「太多，先做一個」。',
    teachShow: '孩子平靜時，練一次指眼前這一個。',
    after: '你講「你做完這一個了」。其餘等他平靜再講。語氣平靜、簡短。',
  },
  social: {
    nowSay: '你只講一句他而家的位置：前面還有幾個、輪到誰，或者這一局完了。',
    nowShow: '你用手比出還有幾個，或者指一指邊位。',
    nowNext: '你們站到側邊，離開正在爭或正在比的中間。',
    once: '你講「你在這邊了」。今次先記低是等、分享、輸贏還是規則。同一句再出現，開始前先寫低。',
    ahead: '開始前寫低要等幾耐、誰先、完了去哪裡坐。',
    teach: '孩子平靜時，練一句「輪到我」或「這一局完了」。',
    teachShow: '孩子平靜時，練一次指自己，再指邊位。',
    after: '你講「你等到了」，或者「這一局完了」，再去寫低的座位。語氣平靜、簡短。',
  },
  refused: {
    nowSay: '被拿走的物件留在原地。只講「手腳慢了，你先再決定」。',
    nowShow: '你指一指物件放著的地方。',
    nowNext: '你寫低這件何時可以再做。要他一起做的那一件，他可以先站在旁邊。',
    once: '你講「這件留在這裡」。今次先記低是哪一件。同一句再出現，拿走或取消前先寫低何時可以再做。',
    ahead: '拿走或取消之前，先寫低何時可以再做，或者現在可以選的另一個。',
    teach: '孩子平靜時，練一句「何時可以再做」，或者指那張時間。',
    teachShow: '孩子平靜時，練一次指那張時間。',
    after: '你守住寫低的時間。到了就講「而家可以做了」。語氣平靜、簡短。',
  },
  body: {
    nowSay: '你先給水，指一指廁所，或者讓孩子坐低。只講「先休息」。',
    nowShow: '你指一指水、廁所或椅子。',
    nowNext: '下一件等他喝過、去過廁所或坐過。',
    once: '你講「你休息過了」。今次先記低是痛、肚、餓、渴還是睡眠。同一句再出現，出門或上課前先處理。',
    ahead: '出門或上課前先看痛、肚、餓、渴、熱、濕衫、睡眠。先處理這一件，再開始下一件。',
    teach: '孩子平靜時，練講「我痛」或「我想去廁所」。',
    teachShow: '孩子平靜時，練一次指廁所，或者指痛的位置。',
    after: '你講「你休息過了」，再做下一件。語氣平靜、簡短。',
  },
}

function categoryPlan(id: CategoryId, speaks: boolean | null, repeated: boolean): { now: string[]; later: LaterStep[] } {
  return packPlan(CATEGORIES[id], speaks, repeated)
}

function aheadStep(label: string, task: string, thing: string): string {
  if (/肚餓|瞓|舒服/.test(label)) return `下次做下一件之前，你先處理「${label}」。孩子吃過、休息過、舒服了，再開始。`
  if (/聲|嘈|電視/.test(label)) {
    return thing === '電視'
      ? '下次之前，你先把電視關細，或者先去靜一點的地方，再做下一件。'
      : '下次之前，你先把那個聲關細，或者先去靜一點的地方，再做下一件。'
  }
  if (/功課/.test(label)) {
    const away = awayLine(namedDistract(label))
    return away
      ? `下次做功課之前，他先${away}。你只講「${away}，開始做功課」。位子固定、安靜，桌上只留要用的。每次 3 題，做完休息一下。`
      : '下次做功課之前，他先收起上次那一件。位子固定、安靜，桌上只留要用的。每次 3 題，做完休息一下。'
  }
  if (/轉|停|收玩具|出門/.test(label)) return `下次你叫孩子${task}之前約 5 分鐘，你行到孩子面前預告，用計時器或倒數。等孩子應一聲，再轉。`
  return `下次之前，你先講${thing || '這一件'}可以在甚麼時候做、怎樣先可以得到。提早約 5 分鐘預告，用計時器，到時先停。`
}

function insteadStep(label: string, speaks: boolean | null, skipped: string, object: string): string {
  const calm = '一見到先兆，你帶佢去靜啲嘅地方，陪住佢，或者飲啖水。'
  if (speaks === false) {
    if (skipped || /功課|叫孩子做/.test(label)) return `孩子平靜時，教一個牌子：「我需要幫忙」或者「我需要休息」。${calm}`
    return `孩子平靜時，教一個動作表示想要${object}，做到你先給。${calm}`
  }
  if (skipped || /功課|叫孩子做/.test(label)) return `孩子平靜時，教孩子講「我唔識，可唔可以幫我」，或者舉牌「我需要休息」。${calm}`
  return `孩子平靜時，教孩子用一句或一個動作表示想要${object}，做到你先給。${calm}`
}

function afterStep(gotBack: string, skipped: string): string {
  const hold = gotBack
    ? `孩子手腳慢下來之後，你先再決定${gotBack}。`
    : skipped
      ? `${skipped}留到孩子平靜，你先再講。`
      : '你守住原先講好的安排。'
  return `${hold}語氣平靜、簡短。如果今次孩子用了新做法，或者順利過渡，你即刻講明你見到的那一件。`
}

export function immediateText(help: ParentHelp, speaks: boolean | null, hasImage: boolean): string {
  const steps = help.now.length === 1 ? help.now[0] : help.now.map((line, index) => `${index + 1}. ${line}`).join('\n')
  const speech = speaks === false ? '\n用動作或牌子。' : ''
  return `${comfortLines(hasImage).join('\n')}\n這 ${help.count} 次之前都是「${shownTrigger(help.label)}」。\n${steps}${speech}`
}

export function vague(text: string): boolean {
  const trimmed = text.trim()
  if (!trimmed) return true
  return /^(發脾氣|唔聽話|好激|崩潰|情緒|失控|好差|好嬲|唔得)[。！!]?$/.test(trimmed)
}

export function exampleFor(step: AnswerStep): string {
  if (step === 'A') return '我話打機唔得'
  if (step === 'P') return '客廳'
  if (step === 'W') return '媽媽'
  if (step === 'G') return '有聲、燈光'
  if (step === 'N') return '孩子的聲變大'
  if (step === 'B') return '轉圈、掩耳'
  if (step === 'V') return '十多分鐘'
  if (step === 'O') return '孩子沒有做功課'
  return '我留低陪孩子'
}

type AnswerStep = 'A' | 'P' | 'W' | 'G' | 'N' | 'B' | 'C' | 'V' | 'O'
