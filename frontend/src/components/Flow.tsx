import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Icon } from './ui'
import type { IconName } from './icons'
import { useLang } from '../i18n'

/* One question at a time. Step types: choice (icon cards), multi (chips, min to max), scale and statement (1 to 5),
   text (short answer), review (summary with edit links). Answers are plain data; each page decides what they mean. */

export type Answer = string | number | string[] | undefined
export type Answers = Record<string, Answer>
export interface Option { v: string; label: string; desc?: string; icon?: IconName }
export interface Step {
  id: string
  section: string
  type: 'choice' | 'multi' | 'scale' | 'statement' | 'text' | 'review'
  title: string
  short?: string
  eyebrow?: string
  help?: string
  options?: Option[]
  layout?: string
  labels?: Record<number, string>
  min?: number
  max?: number
  optional?: boolean
  placeholder?: string
  validate?: (v: string) => string
}

const isAnswered = (s: Step, v: Answer) => {
  if (s.type === 'multi') return Array.isArray(v) && v.length >= (s.min ?? 1)
  if (s.type === 'text') return !!s.optional || !!(v && String(v).trim())
  return v !== undefined && v !== ''
}

export default function Flow({ steps, answers, onChange, onFinish, canFinish, finishLabel, busy, problem, start = 0 }: {
  steps: Step[]
  answers: Answers
  onChange: (a: Answers) => void
  onFinish: () => void
  canFinish?: (a: Answers) => string
  finishLabel?: string
  busy?: boolean
  problem?: ReactNode
  start?: number
}) {
  const { t } = useLang()
  const [idx, setIdx] = useState(start)
  const [dir, setDir] = useState<'f' | 'b'>('f')
  const [fromReview, setFromReview] = useState(false)
  const [warn, setWarn] = useState('')
  const card = useRef<HTMLDivElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const sections = [...new Set(steps.map((s) => s.section))]
  const step = steps[idx]
  const value = answers[step.id]
  const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  useEffect(() => {
    setWarn('')
    const input = card.current?.querySelector('input')
    if (input) input.focus({ preventScroll: true })
    else card.current?.focus({ preventScroll: true })
  }, [idx])

  const textError = step.type === 'text' && step.validate ? step.validate(String(value ?? '')) : ''
  const valid = step.type === 'review' || (!textError && isAnswered(step, value))
  const finishError = canFinish ? canFinish(answers) : ''

  const go = (to: number) => {
    if (to < 0 || to >= steps.length) return
    setDir(to > idx ? 'f' : 'b')
    setIdx(to)
  }
  const forward = (a: Answers = answers) => {
    const s = steps[idx]
    if (s.type === 'review') { if (!finishError && !busy) onFinish(); return }
    if (!(isAnswered(s, a[s.id]) && !(s.type === 'text' && s.validate?.(String(a[s.id] ?? ''))))) return
    if (fromReview) { setFromReview(false); go(steps.length - 1); return }
    go(idx + 1)
  }
  const set = (v: Answer, auto = false) => {
    const next = { ...answers, [step.id]: v }
    onChange(next)
    if (auto) {
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => forward(next), reduce ? 0 : 260)
    }
  }
  const skip = () => {
    if (step.type === 'text') onChange({ ...answers, [step.id]: '' })
    if (fromReview) { setFromReview(false); go(steps.length - 1) } else go(idx + 1)
  }
  const jump = (i: number) => { setFromReview(true); go(i) }

  const onKey = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement
    if (e.key === 'Enter' && el.tagName !== 'BUTTON' && el.tagName !== 'A') { e.preventDefault(); forward(); return }
    if (el.tagName === 'INPUT') return
    const n = Number(e.key)
    if (!n) return
    if (step.type === 'choice' && step.options?.[n - 1]) set(step.options[n - 1].v, true)
    if ((step.type === 'scale' || step.type === 'statement') && n <= 5) set(n, true)
  }

  const label = (s: Step, v: Answer) => {
    if (v === undefined || v === '' || (Array.isArray(v) && !v.length)) return <span className="muted">{t('Skipped', 'छोड़ा')}</span>
    if (s.type === 'choice') return s.options?.find((o) => o.v === v)?.label ?? String(v)
    if (s.type === 'multi') return (v as string[]).map((x) => s.options?.find((o) => o.v === x)?.label ?? x).join(', ')
    if (s.type === 'scale' || s.type === 'statement') return `${v} (${s.labels?.[v as number] ?? ''})`
    return String(v)
  }

  let body: ReactNode
  if (step.type === 'choice') {
    body = (
      <div className={`opts ${step.layout ?? ''}`} role="radiogroup" aria-labelledby={`q-${step.id}`}>
        {step.options!.map((o, i) => (
          <button key={o.v} type="button" className="opt" role="radio" aria-checked={value === o.v} onClick={() => set(o.v, true)}>
            {o.icon ? <span className="opt-ic"><Icon name={o.icon} /></span> : <span className="opt-ic opt-letter" aria-hidden="true">{'ABCDEFGH'[i]}</span>}
            <span className="opt-t"><b>{o.label}</b>{o.desc && <small>{o.desc}</small>}</span>
            <kbd aria-hidden="true">{i + 1}</kbd>
          </button>
        ))}
      </div>
    )
  } else if (step.type === 'multi') {
    const sel = (value as string[] | undefined) ?? []
    body = (
      <>
        <p className={`flow-count ${warn ? 'warn' : ''}`} aria-live="polite">{warn || t(`${sel.length} selected. Pick ${step.min ?? 1} to ${step.max}.`, `${sel.length} चुने। ${step.min ?? 1} से ${step.max} चुनें।`)}</p>
        <div className="chipset" role="group" aria-labelledby={`q-${step.id}`}>
          {step.options!.map((o) => (
            <button key={o.v} type="button" className="pick" aria-pressed={sel.includes(o.v)} onClick={() => {
              if (sel.includes(o.v)) { setWarn(''); set(sel.filter((x) => x !== o.v)) }
              else if (sel.length < (step.max ?? 99)) { setWarn(''); set([...sel, o.v]) }
              else setWarn(t(`You can pick up to ${step.max}. Remove one to add another.`, `आप ${step.max} तक चुन सकते हैं। नया जोड़ने के लिए एक हटाएँ।`))
            }}>{o.icon && <Icon name={o.icon} />}{o.label}</button>
          ))}
        </div>
      </>
    )
  } else if (step.type === 'scale' || step.type === 'statement') {
    body = (
      <div className="scale5" role="radiogroup" aria-labelledby={`q-${step.id}`}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" className="sc" role="radio" aria-checked={value === n} aria-label={`${n}: ${step.labels?.[n] ?? ''}`} onClick={() => set(n, true)}>
            <span className="dot" style={{ ['--n' as string]: n }}>{n}</span><small>{step.labels?.[n]}</small>
          </button>
        ))}
      </div>
    )
  } else if (step.type === 'text') {
    body = (
      <>
        <label className="sr" htmlFor={`t-${step.id}`}>{step.short ?? step.title}</label>
        <input className="flow-input" id={`t-${step.id}`} type="text" maxLength={step.max ?? 60} autoComplete="off" placeholder={step.placeholder}
          value={String(value ?? '')} onChange={(e) => set(e.target.value)} />
        <p className="flow-err" role="alert">{textError}</p>
      </>
    )
  } else {
    body = (
      <>
        {sections.filter((n) => n !== 'Review').map((name) => {
          const list = steps.filter((x) => x.section === name && x.type !== 'review')
          const statements = list.filter((x) => x.type === 'statement')
          return (
            <section key={name} className="rv-group">
              <h3>{name}</h3>
              {list.filter((x) => x.type !== 'statement').map((x) => (
                <div key={x.id} className="rv-row">
                  <span className="rv-q">{x.short ?? x.title}</span>
                  <span className="rv-a">{label(x, answers[x.id])}</span>
                  <button type="button" className="link-btn" onClick={() => jump(steps.indexOf(x))}>{t('Edit', 'बदलें')}<span className="sr"> {x.short ?? x.title}</span></button>
                </div>
              ))}
              {statements.length > 0 && (
                <>
                  <p className="note" style={{ margin: '6px 0 10px' }}>{t('Select a number to change that answer. Darker means you agreed more.', 'जवाब बदलने के लिए नंबर चुनें। गहरा रंग यानी ज़्यादा सहमति।')}</p>
                  <div className="rv-tiles">
                    {statements.map((x, k) => {
                      const a = answers[x.id] as number | undefined
                      return <button key={x.id} type="button" className={`tile v${a ?? 0}`} title={`${x.short ?? x.title}: ${a ? x.labels?.[a] : t('skipped', 'छोड़ा')}`}
                        aria-label={t(`Statement ${k + 1}: ${a ? x.labels?.[a] : 'skipped'}`, `कथन ${k + 1}: ${a ? x.labels?.[a] : 'छोड़ा'}`)} onClick={() => jump(steps.indexOf(x))}>{k + 1}</button>
                    })}
                  </div>
                </>
              )}
            </section>
          )
        })}
        <p className="flow-err" role="alert">{finishError}</p>
      </>
    )
  }

  return (
    <div className="flow" onKeyDown={onKey}>
      <div className="flow-top">
        <div className="flow-sections">
          {sections.map((name) => {
            const inSec = steps.filter((s) => s.section === name && s.type !== 'review')
            const done = inSec.filter((s) => isAnswered(s, answers[s.id])).length
            const fill = name === 'Review' ? (step.type === 'review' ? 1 : 0) : done / (inSec.length || 1)
            return (
              <div key={name} className={`seg ${step.section === name ? 'on' : ''}`}>
                <span>{name}</span><i role="progressbar" aria-label={t(`${name} progress`, `${name} प्रगति`)} aria-valuenow={Math.round(fill * 100)} aria-valuemin={0} aria-valuemax={100}><b style={{ width: `${Math.round(fill * 100)}%` }} /></i>
              </div>
            )
          })}
        </div>
      </div>
      <div className="flow-stage">
        <div className="flow-card enter" data-dir={dir} key={idx} tabIndex={-1} ref={card} aria-live="polite">
          {step.eyebrow && <p className="flow-eyebrow">{step.eyebrow}</p>}
          <h2 className="flow-q" id={`q-${step.id}`}>{step.title}</h2>
          {step.help && <p className="flow-help">{step.help}</p>}
          {body}
          {problem}
        </div>
      </div>
      <div className="flow-nav">
        <button type="button" className="btn btn-soft flow-back" disabled={idx === 0} style={{ visibility: idx === 0 ? 'hidden' : undefined }}
          onClick={() => { setFromReview(false); go(idx - 1) }}><Icon name="arrow" className="flip" />{t('Back', 'पीछे')}</button>
        <span className="flow-hint" aria-hidden="true">{step.type === 'review' ? '' : step.type === 'text' ? t('Press Enter to continue', 'आगे बढ़ने के लिए Enter दबाएँ') : step.type === 'multi' ? '' : t(`Press 1 to ${step.options?.length ?? 5} to answer`, `जवाब के लिए 1 से ${step.options?.length ?? 5} दबाएँ`)}</span>
        {(step.optional || step.type === 'statement') && <button type="button" className="link-btn" onClick={skip}>{t('Skip', 'छोड़ें')}</button>}
        <button type="button" className="btn flow-next" disabled={step.type === 'review' ? !!finishError || busy : !valid} onClick={() => forward()}>
          {step.type === 'review' ? (busy ? t('Working it out…', 'हिसाब लगा रहे हैं…') : finishLabel ?? t('See my results', 'मेरे नतीजे देखें')) : fromReview ? t('Back to review', 'समीक्षा पर लौटें') : t('Continue', 'आगे बढ़ें')}
        </button>
      </div>
    </div>
  )
}
