import { useEffect, useMemo, useRef, useState } from 'react'
import {
  comfortLines,
  durationLine,
  firstRecordLines,
  exampleFor,
  helpFor,
  immediateText,
  looksDangerous,
  moreUrgent,
  planLines,
  planText,
  SAFETY,
  sameTriggerLine,
  shownTrigger,
  severityChangeLine,
  severityLabel,
  showSafety,
  urgentKind,
  vague,
  type HelpRow,
  type ParentHelp,
  type PlanKind,
} from './advice.ts'
import { partialInterval, ratePerHour } from './measure.ts'
import { hearCantonese } from './voice.ts'
import { afterRepeatAnswer, aiAvailable, clipAnswers, clipReject, detailFor, EMPTY_ANSWERS, outcomeDetail, parentAiHint, questionsFor, RETRY_TITLE, retryLine, seeFrames, settleQuestions, specifyOutcome, specifyTrigger, withPriorCheck, type AnswerKey, type ClipReject, type ParentQuestion, type Seen } from './ai.ts'
import { loadParentAi, saveParentAi, type ParentKind } from './parentAi.ts'
import { posterFrame, readVideo } from './frames.ts'
import {
  addChild,
  calmBlobs,
  deleteEpisode,
  listChildren,
  listEpisodes,
  saveEpisode,
  updateChild,
  type Child,
  type Episode,
  type Severity,
} from './store.ts'

type Draft = {
  childId: string
  video: Blob
  videoSec: number | null
  seen: Seen | null
  questions: ParentQuestion[]
  index: number
  picked: string[]
  other: boolean
  repeatOf: string
  answers: Record<AnswerKey, string>
  answered: string[]
  fromClip: AnswerKey[]
  when: number
  severity: Severity | ''
  hurt: string
  watchMin: string
}

type Phase = 'now' | 'profile' | 'record' | 'wait' | 'retry' | 'plan' | 'ask' | 'review' | 'saved' | 'detail' | 'history' | 'ai'
type Resume = 'ask' | 'review' | 'save'

type ProfileDraft = {
  id: string | null
  name: string
  basics: string
  family: string
  relation: string
  unusual: string
  concerns: string
  speaks: boolean | null
  calmImages: Blob[]
}

