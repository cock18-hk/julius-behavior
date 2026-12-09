const STORAGE = 'julius-parent-ai'

export type ParentKind = 'google' | 'openai' | 'deepseek' | 'other'

export type ParentAi = {
  kind: ParentKind
  key: string
  base: string
  model: string
}

type Part = { type: string; text?: string; image_url?: { url: string } }
type Content = string | Part[]
type Message = { role: string; content: Content }

const KINDS: ParentKind[] = ['google', 'openai', 'deepseek', 'other']

export function loadParentAi(): ParentAi | null {
  try {
    const raw = localStorage.getItem(STORAGE)
    if (!raw) return null
    const data = JSON.parse(raw) as Partial<ParentAi>
    const key = typeof data.key === 'string' ? data.key.trim() : ''
    if (!key) return null
    if (!data.kind || !KINDS.includes(data.kind)) return null
    return {
      kind: data.kind,
      key,
      base: typeof data.base === 'string' ? data.base.trim() : '',
      model: typeof data.model === 'string' ? data.model.trim() : '',
    }
  } catch {
    return null
  }
}

export function saveParentAi(ai: ParentAi) {
  localStorage.setItem(
    STORAGE,
    JSON.stringify({
      kind: ai.kind,
      key: ai.key.trim(),
      base: ai.base.trim(),
      model: ai.model.trim(),
    }),
  )
}

export function seesPictures(ai: ParentAi | null = loadParentAi()) {
  if (!ai?.key) return false
  if (ai.kind === 'deepseek') return false
  if (ai.kind === 'other' && !ai.base) return false
  return true
}

export async function askParent(messages: Message[]): Promise<string> {
  const ai = loadParentAi()
  if (!ai) throw new Error('ai none')
  if (ai.kind === 'google') return askGoogle(ai, messages)
  return askChat(ai, messages)
}

async function askGoogle(ai: ParentAi, messages: Message[]): Promise<string> {
  const model = 'gemini-2.5-flash'
  const system = messages.filter((row) => row.role === 'system').map((row) => asText(row.content)).filter(Boolean).join('\n')
  const contents = messages
    .filter((row) => row.role !== 'system')
    .map((row) => ({
      role: row.role === 'assistant' ? 'model' : 'user',
      parts: toGeminiParts(row.content),
    }))
    .filter((row) => row.parts.length > 0)
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': ai.key },
    body: JSON.stringify({
      systemInstruction: system ? { parts: [{ text: system }] } : undefined,
      contents,
      generationConfig: { maxOutputTokens: 2000 },
    }),
  })
  if (!res.ok) throw new Error(`ai ${res.status}`)
  const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] }
  const text = data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('').trim() ?? ''
  if (!text) throw new Error('ai empty')
  return text
}

async function askChat(ai: ParentAi, messages: Message[]): Promise<string> {
  const url =
    ai.kind === 'deepseek'
      ? 'https://api.deepseek.com/chat/completions'
      : ai.kind === 'openai'
        ? 'https://api.openai.com/v1/chat/completions'
        : ai.base
  const model = ai.kind === 'deepseek' ? 'deepseek-chat' : ai.kind === 'openai' ? ai.model || 'gpt-4o' : ai.model || 'gpt-4o'
  if (!url) throw new Error('ai none')
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ai.key}` },
    body: JSON.stringify({ model, max_tokens: 2000, messages }),
  })
  if (!res.ok) throw new Error(`ai ${res.status}`)
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] }
  const text = data.choices?.[0]?.message?.content?.trim() ?? ''
  if (!text) throw new Error('ai empty')
  return text
}

function asText(content: Content) {
  if (typeof content === 'string') return content
  return content.map((part) => part.text ?? '').join('\n')
}

function toGeminiParts(content: Content) {
  if (typeof content === 'string') return [{ text: content }]
  const parts: { text?: string; inlineData?: { mimeType: string; data: string } }[] = []
  for (const part of content) {
    if (part.type === 'text' && part.text) parts.push({ text: part.text })
    const url = part.image_url?.url ?? ''
    const matched = url.match(/^data:(.+);base64,(.+)$/)
    if (matched) parts.push({ inlineData: { mimeType: matched[1], data: matched[2] } })
  }
  return parts
}
