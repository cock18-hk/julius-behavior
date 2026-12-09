export type TutorTurn = { role: 'user' | 'assistant'; content: string }
export type TutorTask = 'guide' | 'praise' | 'explain'

const URL = 'https://space.ai-builders.com/backend/v1/chat/completions'
const TOKEN = (import.meta.env.VITE_AI_BUILDER_TOKEN as string | undefined) ?? ''

export function tutorAvailable() {
  return TOKEN.length > 0
}

const SYS_ZH =
  '你係一位好有耐性嘅老師，而家陪住一個中學生做練習（中一至中三）。佢有自閉症，理解慢啲，但智力正常。規矩：' +
  '一，句子要短，用字簡單，語氣溫和，多鼓勵。' +
  '二，用繁體中文，唔好用 emoji。' +
  '三，引導嗰陣絕對唔准講出答案或者答案嘅關鍵字；每次只問一條短問題，等佢自己諗到。' +
  '四，引導之前先分析：用一兩句講明題目問緊乜、佢答咗乜、差喺邊度；分析嗰陣一樣唔准講出最終答案。' +
  '五，題目範圍大（例如文言文、一題有幾個部分、篇章長）就要再細分：一次只帶佢行一小步，例如文言文先解一個字、譯一句，唔好一次過問晒成篇。' +
  '六，解釋答案嗰陣先可以講答案：第一句直接講出正確答案，再用一兩句簡單解釋，唔好再問問題。' +
  '七，讚人嗰陣要具體講佢做啱咗咩，一句起兩句止，唔好浮誇。'

const SYS_EN =
  'You are a very patient tutor sitting beside a secondary student (Form 1 to Form 3). He is autistic, a bit slow, but of normal intelligence. Rules: ' +
  '1) Use short, simple sentences; be warm and encouraging. 2) Reply in simple English, no emojis. ' +
  '3) When guiding, never reveal the answer or its key words; ask only ONE short guiding question at a time so he can think it out himself. ' +
  '4) Before guiding, briefly analyze: in one or two short sentences say what the question asks, what he answered, and where the gap is — still without revealing the final answer. ' +
  '5) If the question has a wide scope (several parts, a long passage), break it into smaller steps: take only one tiny step at a time, never the whole thing at once. ' +
  '6) Only when explaining may you state the answer: say the correct answer plainly in the first sentence, then one or two short sentences of explanation, and ask no more questions. ' +
  '7) When praising, be specific about what he did right, one or two sentences only.'

export async function askTutor(input: {
  lang: 'zh' | 'en'
  task: TutorTask
  question: string
  answer: string
  missed: string[]
  history: TutorTurn[]
}): Promise<string> {
  const taskLine =
    input.task === 'guide'
      ? '佢有啲地方未寫中。先用一兩句分析：題目問緊乜、佢答咗乜、差喺邊度（唔准講答案）；題目範圍大就細分，一次只帶一小步；然後問一條短問題。如果佢啱啱回應咗，就接住佢嘅回應繼續分析同引導。'
      : input.task === 'praise'
        ? '佢全部寫中。具體讚佢做啱咗咩。'
        : '佢答咗三次都答唔到。引導完畢，而家公佈答案：第一句直接講「未寫中嘅重點」入面嘅正確答案，再用一兩句短話解釋點解，唔好再問問題。'
  const brief = `題目：${input.question}\n佢答咗：${input.answer}\n未寫中嘅重點：${input.missed.join('；')}\n而家嘅任務：${taskLine}`
  const res = await fetch(URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'deepseek',
      max_tokens: 320,
      messages: [
        { role: 'system', content: input.lang === 'zh' ? SYS_ZH : SYS_EN },
        { role: 'user', content: brief },
        ...input.history,
      ],
    }),
  })
  if (!res.ok) throw new Error(`tutor ${res.status}`)
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] }
  const text = data.choices?.[0]?.message?.content?.trim() ?? ''
  if (!text) throw new Error('tutor empty')
  return text
}