export default function BehaviorApp() {
  const [children, setChildren] = useState<Child[]>([])
  const [childId, setChildId] = useState('')
  const [episodes, setEpisodes] = useState<Episode[]>([])
  const [phase, setPhase] = useState<Phase>('now')
  const [retry, setRetry] = useState<ClipReject | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [planKind, setPlanKind] = useState<PlanKind>('unseen')
  const [resume, setResume] = useState<Resume>('ask')
  const [analyzing, setAnalyzing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [saved, setSaved] = useState<Episode | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [profileChild, setProfileChild] = useState<Child | null>(null)
  const [profileAfter, setProfileAfter] = useState<'now' | 'record'>('now')
  const [profileKey, setProfileKey] = useState(0)
  const [aiBack, setAiBack] = useState<Phase>('now')
  const [aiTick, setAiTick] = useState(0)
  const live = useRef(0)

  useEffect(() => {
    void listChildren().then((rows) => {
      setChildren(rows)
      if (rows[0]) setChildId((current) => current || rows[0].id)
    })
  }, [])

  useEffect(() => {
    if (!childId) {
      setEpisodes([])
      return
    }
    let cancel = false
    void listEpisodes(childId).then((rows) => {
      if (!cancel) setEpisodes(rows)
    })
    return () => {
      cancel = true
    }
  }, [childId])

  const child = children.find((row) => row.id === childId) ?? null

  function openProfile(target: Child | null, after: 'now' | 'record') {
    setProfileChild(target)
    setProfileAfter(after)
    setProfileKey((value) => value + 1)
    setError('')
    setPhase('profile')
  }

  function backToNow() {
    live.current += 1
    setDraft(null)
    setAnalyzing(false)
    setRetry(null)
    setPlanKind('unseen')
    setText('')
    setError('')
    setConfirmDelete(false)
    setPhase('now')
  }

  async function saveProfile(input: ProfileDraft) {
    const name = input.name.trim()
    if (!name) {
      setError('先寫名。')
      return
    }
    const payload = {
      name,
      basics: input.basics.trim(),
      family: input.family.trim(),
      relation: input.relation.trim(),
      unusual: input.unusual.trim(),
      concerns: input.concerns.trim(),
      speaks: input.speaks,
      calmImage: input.calmImages[0] ?? null,
      calmImages: input.calmImages.slice(0, 4),
    }
    try {
      const row = input.id ? await updateChild({ ...payload, id: input.id }) : await addChild(payload)
      setChildren((prev) => upsertChild(prev, row))
      setChildId(row.id)
      setError('')
      setPhase(profileAfter)
    } catch {
      setError('儲存失敗。再試一次。')
    }
  }

  function beginRecord() {
    if (!child) {
      openProfile(null, 'record')
      return
    }
    setError('')
    setPlanKind('unseen')
    setPhase('record')
  }

  async function filmed(video: Blob) {
    const token = ++live.current
    setError('')
    setRetry(null)
    setDraft(null)
    setPlanKind('unseen')
    setAnalyzing(aiAvailable())
    setPhase('wait')
    let seen: Seen | null = null
    let videoSec: number | null = null
    const ageYears = givenAge(child?.basics ?? '')
    try {
      const read = await readVideo(video)
      videoSec = read.duration
      if (aiAvailable() && read.frames.length > 0) {
        const reference = await previousFace(episodes, childId)
        seen = await seeFrames(read.frames, reference)
      }
    } catch {
      seen = null
    }
    if (live.current !== token) return
    if (seen) {
      const reject = clipReject(seen, ageYears)
      if (reject) {
        setRetry(reject)
        setAnalyzing(false)
        setPhase('retry')
        return
      }
    }
    let questions = settleQuestions([], seen)
    if (seen && aiAvailable()) {
      try {
        questions = await questionsFor(seen, child?.speaks ?? null)
      } catch {
        questions = settleQuestions([], seen)
      }
    }
    if (live.current !== token) return
    const kind: PlanKind = seen?.danger ? 'danger' : 'unseen'
    const prior = withPriorCheck(questions, episodes.map((row) => row.antecedent))
    const filled = clipAnswers(seen)
    const fromClip = (Object.keys(EMPTY_ANSWERS) as AnswerKey[]).filter((key) => filled[key] !== '')
    setPlanKind(kind)
    setDraft({
      childId,
      video,
      videoSec,
      seen,
      questions: prior.questions,
      index: 0,
      picked: [],
      other: false,
      repeatOf: prior.repeatOf,
      answers: filled,
      answered: [],
      fromClip,
      when: video instanceof File && video.lastModified > 0 ? video.lastModified : Date.now(),
      severity: kind === 'danger' ? 'severe' : '',
      hurt: '',
      watchMin: '',
    })
    setText('')
    setAnalyzing(false)
  }

  function choose(option: string) {
    if (!draft) return
    const question = draft.questions[draft.index]
    if (!question) return
    if (question.many) {
      const picked = draft.picked.includes(option) ? draft.picked.filter((item) => item !== option) : [...draft.picked, option]
      setDraft({ ...draft, picked })
      setText('')
      return
    }
    commit(draft, option)
  }

  function commit(current: Draft, value: string) {
    const question = current.questions[current.index]
    const written = value.trim()
    if (!question || !written) return
    const answers = { ...current.answers }
    let severity = current.severity
    let hurt = current.hurt
    let questions = current.questions
    if (question.slot === 'R') {
      const step = afterRepeatAnswer(written)
      if (step === 'same' && current.repeatOf) {
        answers.A = current.repeatOf
        questions = questions.filter((item) => item.slot !== 'A' && item.slot !== 'D')
      } else if (step === 'written') {
        answers.A = written
        questions = questions.filter((item) => item.slot !== 'A' && item.slot !== 'D')
        const follow = detailFor(written, episodes.map((row) => row.antecedent), current.seen?.leads ?? [])
        if (follow && !questions.some((item) => item.slot === 'D')) {
          questions = [...questions]
          questions.splice(current.index + 1, 0, follow)
        }
      }
    } else if (question.slot === 'A') {
      answers.A = written
      const follow = detailFor(written, episodes.map((row) => row.antecedent), current.seen?.leads ?? [])
      if (follow && !questions.some((item) => item.slot === 'D')) {
        questions = [...questions]
        questions.splice(current.index + 1, 0, follow)
      }
    } else if (question.slot === 'D') {
      answers.A = specifyTrigger(current.answers.A, written)
    } else if (question.slot === 'O') {
      answers.O = written
      const follow = outcomeDetail(written)
      if (follow && !questions.some((item) => item.slot === 'F')) {
        questions = [...questions]
        questions.splice(current.index + 1, 0, follow)
      }
    } else if (question.slot === 'F') {
      answers.O = specifyOutcome(current.answers.O, written)
    } else if (
      question.slot === 'P' || question.slot === 'W' || question.slot === 'G' || question.slot === 'N' ||
      question.slot === 'B' || question.slot === 'C' || question.slot === 'V'
    ) {
      answers[question.slot] = written
    }
    if (question.slot === 'S') {
      hurt = written
      severity = current.seen?.danger ? 'severe' : severityFrom(written)
    }
    const nextIndex = current.index + 1
    const next: Draft = { ...current, questions, answers, answered: [...current.answered, value], severity, hurt, index: nextIndex, picked: [], other: false }
    const bumped = moreUrgent(planKind, kindFrom(question.slot, written))
    setText('')
    setError('')
    setDraft(next)
    if (bumped !== planKind) {
      setPlanKind(bumped)
      setResume(nextIndex >= questions.length ? 'review' : 'ask')
      setPhase('plan')
      return
    }
    setPhase(nextIndex >= questions.length ? 'review' : 'ask')
  }

  function nextFromPicks() {
    if (!draft) return
    const own = text.trim()
    const parts = [...draft.picked]
    if (draft.other && own) parts.push(own)
    commit(draft, parts.join('、'))
  }

  function prevQuestion() {
    if (!draft || draft.index < 1) return
    const index = draft.index - 1
    const question = draft.questions[index]
    const value = draft.answered[index] ?? ''
    const questions = draft.questions.filter((item) => item.slot !== 'D' && item.slot !== 'F')
    setDraft({ ...draft, questions, index, picked: question?.many ? value.split('、').filter(Boolean) : [], other: false })
    setText(question?.many ? '' : value)
  }

  function continuePlan() {
    if (resume === 'save') {
      void persist(planKind)
      return
    }
    setPhase(resume)
  }

  function saveFromReview() {
    if (!draft) return
    const nextKind = kindFor(draft)
    if (moreUrgent(planKind, nextKind) !== planKind) {
      setPlanKind(nextKind)
      setResume('save')
      setPhase('plan')
      return
    }
    void persist(nextKind)
  }

  async function persist(kind: PlanKind) {
    const source = draft
    if (saving || !source || !source.severity) {
      if (!source?.severity) setError('揀一個。')
      return
    }
    setSaving(true)
    const owner = children.find((row) => row.id === source.childId)
    const blob = `${source.answers.A}\n${source.answers.B}\n${source.answers.C}\n${source.seen?.text ?? ''}`
    const blocked = kind === 'danger' || source.severity === 'severe' || source.seen?.danger === true || looksDangerous(blob)
    const minutes = Number(source.watchMin)
    const watched = source.watchMin.trim() && Number.isFinite(minutes) && minutes > 0 ? minutes : null
    const span = watched == null ? null : partialInterval(source.videoSec, watched)
    try {
      const episode = await saveEpisode({
        childId: source.childId,
        kind: '',
        video: source.video,
        videoSec: source.videoSec,
        observation: source.seen?.text ?? '',
        antecedent: source.answers.A,
        context: [source.answers.P, source.answers.W, source.answers.G].filter(Boolean).join('　'),
        behavior: source.answers.B,
        consequence: source.answers.C,
        place: source.answers.P,
        people: source.answers.W,
        activity: source.answers.G,
        signs: source.answers.N,
        recovery: source.answers.V,
        outcome: source.answers.O,
        created: source.when,
        count: 1,
        durationTotalSec: source.videoSec != null ? Math.round(source.videoSec) : null,
        watchMin: watched,
        ratePerHour: watched == null ? null : ratePerHour(1, watched),
        intervalSec: span?.intervalSec ?? null,
        intervalPercent: span?.intervalPercent ?? null,
        severity: blocked ? 'severe' : source.severity,
        blocked,
        reminder: '',
        cause: '',
        advice: '',
        nowPlan: blocked
          ? planText('danger', owner?.speaks ?? null, calmBlobs(owner).length > 0)
          : (() => {
              const prior = helpFor(episodes.map(helpRow), owner?.speaks ?? null)
              const hasCalm = calmBlobs(owner).length > 0
              return prior ? immediateText(prior, owner?.speaks ?? null, hasCalm) : planText(kind, owner?.speaks ?? null, hasCalm)
            })(),
      })
      setEpisodes((prev) => [episode, ...prev.filter((row) => row.id !== episode.id)])
      setSaved(episode)
      setDraft(null)
      setConfirmDelete(false)
      setPlanKind('unseen')
      setPhase('saved')
    } catch {
      setError('儲存失敗。再試一次。')
    } finally {
      setSaving(false)
    }
  }

  async function remove(id: string) {
    await deleteEpisode(id)
    setEpisodes((prev) => prev.filter((row) => row.id !== id))
    setConfirmDelete(false)
    setSaved(null)
    setPhase('history')
  }

  const speaks = child?.speaks ?? null
  const calmImages = calmBlobs(child)
  const aiLine = parentAiHint()

  return (
    <div className="app">
      <header className="top">
        <span className="brand">爆發紀錄</span>
        {(phase === 'now' || phase === 'history') && (
          <span className="row">
            <button className="text-btn" type="button" onClick={() => { setAiBack(phase); setAiTick((n) => n + 1); setPhase('ai') }}>你的 AI</button>
            {child && <button className="text-btn" type="button" onClick={() => openProfile(child, 'now')}>孩子資料</button>}
          </span>
        )}
      </header>
      {(phase === 'now' || phase === 'history') && children.length > 1 && (
        <div className="chips">
          {children.map((row) => (
            <button key={row.id} className={row.id === childId ? 'chip on' : 'chip'} type="button" onClick={() => setChildId(row.id)}>{row.name}</button>
          ))}
        </div>
      )}
      {error && <p className="error">{error}</p>}

      {phase === 'ai' && <ParentAiForm key={aiTick} onDone={() => setPhase(aiBack === 'ai' ? 'now' : aiBack)} />}

      {phase === 'now' && (
        <>
          <Beside images={calmImages} />
          {aiLine && <p className="hint">{aiLine}</p>}
          {episodes.length === 0 ? (
            <section className="card">
              <p className="soothe">{firstRecordLines()[0]}</p>
              <p>{firstRecordLines()[1]}</p>
            </section>
          ) : (
            <PlanCard home kind="unseen" speaks={speaks} images={calmImages} help={helpFor(episodes.map(helpRow), speaks)} episodes={episodes.length} />
          )}
          <div className="dock">
            <button className="primary wide" type="button" onClick={beginRecord}>錄低今次</button>
            <button className="quiet wide" type="button" onClick={() => { setConfirmDelete(false); setPhase('history') }}>之前記低嘅</button>
          </div>
          <p className="hint">片同答案只留喺呢部機。唔代替醫生或治療師。有即時危險，打 999。</p>
        </>
      )}

      {phase === 'profile' && (
        <Profile
          key={profileKey}
          child={profileChild}
          after={profileAfter}
          onCancel={backToNow}
          onSave={(input) => void saveProfile(input)}
          onAnother={() => openProfile(null, 'now')}
        />
      )}

      {phase === 'record' && child && (
        <Recorder
          childName={child.name}
          images={calmImages}
          onCancel={backToNow}
          onDone={(video) => void filmed(video)}
        />
      )}

      {phase === 'wait' && (
        <>
          <CalmHold danger={planKind === 'danger'} images={calmImages} />
          {analyzing && <p className="hint">睇緊條片，等一等。呢段時間，做住上面嗰兩句先。</p>}
          <div className="actions">
            {!analyzing && draft && <button className="primary wide" type="button" onClick={() => setPhase('ask')}>開始答</button>}
            <button className="quiet wide" type="button" onClick={backToNow}>返去</button>
          </div>
        </>
      )}

      {phase === 'retry' && retry && (
        <>
          <CalmHold danger={false} images={calmImages} />
          <section className="card">
            <h2>{RETRY_TITLE}</h2>
            <p>{retryLine(retry)}</p>
          </section>
          <div className="actions">
            <button className="primary wide" type="button" onClick={() => { setRetry(null); setPhase('record') }}>再錄或再揀一條片</button>
            <button className="quiet wide" type="button" onClick={backToNow}>返去</button>
          </div>
        </>
      )}

      {phase === 'plan' && (
        <>
          <PlanCard kind={planKind} speaks={speaks} images={calmImages} />
          <button className="primary wide" type="button" disabled={saving} onClick={continuePlan}>{resume === 'save' ? '儲存' : resume === 'review' ? '去確認' : '繼續'}</button>
        </>
      )}

      {phase === 'ask' && draft && (
        <Ask
          draft={draft}
          speaks={speaks}
          text={text}
          onText={setText}
          onChoose={choose}
          onHeard={(heard) => {
            setDraft({ ...draft, other: true, picked: draft.questions[draft.index]?.many ? draft.picked : [] })
            setText(heard)
          }}
          onOther={() => {
            setDraft({ ...draft, other: !draft.other, picked: draft.questions[draft.index]?.many ? draft.picked : [] })
            setText('')
          }}
          onNext={nextFromPicks}
          onPrev={prevQuestion}
          onCancel={backToNow}
        />
      )}

      {phase === 'review' && draft && (
        <Review
          draft={draft}
          onWatch={(value) => setDraft({ ...draft, watchMin: value })}
          onAnswer={(slot, value) => setDraft({ ...draft, answers: { ...draft.answers, [slot]: value } })}
          onSeverity={(value) => setDraft({ ...draft, hurt: value, severity: draft.seen?.danger ? 'severe' : severityFrom(value) })}
          onSave={saveFromReview}
          saving={saving}
          onCancel={backToNow}
        />
      )}

      {(phase === 'saved' || phase === 'detail') && saved && (
        <Detail
          episode={saved}
          episodes={episodes}
          speaks={speaks}
          backLabel={phase === 'saved' ? '完成' : '返去'}
          confirmDelete={confirmDelete}
          onConfirm={() => setConfirmDelete(true)}
          onCancelDelete={() => setConfirmDelete(false)}
          onDelete={() => void remove(saved.id)}
          onHistory={() => { setConfirmDelete(false); setPhase('history') }}
          onBack={phase === 'saved' ? backToNow : () => { setConfirmDelete(false); setPhase('history') }}
        />
      )}

      {phase === 'history' && (
        <History
          episodes={episodes}
          speaks={speaks}
          onOpen={(episode) => {
            setSaved(episode)
            setConfirmDelete(false)
            setPhase('detail')
          }}
          onBack={backToNow}
        />
      )}
    </div>
  )
}

function ParentAiForm(props: { onDone: () => void }) {
  const saved = loadParentAi()
  const [kind, setKind] = useState<ParentKind>(saved?.kind ?? 'google')
  const [key, setKey] = useState(saved?.key ?? '')
  const [base, setBase] = useState(saved?.base ?? '')
  const [model, setModel] = useState(saved?.model ?? '')
  const [note, setNote] = useState('')

  function keep() {
    const trimmed = key.trim()
    if (!trimmed) {
      setNote('貼上嗰串字母數字先。')
      return
    }
    if (kind === 'other' && !base.trim()) {
      setNote('寫低呢個 AI 嘅網址先。')
      return
    }
    saveParentAi({ kind, key: trimmed, base, model })
    setNote('已留喺呢部手機。')
  }

  return (
    <section className="card">
      <h1>你的 AI</h1>
      <p className="lead">用你自己常用嘅 AI。鑰匙係 AI 公司畀你嘅一串字母數字，貼落下面，只留喺呢部手機。</p>
      <p className="hint">冇鑰匙？唔接都用到，答多幾句就得。撳「返去」照樣記得。</p>
      <div className="chips">
        {(['google', 'openai', 'deepseek', 'other'] as ParentKind[]).map((item) => (
          <button key={item} className={kind === item ? 'chip on' : 'chip'} type="button" onClick={() => setKind(item)}>
            {item === 'google' ? 'Google' : item === 'openai' ? 'ChatGPT' : item === 'deepseek' ? 'DeepSeek' : '其他'}
          </button>
        ))}
      </div>
      {kind === 'google' && <p className="hint">Google 可以睇這條片。未有鑰匙？去 aistudio.google.com 撳「取得 API 金鑰」，複製，貼落下面。免費。</p>}
      {kind === 'openai' && <p className="hint">ChatGPT 可以睇這條片。鑰匙去 platform.openai.com 攞，貼落下面。有啲手機瀏覽器可能問唔到——問唔到就照樣用到，答多幾句就得。</p>}
      {kind === 'deepseek' && <p className="hint">DeepSeek 睇唔到片。鑰匙去 platform.deepseek.com 攞。照樣用到，答多幾句就得。</p>}
      {kind === 'other' && <p className="hint">填你自己 host 的網址。睇到圖的先讀到這條片。Qwen VL 可以用。</p>}
      <label className="field">鑰匙
        <input type="password" autoComplete="off" placeholder="貼上嗰串字母數字" value={key} onChange={(event) => setKey(event.target.value)} />
      </label>
      {kind === 'other' && (
        <>
          <label className="field">網址
            <input value={base} placeholder="https://……/v1/chat/completions" onChange={(event) => setBase(event.target.value)} />
          </label>
          <label className="field">模型
            <input value={model} placeholder="Qwen2.5-VL-7B-Instruct" onChange={(event) => setModel(event.target.value)} />
          </label>
          <button className="quiet" type="button" onClick={() => setModel('Qwen2.5-VL-7B-Instruct')}>用 Qwen VL</button>
        </>
      )}
      {note && <p className="hint">{note}</p>}
      <button className="primary wide" type="button" onClick={keep}>留喺呢部手機</button>
      <button className="quiet wide" type="button" onClick={props.onDone}>返去</button>
    </section>
  )
}

function Beside(props: { images: Blob[]; danger?: boolean; tall?: boolean }) {
  const lines = comfortLines(props.images.length > 0)
  const className = ['card', 'beside', props.tall ? 'calm-hold' : '', props.danger ? 'danger-plan' : ''].filter(Boolean).join(' ')
  return (
    <section className={className}>
      <p className="soothe">{lines[0]}</p>
      <p className="soothe">{lines[1]}</p>
      <CalmPhotos images={props.images} />
      {props.danger && <p>{SAFETY}</p>}
    </section>
  )
}

function CalmHold(props: { danger: boolean; images: Blob[] }) {
  return <Beside images={props.images} danger={props.danger} tall />
}

function CalmPhotos(props: { images: Blob[] }) {
  const [index, setIndex] = useState(0)
  const safe = Math.min(index, Math.max(props.images.length - 1, 0))
  const image = props.images[safe]
  if (!image) return null
  return (
    <>
      <Photo blob={image} alt="令你冷靜的相片" />
      {props.images.length > 1 && (
        <button className="quiet" type="button" onClick={() => setIndex((safe + 1) % props.images.length)}>下一張</button>
      )}
    </>
  )
}

function StepPager(props: { lines: { title?: string; text: string }[] }) {
  const [index, setIndex] = useState(0)
  const safe = Math.min(index, Math.max(props.lines.length - 1, 0))
  const item = props.lines[safe]
  if (!item) return null
  return (
    <div className="pager">
      {item.title && <p className="kicker">{item.title}</p>}
      <p className="step-now">{item.text}</p>
      {props.lines.length > 1 && (
        <div className="row">
          {safe > 0 && <button className="quiet" type="button" onClick={() => setIndex(safe - 1)}>上一句</button>}
          {safe < props.lines.length - 1 && <button className="primary" type="button" onClick={() => setIndex(safe + 1)}>下一句</button>}
        </div>
      )}
      {props.lines.length > 1 && <p className="hint">{safe + 1} / {props.lines.length}</p>}
    </div>
  )
}

function PlanCard(props: { home?: boolean; kind: PlanKind; speaks: boolean | null; images: Blob[]; help?: ParentHelp | null; episodes?: number }) {
  const lines = comfortLines(props.images.length > 0)
  const help = props.help
  const steps = help?.now ?? planLines(props.kind)
  const singleDanger = props.kind === 'danger' && !help
  return (
    <section className={props.kind === 'danger' ? 'card danger-plan' : 'card'}>
      {props.home && help && (
        <>
          <p className="kicker">{help.firstTime ? '今次呢一句' : '爆發點'}</p>
          <p className="point">「{shownTrigger(help.label)}」</p>
          <p className="hint">{help.firstTime ? '再出現一次，就寫成爆發點。' : `已經 ${help.count} 次。`}</p>
        </>
      )}
      {!props.home && (
        <>
          <p className="soothe">{lines[0]}</p>
          <p className="soothe">{lines[1]}</p>
          <CalmPhotos images={props.images} />
        </>
      )}
      {singleDanger ? <p className="step-now">{steps[0]}</p> : (
        <StepPager key={`${help?.label ?? props.kind}-${help?.count ?? 0}`} lines={steps.map((text) => ({ text }))} />
      )}
      {props.speaks === false && <p>用動作或牌子同孩子溝通。</p>}
      {help && help.later.length > 0 && <p className="hint">孩子靜咗之後點做，入「之前記低嘅」睇。</p>}
      {!help && props.episodes === 1 && <p className="hint">今次記咗。同一句再出現，就寫成爆發點。</p>}
      {!help && (props.episodes ?? 0) >= 2 && <p className="hint">呢幾次各有一句。見到同一句，就寫成爆發點。</p>}
    </section>
  )
}

const SUSPECT_OPTIONS = ['自閉症譜系障礙（ASD）', '注意力不足／過度活躍症（ADHD）', '語言發展遲緩', '整體發展遲緩', '尚未確診']
const SUSPECT_ALIASES: Record<string, string> = {
  自閉症: '自閉症譜系障礙（ASD）',
  '過度活躍（ADHD）': '注意力不足／過度活躍症（ADHD）',
  語言遲緩: '語言發展遲緩',
  發展遲緩: '整體發展遲緩',
  未肯定: '尚未確診',
}
const FAMILY_OPTIONS = ['我同孩子', '還有另一位家長', '還有兄弟姐妹', '同長輩住']

function splitChoices(value: string, options: string[]) {
  const parts = value.split('、').map((item) => item.trim()).filter(Boolean)
  return {
    picked: parts.filter((item) => options.includes(item)),
    other: parts.filter((item) => !options.includes(item)).join('、'),
  }
}

function joinChoices(picked: string[], other: string) {
  const extra = other.trim()
  return [...picked, ...(extra ? [extra] : [])].join('、')
}

function pickedClass(on: boolean, wide?: boolean) {
  if (wide) return on ? 'pick on' : 'quiet pick'
  return on ? 'chip on' : 'chip'
}

function ageFrom(basics: string) {
  const matched = basics.trim().match(/^(\d{1,2})歲?$/)
  return matched?.[1] ?? ''
}

function givenAge(basics: string): number | null {
  const text = ageFrom(basics)
  if (!text) return null
  const number = Number(text)
  return Number.isFinite(number) ? number : null
}

async function previousFace(rows: Episode[], id: string): Promise<string | null> {
  const prior = rows.filter((row) => row.childId === id && row.video.size > 0).sort((a, b) => b.created - a.created)[0]
  if (!prior) return null
  return posterFrame(prior.video)
}

function ChoiceField(props: { label: string; options: string[]; value: string; onChange: (value: string) => void; wide?: boolean }) {
  const parsed = splitChoices(props.value, props.options)
  const [otherOn, setOtherOn] = useState(parsed.other.length > 0)
  const [other, setOther] = useState(parsed.other)

  function commit(picked: string[], useOther: boolean, otherText: string) {
    props.onChange(joinChoices(picked, useOther ? otherText : ''))
  }

  function toggle(option: string) {
    const picked = parsed.picked.includes(option) ? parsed.picked.filter((item) => item !== option) : [...parsed.picked, option]
    commit(picked, otherOn, other)
  }

  return (
    <div className="field">
      <span>{props.label}</span>
      <div className={props.wide ? 'stack' : 'chips'}>
        {props.options.map((option) => (
          <button key={option} className={pickedClass(parsed.picked.includes(option), props.wide)} type="button" onClick={() => toggle(option)}>
            {option}
          </button>
        ))}
        <button
          className={pickedClass(otherOn, props.wide)}
          type="button"
          onClick={() => {
            const next = !otherOn
            setOtherOn(next)
            commit(parsed.picked, next, other)
          }}
        >
          其他
        </button>
      </div>
      {otherOn && (
        <input
          value={other}
          placeholder="寫一句"
          onChange={(event) => {
            setOther(event.target.value)
            commit(parsed.picked, true, event.target.value)
          }}
        />
      )}
    </div>
  )
}

function Profile(props: {
  child: Child | null
  after: 'now' | 'record'
  onCancel: () => void
  onSave: (input: ProfileDraft) => void
  onAnother: () => void
}) {
  const [name, setName] = useState(props.child?.name ?? '')
  const [age, setAge] = useState(ageFrom(props.child?.basics ?? ''))
  const [concerns, setConcerns] = useState(() => (props.child?.concerns ?? '').split('、').map((item) => SUSPECT_ALIASES[item.trim()] ?? item.trim()).filter(Boolean).join('、'))
  const [family, setFamily] = useState(props.child?.family ?? '')
  const [calmImages, setCalmImages] = useState<Blob[]>(() => calmBlobs(props.child))
  const [imageError, setImageError] = useState('')

  async function onFiles(files: FileList | null) {
    if (!files?.length) return
    setImageError('')
    const room = 4 - calmImages.length
    if (room <= 0) {
      setImageError('最多四張。')
      return
    }
    const next = [...calmImages]
    for (const file of [...files].slice(0, room)) {
      try {
        next.push(await compressImage(file))
      } catch {
        setImageError('這張圖讀唔到。')
      }
    }
    setCalmImages(next.slice(0, 4))
  }

  return (
    <section className="card">
      <h2>{props.child ? '孩子資料' : '先寫個名'}</h2>
      <label className="field">
        <span>孩子叫什麼？花名都得。</span>
        <input type="text" value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <label className="field">
        <span>孩子幾歲？</span>
        <input inputMode="numeric" value={age} onChange={(event) => setAge(event.target.value.replace(/\D/g, '').slice(0, 2))} />
      </label>
      <ChoiceField wide label="目前懷疑哪一種？" options={SUSPECT_OPTIONS} value={concerns} onChange={setConcerns} />
      <ChoiceField label="家裡有誰？" options={FAMILY_OPTIONS} value={family} onChange={setFamily} />
      <div className="field">
        <span>上載令你冷靜嘅相片。最多四張。可以不放。</span>
        {calmImages.map((blob, index) => (
          <div className="calm-pick" key={`${blob.size}-${index}`}>
            <Photo blob={blob} alt="令你冷靜的相片" />
            <button className="quiet" type="button" onClick={() => setCalmImages((prev) => prev.filter((_, item) => item !== index))}>唔要這張</button>
          </div>
        ))}
        {imageError && <p className="error">{imageError}</p>}
        {calmImages.length < 4 && (
          <label className="file-btn">
            上載
            <input type="file" accept="image/*" multiple onChange={(event) => { void onFiles(event.target.files); event.target.value = '' }} />
          </label>
        )}
      </div>
      <button
        className="primary"
        type="button"
        disabled={!name.trim()}
        onClick={() => props.onSave({
          id: props.child?.id ?? null,
          name,
          basics: age.trim() ? `${age.trim()}歲` : (props.child?.basics ?? ''),
          family,
          relation: props.child?.relation ?? '',
          unusual: props.child?.unusual ?? '',
          concerns,
          speaks: props.child?.speaks ?? null,
          calmImages,
        })}
      >
        {props.after === 'record' ? '儲存，去錄' : '儲存'}
      </button>
      {props.child && <button className="quiet" type="button" onClick={props.onAnother}>加另一個孩子</button>}
      <button className="quiet" type="button" onClick={props.onCancel}>返去</button>
    </section>
  )
}

function Recorder(props: { childName: string; images: Blob[]; onCancel: () => void; onDone: (video: Blob) => void }) {
  const liveRef = useRef<HTMLVideoElement>(null)
  const recRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunks = useRef<Blob[]>([])
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!recording) return
    const id = window.setInterval(() => setSeconds((value) => value + 1), 1000)
    return () => window.clearInterval(id)
  }, [recording])

  useEffect(() => {
    return () => {
      if (recRef.current?.state === 'recording') recRef.current.stop()
      streamRef.current?.getTracks().forEach((track) => track.stop())
    }
  }, [])

  async function start() {
    setError('')
    setBlob(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: true })
      streamRef.current = stream
      if (liveRef.current) {
        liveRef.current.srcObject = stream
        liveRef.current.muted = true
        await liveRef.current.play()
      }
      const mime = ['video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find((item) => MediaRecorder.isTypeSupported(item))
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
      chunks.current = []
      rec.ondataavailable = (event) => {
        if (event.data.size) chunks.current.push(event.data)
      }
      rec.onstop = () => {
        setBlob(new Blob(chunks.current, { type: rec.mimeType || mime || 'video/webm' }))
        stream.getTracks().forEach((track) => track.stop())
        streamRef.current = null
        if (liveRef.current) liveRef.current.srcObject = null
      }
      rec.start()
      recRef.current = rec
      setSeconds(0)
      setRecording(true)
    } catch {
      setError('開唔到鏡頭。可以揀手機入面已有的片。')
    }
  }

  function stop() {
    recRef.current?.stop()
    setRecording(false)
  }

  return (
    <section className={recording ? 'card recording' : 'card'}>
      <h2>{props.childName}</h2>
      <p className="hint">一次可以有多過一個動作。錄完再答。</p>
      <p className="notice">如果你接咗 AI，畫面會照原樣送去先分析到，入面所有人都會睇到。片嘅副本留喺呢部機。呢個唔係評估。</p>
      {error && <p className="error">{error}</p>}
      {!blob && <video className="preview" ref={liveRef} playsInline muted />}
      {blob && <Clip blob={blob} />}
      {recording && <p className="timer">{clock(seconds)}</p>}
      <div className="row">
        {!recording && !blob && <button className="primary" type="button" onClick={() => void start()}>開鏡頭</button>}
        {recording && <button className="danger" type="button" onClick={stop}>停</button>}
        {!recording && (
          <label className="file-btn">
            揀已有嘅片
            <input
              type="file"
              accept="video/*"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) {
                  setBlob(file)
                  setError('')
                }
              }}
            />
          </label>
        )}
      </div>
      {recording && <RecordCalm images={props.images} />}
      {blob && (
        <div className="row">
          <button className="primary" type="button" onClick={() => props.onDone(blob)}>用呢條片</button>
          <button className="quiet" type="button" onClick={() => setBlob(null)}>再錄</button>
        </div>
      )}
      <button className="quiet" type="button" onClick={props.onCancel}>返去</button>
    </section>
  )
}

