import { useEffect, useRef, useState } from 'react'
import { AREAS, SENSE, type AgeBand, type Area, type Mark } from './copy.ts'
import { areasFor, chooseArea, itemsFor, points } from './pick.ts'

type Why = 'you' | 'mine' | 'tie'

type Frame =
  | { phase: 'age'; prompt: string }
  | { phase: 'pick'; prompt: string; said: string; age: AgeBand; narrowed: boolean }
  | { phase: 'route'; prompt: string; said: string; age: AgeBand; at: number; scores: Partial<Record<Area, number>> }
  | { phase: 'form'; prompt: string; said: string; age: AgeBand; area: Area; at: number; answers: Mark[]; why: Why }
  | { phase: 'result'; prompt: string; said: string; age: AgeBand; area: Area; answers: Mark[] }

function formPrompt(age: AgeBand, area: Area, at: number, why: Why): string {
  const items = itemsFor(area, age)
  const ask = items[at].ask
  if (at > 0) return ask
  const row = AREAS[area]
  return `${SENSE.intro(row.title, items.length, why)}\n\n${ask}`
}

function openForm(age: AgeBand, area: Area, why: Why, said: string): Frame {
  return { phase: 'form', prompt: formPrompt(age, area, 0, why), said, age, area, at: 0, answers: [], why }
}

