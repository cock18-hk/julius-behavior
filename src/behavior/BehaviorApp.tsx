import { useEffect, useMemo, useRef, useState } from 'react'
import {
  comfortLines,
  durationLine,
  firstRecordLines,
  exampleFor,
  helpFor,
  householdPeople,
  immediateText,
  looksDangerous,
  moreUrgent,
  planLines,
  planText,
  SAFETY,
  stimulusLine,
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
import { hearCantonese, openMic, type Mic } from './voice.ts'
import { readTelling } from './telling.ts'
import { afterRepeatAnswer, aiAvailable, clipAnswers, clipReject, detailFor, EMPTY_ANSWERS, nextPlaceGroup, outcomeDetail, PERSON_NONE, placeDetail, questionsFor, RETRY_TITLE, retryLine, seeFrames, settleQuestions, SENSORY_NONE, SIGN_NONE, specifyOutcome, specifyTrigger, type AnswerKey, type ClipReject, type ParentQuestion, type Seen } from './ai.ts'
import { COPY, spoken, spokenList } from './copy.ts'
import { canPromptInstall, dismissInstall, installDismissed, isIos, isIpad, isStandalone, listenInstallReady, promptInstall, watchInstallPrompt } from './install.ts'
import { posterFrame, readVideo } from './frames.ts'
import { readLocalPicture } from './localPicture.ts'
import { downloadPicturePack, picturePackReady } from './picturePack.ts'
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
  spoken: string
}