function RecordCalm(props: { images: Blob[] }) {
  const lines = comfortLines(props.images.length > 0)
  const [index, setIndex] = useState(0)
  const safe = Math.min(index, Math.max(props.images.length - 1, 0))
  const image = props.images[safe]
  useEffect(() => {
    if (props.images.length < 2) return
    const id = window.setInterval(() => setIndex((value) => (value + 1) % props.images.length), 6000)
    return () => window.clearInterval(id)
  }, [props.images.length])
  return (
    <div className="record-calm">
      <p className="soothe">{lines[0]}</p>
      <p className="soothe">{lines[1]}</p>
      {image && <Photo blob={image} alt="令你冷靜的相片" />}
    </div>
  )
}

function Ask(props: {
  draft: Draft
  speaks: boolean | null
  text: string
  onText: (value: string) => void
  onChoose: (option: string) => void
  onHeard: (text: string) => void
  onOther: () => void
  onNext: () => void
  onPrev: () => void
  onCancel: () => void
}) {
  const [showClip, setShowClip] = useState(false)
  const [hearing, setHearing] = useState(false)
  const [voiceNote, setVoiceNote] = useState('')
  const question = props.draft.questions[props.draft.index]
  if (!question) return null
  const last = props.draft.index === props.draft.questions.length - 1
  const ready = props.draft.picked.length > 0 || (props.draft.other && props.text.trim() !== '')
  async function speak() {
    setHearing(true)
    setVoiceNote('講一句就得。第一次要下載，等耐啲。')
    try {
      const heard = await hearCantonese()
      if (!heard) {
        setVoiceNote('聽唔到。這次用打字。')
        return
      }
      setVoiceNote('')
      props.onHeard(heard)
    } catch {
      setVoiceNote('這次用打字。')
    } finally {
      setHearing(false)
    }
  }
  return (
    <section className="card">
      <p className="hint">{props.draft.index + 1} / {props.draft.questions.length}</p>
      <h2 className="question">{question.ask}</h2>
      {question.many && <p className="hint">可以揀多過一個。</p>}
      {question.slot === 'R' && <p className="hint">是，就用上次那一件。</p>}
      {question.slot === 'A' && <p className="hint">揀一件可能在爆發前 30 分鐘發生過的事，或者自己寫。寫是誰、是哪一件。</p>}
      {question.slot === 'W' && <p className="hint">寫在場的人。未列出的人，揀「其他」寫名。</p>}
      {question.slot === 'G' && <p className="hint">寫是誰、在做哪一件。例如孩子打機。</p>}
      {question.slot === 'N' && <p className="hint">寫是誰、變成怎樣。例如孩子的聲變大。</p>}
      {question.slot === 'D' && <p className="hint">寫是誰、是哪一件。例如我話打機唔得。</p>}
      {question.slot === 'F' && <p className="hint">寫是誰、是哪一件。例如孩子沒有做功課。</p>}
      {question.slot === 'B' && <p className="hint">寫是誰、做了甚麼。例如孩子喊、孩子掉玩具。</p>}
      {question.slot === 'B' && props.speaks === false && <p className="hint">只寫睇到的身體、手、面、聲。</p>}
      {question.slot === 'C' && <p className="hint">寫是誰、做了甚麼。例如我鬧孩子、我畀返平板給孩子。</p>}
      {question.slot === 'O' && <p className="hint">寫是誰、是哪一件。例如孩子又攞返平板，或者孩子沒有做功課。</p>}
      <div className="choices">
        {question.options.map((option) => (
          <button key={option} className={props.draft.picked.includes(option) ? 'pick on' : 'quiet pick'} type="button" onClick={() => props.onChoose(option)}>
            {option}
          </button>
        ))}
        <button className={props.draft.other ? 'pick on' : 'quiet pick'} type="button" onClick={props.onOther}>其他</button>
        <button className="quiet pick" type="button" disabled={hearing} onClick={() => void speak()}>{hearing ? '聽緊' : '講一句'}</button>
      </div>
      {voiceNote && <p className="hint">{voiceNote}</p>}
      {props.draft.other && <input type="text" value={props.text} onChange={(event) => props.onText(event.target.value)} placeholder="寫一句" />}
      {(question.many || props.draft.other) && (
        <button className="primary" type="button" onClick={props.onNext} disabled={!ready}>
          {last ? '去確認' : '下一題'}
        </button>
      )}
      {props.draft.index > 0 && <button className="quiet" type="button" onClick={props.onPrev}>上一題</button>}
      <button className="quiet" type="button" onClick={() => setShowClip((open) => !open)}>{showClip ? '收起片' : '看這條片'}</button>
      {showClip && <Clip blob={props.draft.video} />}
      <button className="quiet" type="button" onClick={props.onCancel}>唔儲存</button>
    </section>
  )
}