export default function SenseApp() {
  const [frames, setFrames] = useState<Frame[]>([{ phase: 'age', prompt: SENSE.ageAsk }])
  const [hint, setHint] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  const current = frames[frames.length - 1]

  useEffect(() => {
    setHint(false)
    if (frames[frames.length - 1]?.phase === 'result') {
      window.scrollTo(0, 0)
      return
    }
    end.current?.scrollIntoView({ block: 'end' })
  }, [frames])

  function push(frame: Frame) {
    setHint(false)
    setFrames((rows) => [...rows, frame])
  }

  function back() {
    setHint(false)
    setFrames((rows) => (rows.length > 1 ? rows.slice(0, -1) : rows))
  }

  function onAge(age: AgeBand, label: string) {
    push({ phase: 'pick', prompt: SENSE.pickAsk, said: label, age, narrowed: false })
  }

  function onUnsure(age: AgeBand) {
    const first = areasFor(age)[0]
    push({
      phase: 'route',
      prompt: `${SENSE.routeLead}\n\n${AREAS[first].route}`,
      said: SENSE.unsure,
      age,
      at: 0,
      scores: {},
    })
  }

  function onPick(age: AgeBand, area: Area, said: string) {
    push(openForm(age, area, 'you', said))
  }

  function onRoute(frame: Extract<Frame, { phase: 'route' }>, mark: Mark, label: string) {
    const offered = areasFor(frame.age)
    const area = offered[frame.at]
    const scores = { ...frame.scores, [area]: points(mark) }
    const nextAt = frame.at + 1
    if (nextAt < offered.length) {
      const next = offered[nextAt]
      push({
        phase: 'route',
        prompt: AREAS[next].route,
        said: label,
        age: frame.age,
        at: nextAt,
        scores,
      })
      return
    }
    const chosen = chooseArea(frame.age, scores)
    if (chosen.empty) {
      push({ phase: 'pick', prompt: SENSE.none, said: label, age: frame.age, narrowed: true })
      return
    }
    push(openForm(frame.age, chosen.area, chosen.tie ? 'tie' : 'mine', label))
  }

  function onMark(frame: Extract<Frame, { phase: 'form' }>, mark: Mark, label: string) {
    const items = itemsFor(frame.area, frame.age)
    const answers = [...frame.answers, mark]
    const nextAt = frame.at + 1
    if (nextAt >= items.length) {
      const kept = { at: new Date().toISOString(), area: frame.area, age: frame.age, answers }
      localStorage.setItem('julius-sense', JSON.stringify(kept))
      push({ phase: 'result', prompt: '', said: label, age: frame.age, area: frame.area, answers })
      return
    }
    push({
      phase: 'form',
      prompt: formPrompt(frame.age, frame.area, nextAt, frame.why),
      said: label,
      age: frame.age,
      area: frame.area,
      at: nextAt,
      answers,
      why: frame.why,
    })
  }

  function again(age: AgeBand) {
    const label = SENSE.ages.find((row) => row.id === age)?.label ?? ''
    setFrames([
      { phase: 'age', prompt: SENSE.ageAsk },
      { phase: 'pick', prompt: SENSE.pickAsk, said: label, age, narrowed: false },
    ])
  }

  function restart() {
    setFrames([{ phase: 'age', prompt: SENSE.ageAsk }])
  }

  const formItems = current.phase === 'form' || current.phase === 'result' ? itemsFor(current.area, current.age) : []
  const done = current.phase === 'form' ? current.at : 0
  const left = current.phase === 'form' ? formItems.length - done : 0

  return (
    <div className="app">
      <header className="top">
        <span className="brand">{SENSE.brand}</span>
        <a className="text-btn" href="index.html#screen">{SENSE.back}</a>
      </header>
      <section className="card chat-card">
        {current.phase !== 'result' && (
          <>
        <p className="bubble us">{SENSE.hello}</p>
        {frames.map((frame, index) => {
          const next = frames[index + 1]
          const reply = next && 'said' in next ? next.said : undefined
          if (frame.phase === 'result') return null
          return (
            <div key={index} className="turn">
              <p className="bubble us">{frame.prompt}</p>
              {reply && <p className="bubble you">{reply}</p>}
            </div>
          )
        })}

        {current.phase === 'form' && (
          <div className="ask-progress">
            <p className="hint">{SENSE.progress(done, formItems.length)}</p>
            <div className="ask-bar" aria-hidden="true">
              <div className="ask-fill" style={{ width: `${(done / formItems.length) * 100}%` }} />
            </div>
            {left > 0 && <p className="hint">{SENSE.remaining(left)}</p>}
          </div>
        )}
        {current.phase === 'route' && (
          <p className="hint">{SENSE.routeProgress(current.at + 1, areasFor(current.age).length)}</p>
        )}

        {current.phase === 'age' && (
          <div className="choices">
            {SENSE.ages.map((age) => (
              <button key={age.id} className="quiet pick" type="button" onClick={() => onAge(age.id, age.label)}>{age.label}</button>
            ))}
          </div>
        )}

        {current.phase === 'pick' && (
          <div className="choices">
            {SENSE.ageNote[current.age] && <p className="hint">{SENSE.ageNote[current.age]}</p>}
            {areasFor(current.age).map((area) => (
              <button key={area} className="quiet pick" type="button" onClick={() => onPick(current.age, area, AREAS[area].pick)}>{AREAS[area].pick}</button>
            ))}
            {!current.narrowed && (
              <button className="primary pick" type="button" onClick={() => onUnsure(current.age)}>{SENSE.unsure}</button>
            )}
          </div>
        )}

        {current.phase === 'route' && (
          <div className="choices three">
            {SENSE.marks.map((mark) => (
              <button key={mark.id} className="quiet pick" type="button" onClick={() => onRoute(current, mark.id, mark.label)}>{mark.label}</button>
            ))}
          </div>
        )}

        {current.phase === 'form' && (
          <div className="choices">
            <div className="choices three">
              {SENSE.marks.map((mark) => (
                <button key={mark.id} className="quiet pick" type="button" onClick={() => onMark(current, mark.id, mark.label)}>{mark.label}</button>
              ))}
            </div>
            <button className="quiet pick" type="button" onClick={() => setHint((open) => !open)}>{SENSE.hintBtn}</button>
            {hint && <p className="soft-notice">{formItems[current.at].hint}</p>}
          </div>
        )}
          </>
        )}

        {current.phase === 'result' && <Result frame={current} onAgain={() => again(current.age)} onRestart={restart} />}

        {frames.length > 1 && current.phase !== 'result' && (
          <button className="quiet wide" type="button" onClick={back}>{SENSE.prev}</button>
        )}
        <div ref={end} />
      </section>
    </div>
  )
}

function Result(props: { frame: Extract<Frame, { phase: 'result' }>; onAgain: () => void; onRestart: () => void }) {
  const items = itemsFor(props.frame.area, props.frame.age)
  const yes = items.filter((_, index) => props.frame.answers[index] === 'yes').length
  const lead = yes * 2 > items.length ? SENSE.screenHit : SENSE.screenMiss
  return (
    <div className="result">
      <h1>{SENSE.resultTitle}</h1>
      <p className="score"><strong>{yes}</strong> / {items.length}</p>
      <p className="score-label">{SENSE.scoreLabel}</p>
      <p className="soothe">{lead}</p>
      <p className="safety">{SENSE.resultLimit}</p>
      <p className="hint">{SENSE.resultKeep}</p>
      <button className="primary wide" type="button" onClick={props.onAgain}>{SENSE.again}</button>
      <button className="quiet wide" type="button" onClick={props.onRestart}>{SENSE.restart}</button>
    </div>
  )
}
