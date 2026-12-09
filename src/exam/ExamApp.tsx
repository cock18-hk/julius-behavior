import { useEffect, useRef, useState } from 'react'
import { isHit, itemLine, subjects, warmPairs, type Question, type Subject } from './questions'
import { askTutor, tutorAvailable, type TutorTurn } from './tutor'

type View = { name: 'home' } | { name: 'practice'; subject: number } | { name: 'warm' }

type Given = { picked: number; written: string }

function formatTime(total: number) {
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

function MarkableText({ text }: { text: string }) {
  const parts = text.match(/[㐀-鿿]|[A-Za-z0-9']+|./g) ?? []
  return (
    <>
      {parts.map((part, i) => {
        if (/\s/.test(part)) return <span key={i}>{part}</span>
        if (/[㐀-鿿]|[A-Za-z0-9']/.test(part)) return <Char key={i} ch={part} />
        return <span key={i}>{part}</span>
      })}
    </>
  )
}

function Char({ ch }: { ch: string }) {
  const [on, setOn] = useState(false)
  return (
    <button type="button" className="ch" aria-pressed={on} onClick={() => setOn((v) => !v)}>
      {ch}
    </button>
  )
}

function Help({ q, shown }: { q: Question; shown: boolean }) {
  return (
    <div className="help">
      <p>1　題目的字，自己點。再點一次就取消。</p>
      <p>2　{q.say}</p>
      <p>3　先開空位。空位上不寫分數。</p>
      {q.slots.map((slot) => (
        <p className="slot" key={slot}>
          {slot}：
        </p>
      ))}
      <p>4　標準答案放進空位。{shown ? '' : '對完答案才放進來。'}</p>
      {shown
        ? q.items.map((item, i) => (
            <p className="slot" key={i}>
              {itemLine(item)}
            </p>
          ))
        : null}
      <p>5　根據你的答案，自己做一條對應的問題。</p>
      <textarea className="own" rows={3} placeholder="在這裡寫你做的那條問題" />
    </div>
  )
}

function playListen(text: string, lang: string) {
  if (!window.speechSynthesis) return false
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = lang
  window.speechSynthesis.speak(utterance)
  return true
}

function Home({ onSubject, onWarm }: { onSubject: (i: number) => void; onWarm: () => void }) {
  return (
    <main className="home">
      <p className="kicker">揀一科。跟住話我知邊部分唔明白。</p>
      <h1>做邊科？</h1>
      <div className="subjects">
        {subjects.map((subject, i) => (
          <button type="button" className="skill" key={subject.name} onClick={() => onSubject(i)}>
            {subject.name}
          </button>
        ))}
      </div>
      <button type="button" className="link" onClick={onWarm}>
        熱身：問題詞
      </button>
    </main>
  )
}

function QuestionTurn({
  q,
  n,
  total,
  answer,
  live,
  onAnswer,
  onNext,
  reveal = true,
}: {
  q: Question
  n: number
  total: number
  answer: Given | null
  live: boolean
  onAnswer: (given: Given) => void
  onNext: () => void
  reveal?: boolean
}) {
  const [picked, setPicked] = useState(-1)
  const [draft, setDraft] = useState('')
  const [helpOpen, setHelpOpen] = useState(false)
  const [listenNote, setListenNote] = useState('')
  const shown = answer != null
  const ready = q.mode === 'one' ? picked >= 0 : draft.trim().length > 0

  return (
    <>
      <div className="msg">
        <div className="bubble">
          <div className="meta">
            <span className="pill kind">{q.kind}</span>
            <span className="pill topic">{q.topic}</span>
            <span className="count">
              {n + 1} / {total}
            </span>
          </div>
          {q.lead ? (
            <p className="lead">
              <MarkableText text={q.lead} />
            </p>
          ) : null}
          {q.listen ? (
            <div className="listen">
              <button
                type="button"
                className="playbtn"
                onClick={() => {
                  const ok = playListen(q.listen ?? '', q.listenLang ?? 'zh-HK')
                  setListenNote(ok ? '' : '呢部機讀唔出聲。對完答案會見到聽到嘅字。')
                }}
              >
                ▶ 播放
              </button>
              <p>{shown ? '' : listenNote || '先聽，對完答案先會見到啲字。'}</p>
            </div>
          ) : null}
          {q.quote ? (
            <p className="quote">
              <MarkableText text={q.quote} />
            </p>
          ) : null}
          <h2>
            <MarkableText text={q.title} />
          </h2>
          {!shown && q.mode === 'one' ? (
            <div className="choices">
              {q.options?.map((label, i) => (
                <button type="button" className="choice" key={label} aria-pressed={picked === i} onClick={() => setPicked(i)}>
                  {label}
                </button>
              ))}
            </div>
          ) : null}
          {!shown && q.mode !== 'one' ? (
            <textarea className="answer" rows={3} placeholder="喺呢度寫答案" value={draft} onChange={(e) => setDraft(e.target.value)} />
          ) : null}
          {live && !shown ? (
            <button
              type="button"
              className="send"
              disabled={!ready}
              onClick={() => onAnswer({ picked, written: q.mode === 'one' ? '' : draft.trim() })}
            >
              提交
            </button>
          ) : null}
          <button type="button" className="link" onClick={() => setHelpOpen((v) => !v)}>
            想人幫忙分析題目
          </button>
          <div hidden={!helpOpen}>
            <Help q={q} shown={shown} />
          </div>
        </div>
      </div>
      {shown ? (
        <div className="msg me">
          <div className="bubble">{q.mode === 'one' ? (q.options?.[answer.picked] ?? '') : answer.written}</div>
        </div>
      ) : null}
      {shown && reveal ? (
        <div className="msg">
          <div className="bubble">
            {q.essayNote ? <p>{q.essayNote}</p> : null}
            {q.items.map((item, i) => {
              const hit = isHit(q, item, answer.picked, answer.written)
              return (
                <div className={'row ' + (hit ? 'hit' : 'miss')} key={i}>
                  <span className="tag">{hit ? '寫中' : '未寫中'}</span>
                  <span>{itemLine(item)}</span>
                </div>
              )
            })}
            {q.listen ? <p className="heard">聽到嘅字：{q.listen}</p> : null}
            {live ? (
              <button type="button" className="send" onClick={onNext}>
                {n + 1 >= total ? '完成呢部分' : '下一題'}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  )
}

function topicsOf(subject: Subject) {
  const names: string[] = []
  for (const question of subject.questions) {
    if (!names.includes(question.topic)) names.push(question.topic)
  }
  return names
}

function normText(s: string) {
  return s.toLowerCase().replace(/[\s　、，。,.:'/()（）\-–—]/g, '')
}

function matchTopics(subject: Subject, input: string): string[] {
  const key = normText(input)
  if (!key) return []
  return topicsOf(subject).filter((topic) => {
    const whole = normText(topic)
    if (whole === key) return true
    if (key.length >= 2 && (whole.includes(key) || key.includes(whole))) return true
    return topic.split('　').some((frag) => {
      const f = normText(frag)
      return f.length >= 2 && key.length >= 2 && (f.includes(key) || key.includes(f))
    })
  })
}

type Recog = {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onend: (() => void) | null
  onerror: (() => void) | null
  start: () => void
}

function recogCtor(): (new () => Recog) | null {
  const w = window as unknown as {
    SpeechRecognition?: new () => Recog
    webkitSpeechRecognition?: new () => Recog
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

function TopicAsk({ lang, onSay }: { lang: string; onSay: (text: string) => void }) {
  const [text, setText] = useState('')
  const [listening, setListening] = useState(false)
  const Ctor = recogCtor()

  function go(value: string) {
    const said = value.trim()
    if (said) onSay(said)
    setText('')
  }

  function listen() {
    if (!Ctor || listening) return
    const r = new Ctor()
    r.lang = lang
    r.interimResults = false
    r.maxAlternatives = 1
    r.onresult = (e) => {
      const said = e.results[0]?.[0]?.transcript ?? ''
      if (said) go(said)
    }
    r.onend = () => setListening(false)
    r.onerror = () => setListening(false)
    setListening(true)
    r.start()
  }

  return (
    <div className="topic-ask">
      <textarea
        className="own"
        rows={2}
        value={text}
        placeholder="講或者寫低你唔明白的部分"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            go(text)
          }
        }}
      />
      <button type="button" className="send" disabled={!text.trim()} onClick={() => go(text)}>
        送出
      </button>
      {Ctor ? (
        <button type="button" className="mic" aria-pressed={listening} onClick={listen}>
          {listening ? '聽緊…' : '🎤 講'}
        </button>
      ) : null}
    </div>
  )
}

function TopicChoices({ subject, only, onPick }: { subject: Subject; only?: string[]; onPick: (topic: string) => void }) {
  const groups = new Map<string, string[]>()
  for (const topic of only ?? topicsOf(subject)) {
    const cat = topic.includes('　') ? topic.slice(0, topic.indexOf('　')) : ''
    if (!groups.has(cat)) groups.set(cat, [])
    groups.get(cat)?.push(topic)
  }
  return (
    <div className="choices">
      {[...groups.entries()].map(([cat, list]) => (
        <div className="tgroup" key={cat || '_'}>
          {cat ? <p className="tcat">{cat}</p> : null}
          {list.map((topic) => {
            const label = cat ? topic.slice(cat.length + 1) : topic
            return (
              <button type="button" className="choice topic" key={topic} onClick={() => onPick(topic)}>
                {label}
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}

type TutorMsg = { who: 'ai' | 'me'; text: string }
type TutorCtx = { question: string; answer: string; missed: string[] }

function mcGotIt(q: Question, text: string) {
  const idx = q.answer ?? -1
  if (idx < 0) return false
  const letter = String.fromCharCode(65 + idx)
  const t = normText(text)
  if (t === letter.toLowerCase()) return true
  const opt = normText((q.options?.[idx] ?? '').replace(/^[A-D]　?/, ''))
  return opt.length >= 6 && t.includes(opt.slice(0, 6).toLowerCase())
}

function Chat({ subject, onHome }: { subject: Subject; onHome: () => void }) {
  const [topic, setTopic] = useState<string | null>(null)
  const [queue, setQueue] = useState<Question[]>([])
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<(Given | null)[]>([])
  const [miss, setMiss] = useState<string | null>(null)
  const [cands, setCands] = useState<string[] | null>(null)
  const [tutor, setTutor] = useState<{ msgs: TutorMsg[]; busy: boolean; done: boolean; ctx: TutorCtx } | null>(null)
  const [tutorDraft, setTutorDraft] = useState('')
  const [praise, setPraise] = useState<string | null>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const askLang = ['英文', '數學', '科學', '歷史', '地理'].includes(subject.name) ? 'en-US' : 'zh-HK'
  const tutorLang: 'zh' | 'en' = askLang === 'en-US' ? 'en' : 'zh'
  const asking = topic == null
  const q = asking ? null : queue[index]

  useEffect(() => () => window.speechSynthesis?.cancel(), [])

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [index, answers, topic])

  function startPart(name: string) {
    setMiss(null)
    setCands(null)
    const questions = subject.questions.filter((question) => question.topic === name)
    setTopic(name)
    setQueue(questions)
    setIndex(0)
    setAnswers(questions.map(() => null))
    setTutor(null)
    setTutorDraft('')
    setPraise(null)
  }

  function say(text: string) {
    const hits = matchTopics(subject, text)
    if (hits.length === 1) {
      startPart(hits[0])
      return
    }
    if (hits.length > 1) {
      setMiss(null)
      setCands(hits)
      return
    }
    setMiss(text)
    setCands(null)
  }

  function answerCurrent(given: Given) {
    setAnswers((prev) => prev.map((item, i) => (i === index ? given : item)))
    const question = queue[index]
    if (!question || !tutorAvailable()) return
    const missed = question.items.filter((item) => !isHit(question, item, given.picked, given.written)).map(itemLine)
    const ctx: TutorCtx = {
      question: question.title + (question.quote ? `（篇章節錄：${question.quote.slice(0, 280)}）` : ''),
      answer: question.mode === 'one' ? (question.options?.[given.picked] ?? '') : given.written,
      missed,
    }
    if (missed.length === 0) {
      setPraise(null)
      void askTutor({ lang: tutorLang, task: 'praise', ...ctx, history: [] })
        .then(setPraise)
        .catch(() => {})
      return
    }
    setTutor({ msgs: [], busy: true, done: false, ctx })
    void askTutor({ lang: tutorLang, task: 'guide', ...ctx, history: [] })
      .then((text) => setTutor((g) => (g ? { ...g, msgs: [{ who: 'ai', text }], busy: false } : g)))
      .catch(() => setTutor((g) => (g ? { ...g, busy: false, done: true } : g)))
  }

  function replyTutor() {
    const mine = tutorDraft.trim()
    const question = queue[index]
    if (!mine || !tutor || tutor.busy || tutor.done || !question) return
    const msgs: TutorMsg[] = [...tutor.msgs, { who: 'me', text: mine }]
    const history: TutorTurn[] = msgs.map((m) => ({ role: m.who === 'me' ? 'user' : 'assistant', content: m.text }))
    setTutor({ ...tutor, msgs, busy: true })
    setTutorDraft('')
    const gotIt = question.mode === 'one' ? mcGotIt(question, mine) : question.items.every((item) => isHit(question, item, -1, mine))
    if (gotIt) {
      setTutor((g) => (g ? { ...g, msgs: [...msgs, { who: 'ai', text: '啱啦，你諗到啦！一齊對答案。' }], busy: false, done: true } : g))
      return
    }
    const replies = msgs.filter((m) => m.who === 'me').length
    const task = replies >= 3 ? 'explain' : 'guide'
    void askTutor({ lang: tutorLang, task, ...tutor.ctx, history })
      .then((text) => setTutor((g) => (g ? { ...g, msgs: [...msgs, { who: 'ai', text }], busy: false, done: task === 'explain' } : g)))
      .catch(() => setTutor((g) => (g ? { ...g, busy: false, done: true } : g)))
  }

  function next() {
    setTutor(null)
    setTutorDraft('')
    setPraise(null)
    if (index + 1 >= queue.length) {
      setTopic(null)
      setQueue([])
      setIndex(0)
      setAnswers([])
      return
    }
    setIndex((n) => n + 1)
  }

  return (
    <>
      <main className="log">
        <div className="msg">
          <div className="bubble">
            <p>
              {subject.name}。邊一部分唔明白？講出嚟，或者點一個，我就出嗰部分嘅題。
              {subject.note ? ` ${subject.note}` : ''}
            </p>
            {asking ? (
              <>
                {miss ? <p className="note">你講嘅「{miss}」搵唔到。再講多次，或者喺下面點一個。</p> : null}
                {cands ? <p className="note">搵到幾個部分，點一個：</p> : null}
                <TopicChoices subject={subject} only={cands ?? undefined} onPick={startPart} />
                <TopicAsk lang={askLang} onSay={say} />
              </>
            ) : null}
            <button type="button" className="link" onClick={onHome}>
              選另一科
            </button>
          </div>
        </div>
        {topic ? (
          <div className="msg me">
            <div className="bubble">{topic}</div>
          </div>
        ) : null}
        {q
          ? queue.slice(0, index + 1).map((question, n) => (
              <QuestionTurn
                key={`${topic}-${n}`}
                q={question}
                n={n}
                total={queue.length}
                answer={answers[n]}
                live={n === index}
                onAnswer={answerCurrent}
                onNext={next}
                reveal={n !== index || !tutor || tutor.done}
              />
            ))
          : null}
        {q && answers[index] && praise && !tutor ? (
          <div className="msg">
            <div className="bubble tutor">
              <div className="meta">
                <span className="pill kind">老師</span>
              </div>
              <p>{praise}</p>
            </div>
          </div>
        ) : null}
        {q && answers[index] && tutor ? (
          <div className="msg">
            <div className="bubble tutor">
              <div className="meta">
                <span className="pill kind">老師</span>
              </div>
              {tutor.msgs.map((m, i) =>
                m.who === 'ai' ? (
                  <p key={i}>{m.text}</p>
                ) : (
                  <p key={i} className="me-line">
                    你：{m.text}
                  </p>
                ),
              )}
              {tutor.busy ? <p className="note">老師諗緊…</p> : null}
              {!tutor.done && !tutor.busy ? (
                <div className="topic-ask">
                  <textarea
                    className="own"
                    rows={2}
                    placeholder="寫低你嘅諗法"
                    value={tutorDraft}
                    onChange={(e) => setTutorDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault()
                        replyTutor()
                      }
                    }}
                  />
                  <button type="button" className="send" disabled={!tutorDraft.trim()} onClick={replyTutor}>
                    送出
                  </button>
                  <button type="button" className="link" onClick={() => setTutor({ ...tutor, done: true })}>
                    唔答，直接睇答案
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
        <div ref={endRef} />
      </main>
    </>
  )
}

function shuffle<T>(list: T[]) {
  const copy = list.slice()
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = copy[i]
    copy[i] = copy[j]
    copy[j] = tmp
  }
  return copy
}

function Warm({ onBack }: { onBack: () => void }) {
  const [rights] = useState(() => shuffle(warmPairs.map((pair) => pair[1])))
  const [left, setLeft] = useState(-1)
  const [doneLeft, setDoneLeft] = useState<boolean[]>(() => warmPairs.map(() => false))
  const [doneRight, setDoneRight] = useState<boolean[]>(() => rights.map(() => false))
  const [bad, setBad] = useState(-1)
  const finished = doneLeft.every(Boolean)

  function chooseRight(i: number) {
    if (left < 0 || doneRight[i]) return
    if (rights[i] === warmPairs[left][1]) {
      setDoneLeft((prev) => prev.map((on, n) => (n === left ? true : on)))
      setDoneRight((prev) => prev.map((on, n) => (n === i ? true : on)))
      setLeft(-1)
      setBad(-1)
      return
    }
    setBad(i)
    window.setTimeout(() => setBad((current) => (current === i ? -1 : current)), 400)
  }

  return (
    <main className="home">
      <p className="kicker">熱身</p>
      <h1>問題詞要哪一種答案？</h1>
      <p className="note">先點左邊，再點右邊。呢個唔係試卷上嘅配對題。</p>
      <div className="pair">
        {warmPairs.map((pair, i) => (
          <span key={pair[0]} style={{ display: 'contents' }}>
            <button
              type="button"
              className={'choice' + (doneLeft[i] ? ' locked' : '')}
              aria-pressed={!doneLeft[i] && left === i}
              onClick={() => {
                if (!doneLeft[i]) setLeft(i)
              }}
            >
              {pair[0]}
            </button>
            <button
              type="button"
              className={'choice' + (doneRight[i] ? ' locked' : '')}
              aria-pressed={bad === i}
              onClick={() => chooseRight(i)}
            >
              {rights[i]}
            </button>
          </span>
        ))}
      </div>
      {finished ? <p className="note">六個都配啱咗。</p> : null}
      <button type="button" className="link" onClick={onBack}>
        選科目
      </button>
    </main>
  )
}

export default function ExamApp() {
  const [view, setView] = useState<View>({ name: 'home' })
  const [seconds, setSeconds] = useState(0)
  const [run, setRun] = useState(0)
  const subject = view.name === 'practice' ? subjects[view.subject] : null

  useEffect(() => {
    if (view.name !== 'practice') return
    const id = window.setInterval(() => setSeconds((n) => n + 1), 1000)
    return () => window.clearInterval(id)
  }, [view.name])

  function startSubject(subjectIndex: number) {
    setSeconds(0)
    setRun((n) => n + 1)
    setView({ name: 'practice', subject: subjectIndex })
  }

  return (
    <div className="app">
      <header>
        <span>溫習考試</span>
        {subject ? (
          <span className="header-subject">
            {subject.name}　{formatTime(seconds)}
          </span>
        ) : null}
      </header>
      {view.name === 'home' ? <Home onSubject={startSubject} onWarm={() => setView({ name: 'warm' })} /> : null}
      {view.name === 'practice' ? (
        <Chat key={`${view.subject}-${run}`} subject={subjects[view.subject]} onHome={() => setView({ name: 'home' })} />
      ) : null}
      {view.name === 'warm' ? <Warm onBack={() => setView({ name: 'home' })} /> : null}
    </div>
  )
}