function ReviewClip(props: { blob: Blob }) {
  const [show, setShow] = useState(false)
  return (
    <div className="row">
      <button className="quiet" type="button" onClick={() => setShow((open) => !open)}>{show ? '收起片' : '看這條片'}</button>
      {show && <Clip blob={props.blob} />}
    </div>
  )
}

function Review(props: {
  draft: Draft
  onAnswer: (slot: AnswerKey, value: string) => void
  onWatch: (value: string) => void
  onSeverity: (value: string) => void
  onSave: () => void
  onCancel: () => void
  saving: boolean
}) {
  const answers = props.draft.answers
  const fields: { slot: AnswerKey; label: string; must?: boolean }[] = [
    { slot: 'A', label: '爆發前 30 分鐘', must: true },
    { slot: 'B', label: '爆發時看得到的', must: true },
    { slot: 'C', label: '你即時做了' },
    { slot: 'O', label: '爆發完結之後' },
    { slot: 'P', label: '地點' },
    { slot: 'W', label: '人物' },
    { slot: 'G', label: '活動' },
    { slot: 'N', label: '爆發前 5 分鐘先兆' },
    { slot: 'V', label: '幾耐先恢復' },
  ]
  const ready = Boolean(answers.A.trim() && answers.B.trim()) && Boolean(props.draft.severity)
  return (
    <section className="card">
      <h2>睇返一次</h2>
      <p className="hint">{when(props.draft.when)}</p>
      <ReviewClip blob={props.draft.video} />
      <p className="hint">對住條片睇一次。片裡見到嘅已經寫低，唔啱先改。寫「可留空」嘅格，唔記得就留空。</p>
      {fields.map((field) => (
        <label className="field" key={field.slot}>
          <span>{field.label}{field.must ? '' : '（可留空）'}</span>
          <input type="text" value={answers[field.slot]} onChange={(event) => props.onAnswer(field.slot, event.target.value)} />
          {props.draft.fromClip.includes(field.slot) && <p className="hint">片裡有，可以改。</p>}
          {(field.must || answers[field.slot].trim()) && vague(answers[field.slot]) && <p className="hint">可以點寫：{exampleFor(field.slot)}。例子唔係對呢個孩子嘅判斷。</p>}
        </label>
      ))}
      <label className="field">
        <span>今次望了幾耐（分鐘）</span>
        <input inputMode="decimal" value={props.draft.watchMin} placeholder="未望完整段就留空" onChange={(event) => props.onWatch(event.target.value)} />
      </label>
      <p className="hint">用來計每小時幾次。片長不算這段。留空就不計。</p>
      <p className="hint">有冇人受傷：{props.draft.hurt || severityLabel(props.draft.severity || null)}</p>
      <div className="row">
        {['冇人受傷', '孩子弄亂咗物件', '孩子受傷或當時危險', '其他人受傷或當時危險'].map((option) => (
          <button key={option} className={option === props.draft.hurt ? 'pick on' : 'quiet pick'} type="button" onClick={() => props.onSeverity(option)}>{option}</button>
        ))}
      </div>
      <button className="primary" type="button" onClick={props.onSave} disabled={props.saving || !ready}>儲存</button>
      <button className="quiet" type="button" onClick={props.onCancel}>唔儲存</button>
    </section>
  )
}