type Phase = 'boot' | 'welcome' | 'now' | 'profile' | 'record' | 'wait' | 'retry' | 'plan' | 'tell' | 'ask' | 'review' | 'saved' | 'detail' | 'history'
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
  const [phase, setPhase] = useState<Phase>('boot')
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
  const live = useRef(0)

  useEffect(() => {
    void listChildren().then((rows) => {
      setChildren(rows)
      if (rows[0]) setChildId((current) => current || rows[0].id)
      setPhase(rows.length === 0 ? 'welcome' : 'now')
    })
  }, [])

  useEffect(() => watchInstallPrompt(), [])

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
      setError(COPY.profile.needName)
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
      setError(COPY.common.saveFail)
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
      } else if (read.frames.length > 0 && (await picturePackReady())) {
        setAnalyzing(true)
        seen = await readLocalPicture(read.frames)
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
    const filled = clipAnswers(seen)
    const fromClip = (Object.keys(EMPTY_ANSWERS) as AnswerKey[]).filter((key) => filled[key] !== '')
    setPlanKind(kind)
    setDraft({
      childId,
      video,
      videoSec,
      seen,
      questions,
      index: 0,
      picked: [],
      other: false,
      repeatOf: '',
      answers: filled,
      answered: [],
      fromClip,
      when: video instanceof File && video.lastModified > 0 ? video.lastModified : Date.now(),
      severity: kind === 'danger' ? 'severe' : '',
      hurt: '',
      watchMin: '',
      spoken: '',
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
    } else if (question.slot === 'P') {
      answers.P = written
      const group = nextPlaceGroup(written)
      const follow = group ? placeDetail(group) : null
      if (follow && !questions.some((item) => item.slot === 'Q')) {
        questions = [...questions]
        questions.splice(current.index + 1, 0, follow)
      }
    } else if (question.slot === 'Q') {
      const group = question.replaces
      const nextPlace = group
        ? current.answers.P.split('、').map((part) => part.trim() === group ? written : part.trim()).filter(Boolean).join('、')
        : written
      answers.P = nextPlace
      const another = nextPlaceGroup(nextPlace)
      const follow = another ? placeDetail(another) : null
      if (follow && !questions.some((item) => item.slot === 'Q' && item.replaces === another)) {
        questions = [...questions]
        questions.splice(current.index + 1, 0, follow)
      }
    } else if (question.slot === 'W') {
      answers.W = keepChosen(written, PERSON_NONE)
    } else if (question.slot === 'G') {
      answers.G = keepChosen(written, SENSORY_NONE)
    } else if (question.slot === 'B') {
      answers.B = keepChosen(written, SIGN_NONE)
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
      question.slot === 'N' || question.slot === 'C' || question.slot === 'V'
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
    const openWrite = draft.other || draft.questions[draft.index]?.options.length === 0
    if (openWrite && own) parts.push(own)
    commit(draft, parts.join('、'))
  }

  function prevQuestion() {
    if (!draft || draft.index < 1) return
    const index = draft.index - 1
    const question = draft.questions[index]
    const value = draft.answered[index] ?? ''
    const questions = draft.questions.filter((item) => item.slot !== 'D' && item.slot !== 'F' && item.slot !== 'Q')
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

  function saveTelling(spoken: string, audio: Blob | null) {
    if (!draft || saving) return
    const read = spoken ? readTelling(spoken) : null
    const danger = (spoken !== '' && looksDangerous(spoken)) || draft.seen?.danger === true || planKind === 'danger'
    const next: Draft = {
      ...draft,
      spoken,
      answers: {
        ...draft.answers,
        A: read?.lead || spoken,
        P: read?.place ?? '',
        W: read?.people ?? '',
        N: read?.body ?? '',
        B: read?.emotion ?? '',
        O: read?.after ?? '',
      },
      severity: danger ? 'severe' : 'mild',
      hurt: danger ? '孩子受傷或當時危險' : '冇人受傷',
    }
    setDraft(next)
    void persist(danger ? 'danger' : 'unseen', next, audio)
  }

  async function persist(kind: PlanKind, source: Draft | null = draft, audio: Blob | null = null) {
    if (saving || !source || !source.severity) {
      if (!source?.severity) setError(COPY.review.pickOne)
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
        observation: source.spoken || source.seen?.text || '',
        antecedent: source.answers.A,
        context: [source.answers.P, source.answers.W, source.answers.G].filter(Boolean).join('　'),
        behavior: '',
        beforeSigns: source.answers.B,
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
              const prior = helpFor(episodes.map(helpRow), owner?.speaks ?? null, householdPeople(owner?.family ?? ''))
              const hasCalm = calmBlobs(owner).length > 0
              return prior ? immediateText(prior, owner?.speaks ?? null, hasCalm) : planText(kind, owner?.speaks ?? null, hasCalm)
            })(),
        audio: audio && audio.size > 0 ? audio : null,
      })
      setEpisodes((prev) => [episode, ...prev.filter((row) => row.id !== episode.id)])
      setSaved(episode)
      setDraft(null)
      setConfirmDelete(false)
      setPlanKind('unseen')
      setPhase('saved')
    } catch {
      setError(COPY.common.saveFail)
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

  return (
    <div className="app">
      <header className="top">
        <span className="brand">{COPY.brand}</span>
        {(phase === 'now' || phase === 'history') && child && (
          <button className="text-btn" type="button" onClick={() => openProfile(child, 'now')}>{COPY.home.profile}</button>
        )}
      </header>
      {(phase === 'now' || phase === 'history') && children.length > 0 && (
        <div className="chips child-chips">
          {children.map((row) => (
            <button key={row.id} className={row.id === childId ? 'chip on' : 'chip'} type="button" onClick={() => setChildId(row.id)}>
              {row.name}{ageFrom(row.basics) ? ` · ${ageFrom(row.basics)}歲` : ''}
            </button>
          ))}
        </div>
      )}
      {error && <p className="error">{error}</p>}

      {phase === 'welcome' && (
        <section className="card welcome">
          <p className="kicker">{COPY.welcome.kicker}</p>
          <h1>{COPY.welcome.title}</h1>
          <p className="lead">{COPY.welcome.lead}</p>
          <p className="hint">{COPY.welcome.privacy}</p>
          <button className="primary wide" type="button" onClick={() => openProfile(null, 'now')}>{COPY.welcome.start}</button>
          <InstallHome />
        </section>
      )}

      {phase === 'now' && (
        <>
          <section className="home-hello">
            <p className="kicker">{COPY.home.hello}</p>
            <h1 className="home-ask">{COPY.home.ask}</h1>
          </section>
          <Beside images={calmImages} />
          {episodes.length === 0 ? (
            <section className="card first-nudge">
              <p className="soothe">{firstRecordLines()[0]}</p>
              <p className="hint">{firstRecordLines()[1]}</p>
            </section>
          ) : (
            <PlanCard home kind="unseen" speaks={speaks} images={calmImages} help={helpFor(episodes.map(helpRow), speaks, householdPeople(child?.family ?? ''))} episodes={episodes.length} />
          )}
          <section className="home-help">
            <p className="kicker">{COPY.home.helpTitle}</p>
            <button className="help-card primary-card" type="button" onClick={beginRecord}>
              <span className="help-card-copy">
                <span className="help-card-title">{COPY.home.record}</span>
                <span className="help-card-hint">{COPY.home.recordHint}</span>
              </span>
              <span className="help-card-go" aria-hidden="true">→</span>
            </button>
            <button className="help-card" type="button" onClick={() => { setConfirmDelete(false); setPhase('history') }}>
              <span className="help-card-copy">
                <span className="help-card-title">{COPY.home.history}</span>
                <span className="help-card-hint">{COPY.home.historyHint}</span>
              </span>
              <span className="help-card-go" aria-hidden="true">→</span>
            </button>
          </section>
          <section className="home-topics">
            <p className="hint">{COPY.home.topicsTitle}</p>
            <div className="topic-row">
              {COPY.home.topics.map((topic) => (
                <button key={topic} className="topic-pill" type="button" onClick={beginRecord}>{topic}</button>
              ))}
            </div>
          </section>
          <p className="hint foot-note">{COPY.home.footer}</p>
        </>
      )}

      {phase === 'profile' && (
        <Profile
          key={profileKey}
          child={profileChild}
          episodes={profileChild ? episodes : []}
          after={profileAfter}
          onCancel={backToNow}
          onSave={(input) => void saveProfile(input)}
          onAnother={() => openProfile(null, 'now')}
          onOpenEpisode={(episode) => {
            setSaved(episode)
            setConfirmDelete(false)
            setPhase('detail')
          }}
          onHistory={() => {
            setConfirmDelete(false)
            setPhase('history')
          }}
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
        <WaitCalm
          danger={planKind === 'danger'}
          images={calmImages}
          ready={Boolean(!analyzing && draft)}
          onAsk={() => setPhase('ask')}
          onBack={backToNow}
        />
      )}

      {phase === 'retry' && retry && (
        <>
          <CalmHold danger={false} images={calmImages} />
          <section className="card">
            <h2>{RETRY_TITLE}</h2>
            <p>{retryLine(retry)}</p>
          </section>
          <div className="actions">
            <button className="primary wide" type="button" onClick={() => { setRetry(null); setPhase('record') }}>{COPY.record.again}</button>
            <button className="quiet wide" type="button" onClick={backToNow}>返去</button>
          </div>
        </>
      )}

      {phase === 'plan' && (
        <>
          <PlanCard kind={planKind} speaks={speaks} images={calmImages} />
          <button className="primary wide" type="button" disabled={saving} onClick={continuePlan}>{resume === 'save' ? COPY.common.save : resume === 'review' ? COPY.ask.review : COPY.detail.continue}</button>
        </>
      )}

      {phase === 'tell' && draft && (
        <Tell saving={saving} onSave={saveTelling} onBack={backToNow} />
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
          family={child?.family ?? ''}
          backLabel={phase === 'saved' ? COPY.detail.done : COPY.common.back}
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
          family={child?.family ?? ''}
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

function InstallHome() {
  const [ready, setReady] = useState(canPromptInstall())
  const [open, setOpen] = useState(false)
  const [hidden, setHidden] = useState(() => installDismissed() || isStandalone())
  const [note, setNote] = useState('')
  const ios = isIos()
  const ipad = isIpad()

  useEffect(() => listenInstallReady(() => setReady(canPromptInstall())), [])

  if (hidden) return null

  function finish() {
    dismissInstall()
    setHidden(true)
    setOpen(false)
  }

  async function onAndroidInstall() {
    setNote('')
    if (!ready) {
      setNote(COPY.install.fallback)
      return
    }
    const ok = await promptInstall()
    setReady(canPromptInstall())
    if (ok) {
      setNote(COPY.install.done)
      finish()
    }
  }

  return (
    <div className="install-home">
      {!open ? (
        <button className="text-btn install-open" type="button" onClick={() => (ios ? setOpen(true) : void onAndroidInstall())}>
          {COPY.install.open}
        </button>
      ) : (
        <div className="install-panel">
          <p className="kicker">{COPY.install.title}</p>
          <p className="install-why">{COPY.install.why}</p>
          {ios ? (
            <ol className="install-coach-steps">
              <li>
                <span className="install-step-num" aria-hidden="true">1</span>
                <span className="install-step-body">
                  <span>{ipad ? COPY.install.iosPadShare : COPY.install.iosPhoneShare}</span>
                  <IosShareGlyph />
                </span>
              </li>
              <li>
                <span className="install-step-num" aria-hidden="true">2</span>
                <span className="install-step-body">
                  <span>{COPY.install.iosMoreBefore}</span>
                  <span className="install-sheet-item" aria-label={COPY.install.iosMoreLabel}>
                    <IosMoreGlyph />
                    <span>{COPY.install.iosMoreLabel}</span>
                  </span>
                </span>
              </li>
              <li>
                <span className="install-step-num" aria-hidden="true">3</span>
                <span className="install-step-body">
                  <span>{COPY.install.iosNextBefore}</span>
                  <span className="install-sheet-item" aria-label={COPY.install.iosNextLabel}>
                    <IosAddHomeGlyph />
                    <span>{COPY.install.iosNextLabel}</span>
                  </span>
                </span>
              </li>
              <li>
                <span className="install-step-num" aria-hidden="true">4</span>
                <span className="install-step-body">{COPY.install.iosJoin}</span>
              </li>
            </ol>
          ) : (
            <button className="primary wide" type="button" onClick={() => void onAndroidInstall()}>
              {COPY.install.androidDo}
            </button>
          )}
          {note && <p className="hint">{note}</p>}
          <div className="install-panel-actions">
            {ios && (
              <button className="quiet wide" type="button" onClick={finish}>{COPY.install.finished}</button>
            )}
            <button className="text-btn" type="button" onClick={finish}>{COPY.install.skip}</button>
            <button className="text-btn" type="button" onClick={() => setOpen(false)}>{COPY.install.hide}</button>
          </div>
        </div>
      )}
    </div>
  )
}

function IosShareGlyph() {
  return (
    <svg className="install-glyph" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 3v11M8.5 6.5 12 3l3.5 3.5M7 11h-.5A2.5 2.5 0 0 0 4 13.5v5A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5v-5A2.5 2.5 0 0 0 17.5 11H17"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function IosMoreGlyph() {
  return (
    <svg className="install-glyph more" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="#e8e8ed" stroke="#c7c7cc" strokeWidth="1.2" />
      <path d="M7.5 10.2 12 14.7l4.5-4.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function IosAddHomeGlyph() {
  return (
    <svg className="install-glyph add-home" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="4" y="4" width="16" height="16" rx="3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="3.2 2.4" />
      <path d="M12 8v8M8 12h8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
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

function Tell(props: { saving: boolean; onSave: (text: string, audio: Blob | null) => void; onBack: () => void }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState<'idle' | 'live' | 'working'>('idle')
  const [note, setNote] = useState('')
  const [level, setLevel] = useState(0)
  const session = useRef<Mic | null>(null)
  const alive = useRef(true)
  const heard = useRef(false)
  const switched = useRef(false)
  const textRef = useRef('')
  const ctxRef = useRef<AudioContext | null>(null)
  const finishing = useRef(false)
  const opening = useRef(false)
  const token = useRef(0)
  const timers = useRef<number[]>([])

  function clearTimers() {
    timers.current.forEach((id) => window.clearInterval(id))
    timers.current = []
  }

  useEffect(() => () => {
    alive.current = false
    clearTimers()
    session.current?.stop()
    void ctxRef.current?.close()
  }, [])

  async function takeAudio(): Promise<Blob | null> {
    const mic = session.current
    session.current = null
    clearTimers()
    if (!mic) return null
    mic.stop()
    try {
      const blob = await mic.done
      return blob.size > 0 ? blob : null
    } catch {
      return null
    }
  }

  async function finish() {
    if (finishing.current) return
    finishing.current = true
    setLevel(0)
    const audio = await takeAudio()
    finishing.current = false
    if (!alive.current) return
    const spoken = textRef.current.trim()
    if (!spoken && !audio) {
      setBusy('idle')
      setNote(heard.current ? COPY.tell.silent : COPY.tell.fail)
      return
    }
    props.onSave(spoken, audio)
  }

  async function begin(ctx: AudioContext, deviceId: string | undefined, mine: number) {
    const next = await openMic(ctx, deviceId)
    if (!alive.current || token.current !== mine) {
      next.stop()
      return
    }
    session.current = next
    setBusy('live')
    setNote(COPY.tell.listening)
    const started = Date.now()
    const watch = window.setInterval(() => {
      if (session.current !== next) return
      void ctx.resume()
      const now = next.level()
      setLevel(now)
      if (now > 0.02) {
        heard.current = true
        setNote(COPY.tell.heard)
        return
      }
      if (heard.current || Date.now() - started < 2500) return
      const other = next.others[0]
      if (!switched.current && other) {
        switched.current = true
        window.clearInterval(watch)
        next.stop()
        if (session.current === next) session.current = null
        void begin(ctx, other, mine).catch(() => {
          if (!alive.current) return
          setBusy('idle')
          setNote(COPY.tell.fail)
        })
        return
      }
      setNote(COPY.tell.silent)
    }, 200)
    timers.current.push(watch)
    next.whenEnded(() => {
      if (session.current === next) void finish()
    })
  }

  async function toggle() {
    if (session.current) {
      await finish()
      return
    }
    if (opening.current) {
      token.current += 1
      opening.current = false
      setBusy('idle')
      setLevel(0)
      setNote(COPY.tell.silent)
      return
    }
    if (busy === 'working') return
    const mine = token.current + 1
    token.current = mine
    opening.current = true
    heard.current = false
    switched.current = false
    setBusy('live')
    setNote(COPY.tell.listening)
    setLevel(0)
    const ctx = ctxRef.current && ctxRef.current.state !== 'closed' ? ctxRef.current : new AudioContext()
    ctxRef.current = ctx
    void ctx.resume()
    try {
      await begin(ctx, undefined, mine)
    } catch {
      if (!alive.current || token.current !== mine) return
      setBusy('idle')
      setLevel(0)
      setNote(COPY.tell.fail)
    } finally {
      if (token.current === mine) opening.current = false
    }
  }

  return (
    <section className="card">
      <button className="text-btn back-link" type="button" onClick={props.onBack}>← 返去</button>
      <h2>{COPY.tell.lead}</h2>
      <p className="hint">{COPY.tell.hint}</p>
      <button className={busy === 'live' ? 'danger wide' : 'primary wide'} type="button" disabled={props.saving} onClick={() => void toggle()}>
        {busy === 'live' ? COPY.tell.stop : COPY.tell.start}
      </button>
      {busy === 'live' && (
        <div className="mic-line" aria-hidden="true">
          <span style={{ width: `${Math.min(100, Math.round(level * 500))}%` }} />
        </div>
      )}
      {note && <p className="hint">{note}</p>}
      <textarea
        value={text}
        placeholder={COPY.tell.placeholder}
        onChange={(event) => {
          textRef.current = event.target.value
          setText(event.target.value)
        }}
      />
      <button className="primary wide" type="button" disabled={!text.trim() || props.saving} onClick={() => void takeAudio().then((audio) => props.onSave(text.trim(), audio))}>{COPY.review.save}</button>
    </section>
  )
}

function WaitCalm(props: {
  danger: boolean
  images: Blob[]
  ready: boolean
  onAsk: () => void
  onBack: () => void
}) {
  const total = COPY.wait.seconds
  const [left, setLeft] = useState<number>(total)
  const [line, setLine] = useState(0)
  const [tapNote, setTapNote] = useState('')
  const [photo, setPhoto] = useState(0)

  useEffect(() => {
    const start = Date.now()
    const id = window.setInterval(() => {
      const gone = Math.floor((Date.now() - start) / 1000)
      setLeft(Math.max(0, total - gone))
      setLine(Math.min(COPY.wait.lines.length - 1, Math.floor(gone / 10)))
    }, 200)
    return () => window.clearInterval(id)
  }, [total])

  const done = left <= 0
  const canAsk = props.ready && done
  const progress = ((total - left) / total) * 100
  const comfort = comfortLines(props.images.length > 0)
  const image = props.images.length > 0 ? props.images[Math.min(photo, props.images.length - 1)] : null

  function onTap() {
    setTapNote(COPY.wait.tapped)
    if (props.images.length > 1) setPhoto((value) => (value + 1) % props.images.length)
    window.setTimeout(() => setTapNote(''), 800)
  }

  return (
    <>
      <section className={['card', 'beside', 'calm-hold', 'wait-calm', props.danger ? 'danger-plan' : ''].filter(Boolean).join(' ')}>
        <p className="soothe">{comfort[0]}</p>
        <p className="soothe">{done ? comfort[1] : COPY.wait.lines[line]}</p>
        {image && <Photo blob={image} alt="令你冷靜的相片" />}
        <div className="wait-track" aria-hidden="true">
          <div className="wait-fill" style={{ width: `${progress}%` }} />
        </div>
        {!done && <p className="hint">{COPY.wait.hold}</p>}
        {!done && (
          <button className="quiet" type="button" onClick={onTap}>
            {tapNote || COPY.wait.tap}
          </button>
        )}
        {props.danger && <p>{SAFETY}</p>}
        {done && props.ready && <p className="hint">{COPY.wait.ready}</p>}
        {done && !props.ready && <p className="hint">{COPY.wait.still}</p>}
      </section>
      <div className="actions">
        {canAsk && <button className="primary wide" type="button" onClick={props.onAsk}>{COPY.wait.startAsk}</button>}
        <button className="quiet wide" type="button" onClick={props.onBack}>{COPY.wait.back}</button>
      </div>
    </>
  )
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
        <button className="quiet" type="button" onClick={() => setIndex((safe + 1) % props.images.length)}>{COPY.common.nextPhoto}</button>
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
          {safe > 0 && <button className="quiet" type="button" onClick={() => setIndex(safe - 1)}>{COPY.common.prevLine}</button>}
          {safe < props.lines.length - 1 && <button className="primary" type="button" onClick={() => setIndex(safe + 1)}>{COPY.common.nextLine}</button>}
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
          <p className="kicker">{help.firstTime ? COPY.home.firstLabel : COPY.home.triggerLabel}</p>
          <p className="point">「{shownTrigger(help.label)}」</p>
          <p className="hint">{help.firstTime ? COPY.home.againHint : COPY.home.countHint(help.count)}</p>
        </>
      )}
      {!props.home && (
        <>
          <p className="soothe">{COPY.home.affirm}</p>
          <p className="soothe">{lines[0]}</p>
          <p className="soothe">{lines[1]}</p>
          <CalmPhotos images={props.images} />
        </>
      )}
      {singleDanger ? <p className="step-now">{steps[0]}</p> : (
        <StepPager key={`${help?.label ?? props.kind}-${help?.count ?? 0}`} lines={steps.map((text) => ({ text }))} />
      )}
      {props.speaks === false && <p>用動作或牌子同孩子溝通。</p>}
      {!props.home && <p className="hint">{COPY.home.nextAsk}</p>}
      {help && help.later.length > 0 && <p className="hint">{COPY.home.laterHint}</p>}
      {!help && props.episodes === 1 && <p className="hint">{COPY.home.savedOnce}</p>}
      {!help && (props.episodes ?? 0) >= 2 && <p className="hint">{COPY.home.mixed}</p>}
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
            {spoken(option)}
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
          {COPY.ask.other}
        </button>
      </div>
      {otherOn && (
        <input
          value={other}
          placeholder={COPY.ask.placeholder}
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
  episodes: Episode[]
  after: 'now' | 'record'
  onCancel: () => void
  onSave: (input: ProfileDraft) => void
  onAnother: () => void
  onOpenEpisode: (episode: Episode) => void
  onHistory: () => void
}) {
  const [tab, setTab] = useState<'basics' | 'memory'>(props.child ? 'memory' : 'basics')
  const [name, setName] = useState(props.child?.name ?? '')
  const [age, setAge] = useState(ageFrom(props.child?.basics ?? ''))
  const [concerns, setConcerns] = useState(() => (props.child?.concerns ?? '').split('、').map((item) => SUSPECT_ALIASES[item.trim()] ?? item.trim()).filter(Boolean).join('、'))
  const [family, setFamily] = useState(props.child?.family ?? '')
  const [calmImages, setCalmImages] = useState<Blob[]>(() => calmBlobs(props.child))
  const [imageError, setImageError] = useState('')
  const recent = useMemo(
    () => [...props.episodes].sort((a, b) => b.created - a.created).slice(0, 5),
    [props.episodes],
  )
  const help = useMemo(
    () => (props.episodes.length ? helpFor(props.episodes.map(helpRow), props.child?.speaks ?? null, householdPeople(props.child?.family ?? '')) : null),
    [props.episodes, props.child?.speaks, props.child?.family],
  )

  async function onFiles(files: FileList | null) {
    if (!files?.length) return
    setImageError('')
    const room = 4 - calmImages.length
    if (room <= 0) {
      setImageError(COPY.profile.photoMax)
      return
    }
    const next = [...calmImages]
    for (const file of [...files].slice(0, room)) {
      try {
        next.push(await compressImage(file))
      } catch {
        setImageError(COPY.profile.photoFail)
      }
    }
    setCalmImages(next.slice(0, 4))
  }

  return (
    <section className="card profile-card">
      <button className="text-btn back-link" type="button" onClick={props.onCancel}>← 返去</button>
      <h2>{props.child ? COPY.home.profile : COPY.profile.newTitle}</h2>
      {props.child && (
        <div className="profile-tabs" role="tablist">
          <button className={tab === 'memory' ? 'chip on' : 'chip'} type="button" role="tab" aria-selected={tab === 'memory'} onClick={() => setTab('memory')}>{COPY.home.profileMemory}</button>
          <button className={tab === 'basics' ? 'chip on' : 'chip'} type="button" role="tab" aria-selected={tab === 'basics'} onClick={() => setTab('basics')}>{COPY.home.profileBasics}</button>
        </div>
      )}

      {(!props.child || tab === 'basics') && (
        <>
          <p className="kicker">{COPY.home.profileBasics}</p>
          <label className="field">
            <span>{COPY.profile.name}</span>
            <input type="text" value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <label className="field">
            <span>{COPY.profile.age}</span>
            <input inputMode="numeric" value={age} onChange={(event) => setAge(event.target.value.replace(/\D/g, '').slice(0, 2))} />
          </label>
          <ChoiceField wide label={COPY.profile.suspect} options={SUSPECT_OPTIONS} value={concerns} onChange={setConcerns} />
          <ChoiceField label={COPY.profile.family} options={FAMILY_OPTIONS} value={family} onChange={setFamily} />
          <div className="field">
            <span>{COPY.profile.photo}</span>
            {calmImages.map((blob, index) => (
              <div className="calm-pick" key={`${blob.size}-${index}`}>
                <Photo blob={blob} alt="令你冷靜的相片" />
                <button className="quiet" type="button" onClick={() => setCalmImages((prev) => prev.filter((_, item) => item !== index))}>{COPY.profile.photoDrop}</button>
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
            className="primary wide"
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
            {props.after === 'record' ? COPY.profile.saveRecord : COPY.common.save}
          </button>
        </>
      )}

      {props.child && tab === 'memory' && (
        <div className="profile-memory">
          <p className="kicker">{COPY.home.profileMemory}</p>
          <p className="soft-notice">{COPY.home.profileMemoryLead}</p>
          <p className="soothe">{COPY.home.profileCount(props.episodes.length)}</p>
          <div className="memory-block">
            <p className="kicker">{COPY.home.profileTrigger}</p>
            {help ? (
              <>
                <p className="point-snip">「{shownTrigger(help.label)}」</p>
                <p className="hint">{COPY.home.countHint(help.count)}</p>
              </>
            ) : (
              <p className="hint">{COPY.home.profileNoTrigger}</p>
            )}
          </div>
          <div className="memory-block">
            <p className="kicker">{COPY.home.profileRecent}</p>
            {recent.length === 0 && <p className="hint">{COPY.history.empty}</p>}
            <ul className="list">
              {recent.map((episode) => (
                <li key={episode.id}>
                  <button className="item history-item" type="button" onClick={() => props.onOpenEpisode(episode)}>
                    <span className="history-tag">{when(episode.created)}</span>
                    <span className="point-snip">{shownTrigger(episode.antecedent) || COPY.history.needEvent}</span>
                    <span className="snip">{episode.beforeSigns || episode.behavior || COPY.history.needSign}</span>
                    <span className="help-card-go" aria-hidden="true">→</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <button className="quiet wide" type="button" onClick={props.onHistory}>{COPY.home.profileOpenAll}</button>
          <button className="quiet wide" type="button" onClick={() => setTab('basics')}>{COPY.home.profileBasics}</button>
        </div>
      )}

      {props.child && <button className="quiet wide" type="button" onClick={props.onAnother}>{COPY.home.profileAdd}</button>}
      <button className="quiet wide" type="button" onClick={props.onCancel}>返去</button>
    </section>
  )
}

function PicturePack() {
  const [state, setState] = useState<'check' | 'ready' | 'missing' | 'working' | 'fail'>('check')
  const [step, setStep] = useState('')

  useEffect(() => {
    let alive = true
    void picturePackReady().then((ready) => {
      if (alive) setState(ready ? 'ready' : 'missing')
    })
    return () => {
      alive = false
    }
  }, [])

  async function getPack() {
    setState('working')
    try {
      await downloadPicturePack((done, total) => setStep(COPY.record.packWorking(done, total)))
      setState('ready')
    } catch {
      setState('fail')
    }
  }

  if (state === 'check') return null
  return (
    <>
      {state === 'ready' && <p className="hint">{COPY.record.packReady}</p>}
      {state === 'missing' && (
        <>
          <p className="hint">{COPY.record.packMissing}</p>
          <button className="quiet" type="button" onClick={() => void getPack()}>{COPY.record.packGet}</button>
        </>
      )}
      {state === 'working' && <p className="hint">{step || COPY.record.packWorking(0, 1)}</p>}
      {state === 'fail' && (
        <>
          <p className="hint">{COPY.record.packFail}</p>
          <button className="quiet" type="button" onClick={() => void getPack()}>{COPY.record.packGet}</button>
        </>
      )}
    </>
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
      setError(COPY.record.camFail)
    }
  }

  function stop() {
    recRef.current?.stop()
    setRecording(false)
  }

  return (
    <section className={recording ? 'card recording' : 'card'}>
      <h2>{props.childName}</h2>
      <p className="hint">{COPY.record.hint}</p>
      <p className="notice">{COPY.record.notice}</p>
      <PicturePack />
      {error && <p className="error">{error}</p>}
      {!blob && <video className="preview" ref={liveRef} playsInline muted />}
      {blob && <Clip blob={blob} />}
      {recording && <p className="timer">{clock(seconds)}</p>}
      <div className="row">
        {!recording && !blob && <button className="primary" type="button" onClick={() => void start()}>{COPY.record.openCam}</button>}
        {recording && <button className="danger" type="button" onClick={stop}>{COPY.record.stop}</button>}
        {!recording && (
          <label className="file-btn">
            {COPY.record.pick}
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
          <button className="primary" type="button" onClick={() => props.onDone(blob)}>{COPY.record.use}</button>
          <button className="quiet" type="button" onClick={() => setBlob(null)}>{COPY.record.redo}</button>
        </div>
      )}
      <button className="quiet" type="button" onClick={props.onCancel}>{COPY.wait.back}</button>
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
  async function speak() {
    setHearing(true)
    setVoiceNote(COPY.ask.voiceWait)
    try {
      const heard = await hearCantonese()
      if (!heard) {
        setVoiceNote(COPY.ask.voiceMiss)
        return
      }
      setVoiceNote('')
      props.onHeard(heard)
    } catch {
      setVoiceNote(COPY.ask.voiceFail)
    } finally {
      setHearing(false)
    }
  }
  const total = props.draft.questions.length
  const done = props.draft.index
  const left = total - done
  const pair = !question.many && question.options.length === 2
  const openWrite = props.draft.other || question.options.length === 0
  const ready = props.draft.picked.length > 0 || (openWrite && props.text.trim() !== '')
  return (
    <section className="card ask-card">
      <button className="text-btn back-link" type="button" onClick={props.onCancel}>← 返去</button>
      {props.draft.index === 0 && <p className="hint">{COPY.ask.lead}</p>}
      <p className="soft-notice">{COPY.ask.notice}</p>
      <div className="ask-progress">
        <p className="hint">{COPY.ask.progress(done, total)}</p>
        <div className="ask-bar" aria-hidden="true">
          <div className="ask-fill" style={{ width: `${(done / total) * 100}%` }} />
        </div>
        {left > 0 && <p className="hint">{COPY.ask.remaining(left)}</p>}
      </div>
      <h2 className="question">{question.ask}</h2>
      {question.many && <p className="hint">{COPY.ask.many}</p>}
      {question.slot === 'R' && <p className="hint">{COPY.ask.hintR}</p>}
      {question.slot === 'A' && <p className="hint">{COPY.ask.hintA}</p>}
      {question.slot === 'W' && <p className="hint">{COPY.ask.hintW}</p>}
      {question.slot === 'P' && <p className="hint">{COPY.ask.hintP}</p>}
      {question.slot === 'N' && <p className="hint">{COPY.ask.hintN}</p>}
      {question.options.length === 0 && <p className="hint">{COPY.ask.writeOne}</p>}
      {question.slot === 'G' && <p className="hint">{COPY.ask.hintG}</p>}
      {question.slot === 'B' && <p className="hint">{COPY.ask.hintB}</p>}
      {question.slot === 'C' && <p className="hint">{COPY.ask.hintC}</p>}
      {question.slot === 'O' && <p className="hint">{COPY.ask.hintO}</p>}
      <div className={pair ? 'choices pair' : 'choices'}>
        {question.options.map((option) => (
          <button key={option} className={props.draft.picked.includes(option) ? 'pick on' : 'quiet pick'} type="button" onClick={() => props.onChoose(option)}>
            {spoken(option)}
          </button>
        ))}
        {question.options.length > 0 && <button className={props.draft.other ? 'pick on' : 'quiet pick'} type="button" onClick={props.onOther}>{COPY.ask.other}</button>}
        <button className="quiet pick" type="button" disabled={hearing} onClick={() => void speak()}>{hearing ? COPY.ask.hearing : COPY.ask.speak}</button>
      </div>
      {voiceNote && <p className="hint">{voiceNote}</p>}
      {openWrite && <input type="text" value={props.text} onChange={(event) => props.onText(event.target.value)} placeholder={COPY.ask.placeholder} />}
      {(question.many || openWrite) && (
        <button className="primary wide" type="button" onClick={props.onNext} disabled={!ready}>
          {last ? COPY.ask.review : COPY.ask.next}
        </button>
      )}
      {props.draft.index > 0 && <button className="quiet wide" type="button" onClick={props.onPrev}>{COPY.ask.prev}</button>}
      <button className="quiet wide" type="button" onClick={() => setShowClip((open) => !open)}>{showClip ? COPY.ask.hideClip : COPY.ask.showClip}</button>
      {showClip && <Clip blob={props.draft.video} />}
      <button className="quiet wide" type="button" onClick={props.onCancel}>{COPY.ask.cancel}</button>
    </section>
  )
}

function ReviewClip(props: { blob: Blob }) {
  const [show, setShow] = useState(false)
  return (
    <div className="row">
      <button className="quiet" type="button" onClick={() => setShow((open) => !open)}>{show ? COPY.ask.hideClip : COPY.ask.showClip}</button>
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
    { slot: 'A', label: COPY.review.event, must: true },
    { slot: 'W', label: COPY.review.person, must: true },
    { slot: 'P', label: COPY.review.place, must: true },
    { slot: 'N', label: COPY.review.body, must: true },
    { slot: 'G', label: COPY.review.sense, must: true },
    { slot: 'B', label: COPY.review.before, must: true },
    { slot: 'C', label: COPY.review.adult },
    { slot: 'O', label: COPY.review.after },
    { slot: 'V', label: COPY.review.recover },
  ]
  const ready = Boolean(answers.A.trim() && answers.W.trim() && answers.P.trim() && answers.N.trim() && answers.G.trim() && answers.B.trim()) && Boolean(props.draft.severity)
  return (
    <section className="card">
      <h2>{COPY.review.title}</h2>
      <p className="hint">{when(props.draft.when)}</p>
      <ReviewClip blob={props.draft.video} />
      <p className="hint">{COPY.review.hint}</p>
      {fields.map((field) => (
        <label className="field" key={field.slot}>
          <span>{field.label}{field.must ? '' : COPY.review.optional}</span>
          <input type="text" value={answers[field.slot]} onChange={(event) => props.onAnswer(field.slot, event.target.value)} />
          {props.draft.fromClip.includes(field.slot) && <p className="hint">{COPY.review.fromClip}</p>}
          {(field.must || answers[field.slot].trim()) && vague(answers[field.slot]) && <p className="hint">可以點寫：{exampleFor(field.slot)}。例子唔係對呢個孩子嘅判斷。</p>}
        </label>
      ))}
      <label className="field">
        <span>{COPY.review.watch}</span>
        <input inputMode="decimal" value={props.draft.watchMin} placeholder={COPY.review.watchEmpty} onChange={(event) => props.onWatch(event.target.value)} />
      </label>
      <p className="hint">{COPY.review.watchHint}</p>
      <p className="hint">{COPY.review.hurt}：{props.draft.hurt || severityLabel(props.draft.severity || null)}</p>
      <div className="row">
        {['冇人受傷', '孩子弄亂咗物件', '孩子受傷或當時危險', '其他人受傷或當時危險'].map((option) => (
          <button key={option} className={option === props.draft.hurt ? 'pick on' : 'quiet pick'} type="button" onClick={() => props.onSeverity(option)}>{option}</button>
        ))}
      </div>
      <button className="primary" type="button" onClick={props.onSave} disabled={props.saving || !ready}>{COPY.review.save}</button>
      <button className="quiet" type="button" onClick={props.onCancel}>{COPY.review.cancel}</button>
    </section>
  )
}

function Detail(props: {
  episode: Episode
  episodes: Episode[]
  speaks: boolean | null
  family: string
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
  const help = dangerNow ? null : helpFor(props.episodes.map(helpRow), props.speaks, householdPeople(props.family))
  return (
    <section className="card">
      <button className="text-btn back-link" type="button" onClick={props.onBack}>← {props.backLabel}</button>
      <h2>{shownTrigger(episode.antecedent) || COPY.detail.thisTime}</h2>
      <p className="hint">{when(episode.created)}</p>
      <p className="soothe">{COPY.home.affirm}</p>
      {help && help.now.length > 0 && (
        <>
          <p className="kicker">{COPY.detail.now}</p>
          <StepPager key={`${help.label}-${help.count}-now`} lines={help.now.map((text) => ({ text }))} />
          <p className="hint">{COPY.home.nextAsk}</p>
        </>
      )}
      {!help && episode.nowPlan && (
        <>
          <h2>{COPY.detail.now}</h2>
          <p className="plan-text">{shownPlan(episode.nowPlan)}</p>
        </>
      )}
      <Clip blob={episode.video} />
      <Spoken audio={episode.audio} text={episode.observation || shownTrigger(episode.antecedent)} />
      {!episode.antecedent && !episode.people && !episode.place && !episode.signs && <p className="hint">{COPY.tell.needWords}</p>}
      <div className="block"><p><b>事　</b>{shownTrigger(episode.antecedent) || COPY.common.blank}</p></div>
      <div className="block"><p><b>人　</b>{spokenList(episode.people) || COPY.common.blank}</p></div>
      <div className="block"><p><b>地　</b>{spokenList(episode.place || episode.context) || COPY.common.blank}</p></div>
      <div className="block"><p><b>身體　</b>{spokenList(episode.signs) || COPY.common.blank}</p></div>
      {episode.activity && <div className="block"><p><b>{COPY.review.sense}　</b>{spokenList(episode.activity)}</p></div>}
      {episode.beforeSigns && <div className="block"><p><b>{COPY.review.before}　</b>{spokenList(episode.beforeSigns)}</p></div>}
      {episode.behavior && <div className="block"><p><b>{COPY.detail.seen}　</b>{episode.behavior}</p></div>}
      <div className="block"><p><b>{COPY.review.adult}　</b>{spokenList(episode.consequence) || COPY.common.blank}</p></div>
      <div className="block"><p><b>{COPY.review.recover}　</b>{episode.recovery || COPY.common.blank}</p></div>
      <div className="block"><p><b>{COPY.review.after}　</b>{spokenList(episode.outcome) || COPY.common.blank}</p></div>
      <p className="hint">
        片長 {episode.durationTotalSec != null ? `${episode.durationTotalSec} 秒` : COPY.common.blank}
        {episode.watchMin != null ? `　望咗 ${episode.watchMin} 分鐘` : ''}
        {'　'}{COPY.review.hurt}：{severityLabel(shownSeverity(episode))}
      </p>
      <AnswerBlock episodes={props.episodes} speaks={props.speaks} family={props.family} forceSafety={dangerNow} />
      {props.confirmDelete ? (
        <div className="row">
          <button className="danger" type="button" onClick={props.onDelete}>{COPY.detail.deleteGone}</button>
          <button className="quiet" type="button" onClick={props.onCancelDelete}>{COPY.detail.cancel}</button>
        </div>
      ) : (
        <button className="danger" type="button" onClick={props.onConfirm}>{COPY.detail.deleteThis}</button>
      )}
      <button className="quiet" type="button" onClick={props.onHistory}>{COPY.detail.across}</button>
      <button className="quiet" type="button" onClick={props.onBack}>{props.backLabel}</button>
    </section>
  )
}

function History(props: {
  episodes: Episode[]
  speaks: boolean | null
  family: string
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
          <AnswerBlock episodes={props.episodes} speaks={props.speaks} family={props.family} forceSafety={newest ? episodeDanger(newest) : false} />
        </section>
      )}
      {ordered.length >= 2 && first && last && (
        <section className="card">
          <h2>{COPY.detail.across}</h2>
          {durationLine(first.durationTotalSec, last.durationTotalSec) && <p>{durationLine(first.durationTotalSec, last.durationTotalSec)}</p>}
          {severityChangeLine(shownSeverity(first), shownSeverity(last)) && <p>{severityChangeLine(shownSeverity(first), shownSeverity(last))}</p>}
          {stimulusLine(ordered.map(helpRow), householdPeople(props.family)) && <p>{stimulusLine(ordered.map(helpRow), householdPeople(props.family))}</p>}
        </section>
      )}
      <section>
        <button className="text-btn back-link" type="button" onClick={props.onBack}>← 返去</button>
        <h2>{COPY.history.title}</h2>
        {props.episodes.length === 0 && <p className="hint">{COPY.history.empty}</p>}
        <ul className="list">
          {props.episodes.map((episode) => (
            <li key={episode.id}>
              <button className="item history-item" type="button" onClick={() => props.onOpen(episode)}>
                <span className="history-tag">{when(episode.created)}</span>
                <span className="point-snip">{shownTrigger(episode.antecedent) || COPY.history.needEvent}</span>
                <span className="snip">{episode.beforeSigns || episode.behavior || COPY.history.needSign}</span>
                <span className="help-card-go" aria-hidden="true">→</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <button className="quiet wide" type="button" onClick={props.onBack}>返去</button>
    </>
  )
}

function AnswerBlock(props: { episodes: Episode[]; speaks: boolean | null; family: string; forceSafety: boolean }) {
  if (props.forceSafety) {
    return (
      <div className="safety">
        <strong>先保安全</strong>
        <p>{SAFETY}</p>
      </div>
    )
  }
  if (props.episodes.length === 0) return null
  const help = helpFor(props.episodes.map(helpRow), props.speaks, householdPeople(props.family))
  if (!help) {
    const text = props.episodes.length < 2 ? COPY.home.savedOnce : COPY.home.mixed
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
      <h2>{COPY.history.afterCalm}</h2>
      <p className="point">「{shownTrigger(help.label)}」</p>
      <p className="hint">{help.firstTime ? COPY.home.againHint : COPY.home.countHint(help.count)}</p>
      <StepPager key={`${help.label}-${help.count}`} lines={help.later} />
      <p className="hint">{COPY.history.duringHint}</p>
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
    body: row.signs,
    observation: row.observation,
  }
}

function Photo({ blob, alt }: { blob: Blob; alt: string }) {
  const url = useMemo(() => URL.createObjectURL(blob), [blob])
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  return <img className="photo" src={url} alt={alt} />
}

function Spoken(props: { audio: Blob | null; text: string }) {
  const url = useMemo(() => (props.audio ? URL.createObjectURL(props.audio) : ''), [props.audio])
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url)
  }, [url])
  return (
    <div className="block">
      <p><b>{COPY.detail.said}　</b>{props.text || (url ? COPY.tell.kept : COPY.common.blank)}</p>
      {url && <audio className="spoken" src={url} controls />}
    </div>
  )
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
  const fromAnswers = urgentKind(`${source.answers.A}\n${source.answers.C}`, false)
  return moreUrgent(moreUrgent(fromVideo, fromAnswers), source.severity === 'severe' ? 'danger' : 'unseen')
}

function kindFrom(slot: ParentQuestion['slot'], value: string): PlanKind {
  if (slot === 'S') {
    if (/冇人受傷|^冇$/.test(value)) return 'unseen'
    return /受傷|危險/.test(value) ? 'danger' : 'unseen'
  }
  return 'unseen'
}

function keepChosen(value: string, none: string): string {
  const parts = value.split('、').map((part) => part.trim()).filter(Boolean)
  const rest = parts.filter((part) => part !== none)
  return (rest.length ? rest : parts).join('、')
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