function Detail(props: {
  episode: Episode
  episodes: Episode[]
  speaks: boolean | null
  backLabel: string
  confirmDelete: boolean
  onConfirm: () => void
  onCancelDelete: () => void
  onDelete: () => void
  onHistory: () => void
  onBack: () => void
}) {
  const episode = props.episode
  const dangerNow = episodeDanger(episode)
  const help = dangerNow ? null : helpFor(props.episodes.map(helpRow), props.speaks)
  return (
    <section className="card">
      <h2>{shownTrigger(episode.antecedent) || '這次'}</h2>
      <p className="hint">{when(episode.created)}</p>
      {help && help.now.length > 0 && (
        <>
          <p className="kicker">而家可以咁做</p>
          <StepPager key={`${help.label}-${help.count}-now`} lines={help.now.map((text) => ({ text }))} />
        </>
      )}
      {!help && episode.nowPlan && (
        <>
          <h2>當刻方案</h2>
          <p className="plan-text">{shownPlan(episode.nowPlan)}</p>
        </>
      )}
      <Clip blob={episode.video} />
      <div className="block"><p><b>地點　</b>{episode.place || episode.context || '未記'}</p></div>
      <div className="block"><p><b>人物　</b>{episode.people || '未記'}</p></div>
      <div className="block"><p><b>活動　</b>{episode.activity || '未記'}</p></div>
      <div className="block"><p><b>爆發前 30 分鐘　</b>{shownTrigger(episode.antecedent) || '未記'}</p></div>
      <div className="block"><p><b>爆發前 5 分鐘先兆　</b>{episode.signs || '未記'}</p></div>
      <div className="block"><p><b>看得到的　</b>{episode.behavior || '未記'}</p></div>
      <div className="block"><p><b>你即時做了　</b>{episode.consequence || '未記'}</p></div>
      <div className="block"><p><b>幾耐先恢復　</b>{episode.recovery || '未記'}</p></div>
      <div className="block"><p><b>爆發完結之後　</b>{episode.outcome || '未記'}</p></div>
      <p className="hint">
        幾耐 {episode.durationTotalSec != null ? `${episode.durationTotalSec} 秒` : '未記'}
        {'　'}望了 {episode.watchMin != null ? `${episode.watchMin} 分鐘` : '未記'}
        {episode.ratePerHour != null ? `　每小時 ${episode.ratePerHour} 次` : ''}
        {episode.intervalPercent != null ? `　部分時距 ${episode.intervalPercent}%` : ''}
        {'　'}嚴重 {severityLabel(shownSeverity(episode))}
      </p>
      <AnswerBlock episodes={props.episodes} speaks={props.speaks} forceSafety={dangerNow} />
      {props.confirmDelete ? (
        <div className="row">
          <button className="danger" type="button" onClick={props.onDelete}>刪除，搵唔返</button>
          <button className="quiet" type="button" onClick={props.onCancelDelete}>取消</button>
        </div>
      ) : (
        <button className="danger" type="button" onClick={props.onConfirm}>刪除呢次</button>
      )}
      <button className="quiet" type="button" onClick={props.onHistory}>幾次以來</button>
      <button className="quiet" type="button" onClick={props.onBack}>{props.backLabel}</button>
    </section>
  )
}

function History(props: {
  episodes: Episode[]
  speaks: boolean | null
  onOpen: (episode: Episode) => void
  onBack: () => void
}) {
  const ordered = useMemo(() => [...props.episodes].sort((a, b) => a.created - b.created), [props.episodes])
  const first = ordered[0]
  const last = ordered[ordered.length - 1]
  const newest = props.episodes[0]
  return (
    <>
      {props.episodes.length > 0 && (
        <section className="card">
          <AnswerBlock episodes={props.episodes} speaks={props.speaks} forceSafety={newest ? episodeDanger(newest) : false} />
        </section>
      )}
      {ordered.length >= 2 && first && last && (
        <section className="card">
          <h2>幾次以來</h2>
          {durationLine(first.durationTotalSec, last.durationTotalSec) && <p>{durationLine(first.durationTotalSec, last.durationTotalSec)}</p>}
          {severityChangeLine(shownSeverity(first), shownSeverity(last)) && <p>{severityChangeLine(shownSeverity(first), shownSeverity(last))}</p>}
          {sameTriggerLine(ordered.map((row) => row.antecedent)) && <p>{sameTriggerLine(ordered.map((row) => row.antecedent))}</p>}
        </section>
      )}
      <section>
        <h2>之前記低嘅</h2>
        {props.episodes.length === 0 && <p className="hint">未有紀錄。</p>}
        <ul className="list">
          {props.episodes.map((episode) => (
            <li key={episode.id}>
              <button className="item" type="button" onClick={() => props.onOpen(episode)}>
                <span className="when">{when(episode.created)}</span>
                <span className="point-snip">{shownTrigger(episode.antecedent) || '再寫前因'}</span>
                <span className="snip">{episode.behavior || '再寫動作'}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <button className="quiet wide" type="button" onClick={props.onBack}>返去</button>
    </>
  )
}

function AnswerBlock(props: { episodes: Episode[]; speaks: boolean | null; forceSafety: boolean }) {
  if (props.forceSafety) {
    return (
      <div className="safety">
        <strong>先保安全</strong>
        <p>{SAFETY}</p>
      </div>
    )
  }
  if (props.episodes.length === 0) return null
  const help = helpFor(props.episodes.map(helpRow), props.speaks)
  if (!help) {
    const text = props.episodes.length < 2
      ? '記咗。同一句再出現，就寫成爆發點。'
      : '呢幾次各有一句。見到同一句，就寫成爆發點。'
    return <p>{text}</p>
  }
  if (help.later.length === 0) {
    return (
      <div className="safety">
        <strong>先保安全</strong>
        <p>{help.now[0]}</p>
      </div>
    )
  }
  return (
    <>
      <h2>孩子靜咗之後</h2>
      <p className="point">「{shownTrigger(help.label)}」</p>
      <p className="hint">{help.firstTime ? '再出現一次，就寫成爆發點。' : `已經 ${help.count} 次。`}</p>
      <StepPager key={`${help.label}-${help.count}`} lines={help.later} />
      <p className="hint">爆發緊嗰陣，先做主頁嗰句。</p>
    </>
  )
}

function shownPlan(text: string): string {
  return text
    .replaceAll('你只講幾個字，唔好再鬧，亦唔好而家解釋。', '你只講幾個字，語氣平靜。')
    .replaceAll('你只講幾個字，唔好再鬧。', '你只講幾個字，語氣平靜。')
    .replaceAll('你只講幾個字，唔好而家解釋。', '你只講幾個字，語氣平靜。')
    .replaceAll('唔好叫孩子而家講。', '用動作或牌子。')
    .replaceAll('人留低，唔好唔理佢。', '人留低，望住孩子。')
}

function helpRow(row: Episode): HelpRow {
  return {
    antecedent: row.antecedent,
    outcome: row.outcome,
    consequence: row.consequence,
    behavior: row.behavior,
    severity: row.severity,
    activity: row.activity,
    place: row.place,
    people: row.people,
    observation: row.observation,
  }
}

function Photo({ blob, alt }: { blob: Blob; alt: string }) {
  const url = useMemo(() => URL.createObjectURL(blob), [blob])
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  return <img className="photo" src={url} alt={alt} />
}

function Clip({ blob }: { blob: Blob }) {
  const url = useMemo(() => URL.createObjectURL(blob), [blob])
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  return <video className="clip" src={url} controls playsInline />
}

function upsertChild(list: Child[], row: Child): Child[] {
  const next = list.some((item) => item.id === row.id) ? list.map((item) => (item.id === row.id ? row : item)) : [...list, row]
  return next.sort((a, b) => a.name.localeCompare(b.name, 'zh-HK'))
}

function episodeDanger(episode: Episode): boolean {
  return showSafety(`${episode.antecedent}\n${episode.behavior}\n${episode.consequence}\n${episode.observation}`, episode.severity)
}

function shownSeverity(episode: Episode): Severity | null {
  if (episodeDanger(episode)) return 'severe'
  if (episode.severity === 'severe') return 'mild'
  return episode.severity
}

function kindFor(source: Draft): PlanKind {
  const fromVideo: PlanKind = source.seen?.danger ? 'danger' : 'unseen'
  const fromAnswers = urgentKind(`${source.answers.A}\n${source.answers.B}\n${source.answers.C}`, false)
  return moreUrgent(moreUrgent(fromVideo, fromAnswers), source.severity === 'severe' ? 'danger' : 'unseen')
}

function kindFrom(slot: ParentQuestion['slot'], value: string): PlanKind {
  if (slot === 'S') {
    if (/冇人受傷|^冇$/.test(value)) return 'unseen'
    return /受傷|危險/.test(value) ? 'danger' : 'unseen'
  }
  if (slot === 'B') return urgentKind(value, false)
  return 'unseen'
}

function severityFrom(value: string): Severity {
  if (/冇人受傷|^冇$/.test(value)) return 'mild'
  if (/受傷|危險/.test(value)) return 'severe'
  if (/弄亂|破壞/.test(value)) return 'moderate'
  return 'mild'
}

function when(created: number) {
  return new Date(created).toLocaleString('zh-HK', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

async function compressImage(file: Blob): Promise<Blob> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('image'))
      img.src = url
    })
    const max = 800
    const scale = Math.min(1, max / Math.max(img.width, img.height || 1))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.width * scale))
    canvas.height = Math.max(1, Math.round(img.height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82))
    return blob ?? file
  } finally {
    URL.revokeObjectURL(url)
  }
}
