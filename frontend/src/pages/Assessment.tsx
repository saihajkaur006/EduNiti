import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, type Quiz, type QuizResult } from '../api'
import Flow, { type Answers, type Option, type Step } from '../components/Flow'
import { Alert, Icon, IconTile, Loading, PageHead, useTitle } from '../components/ui'
import { SUBJECTS, TYPE_ORDER, careerIcon, fit, streamScore, type StreamCode, type TypeCode } from '../guide'
import { useGuide, useLang, type Lang } from '../i18n'
import { draft, quizProfile, useStore, type QuizProfile } from '../store'
import { useLoad } from '../useLoad'
import type { StreamResult } from './StreamFinder'

const MIN = 24 // the backend needs at least 24 of the 30 statements
const SUBJECT_BONUS = 4 // stream points for each favourite subject that belongs to it
const settings = (hi: boolean): Option[] => [
  { v: 'I', label: hi ? 'लैब या शोध की जगह' : 'A lab or research space', desc: hi ? 'विचार परखना और जवाब खोजना' : 'Testing ideas and finding answers', icon: 'flask' },
  { v: 'R', label: hi ? 'वर्कशॉप या बाहर' : 'A workshop or outdoors', desc: hi ? 'बनाना, ठीक करना, हाथों से काम' : 'Building, fixing, working with my hands', icon: 'wrench' },
  { v: 'A', label: hi ? 'स्टूडियो' : 'A studio', desc: hi ? 'डिज़ाइन करना, लिखना या चीज़ें बनाना' : 'Designing, writing or making things', icon: 'palette' },
  { v: 'S', label: hi ? 'कक्षा, क्लिनिक या समुदाय' : 'A classroom, clinic or community', desc: hi ? 'लोगों की मदद करना और पढ़ाना' : 'Helping and teaching people', icon: 'people' },
  { v: 'E', label: hi ? 'टीम का नेतृत्व' : 'Leading a team', desc: hi ? 'प्रोजेक्ट या अपना व्यवसाय चलाना' : 'Running projects or my own business', icon: 'briefcase' },
  { v: 'C', label: hi ? 'व्यवस्थित दफ़्तर' : 'An organised office', desc: hi ? 'संख्याएँ, रिकॉर्ड और साफ़ व्यवस्था' : 'Numbers, records and clear systems', icon: 'list' },
]

function buildSteps(quiz: Quiz, lang: Lang, subjectName: (id: string, en: string) => string): Step[] {
  const hi = lang === 'hi'
  const t = (en: string, h: string) => (hi ? h : en)
  const about = t('About you', 'आपके बारे में')
  const labels = Object.fromEntries(Object.entries(quiz.scale).map(([k, v]) => [Number(k), v]))
  const n = quiz.questions.length
  return [
    { id: 'name', section: about, type: 'text', optional: true, max: 40, short: t('Your name', 'आपका नाम'), title: t('First, what should we call you?', 'पहले, हम आपको किस नाम से बुलाएँ?'),
      help: t('Optional. It only appears on your results, in this browser.', 'वैकल्पिक। यह सिर्फ़ इसी ब्राउज़र में आपके नतीजों पर दिखता है।'), placeholder: t('Your first name', 'आपका पहला नाम'),
      validate: (v) => (/^[\p{L}\p{M} .'-]*$/u.test(v) ? '' : t('Please use letters only.', 'कृपया सिर्फ़ अक्षर लिखें।')) },
    { id: 'stage', section: about, type: 'choice', short: t('Where you are', 'आप अभी कहाँ हैं'), title: t('Where are you right now?', 'आप अभी कहाँ हैं?'), options: [
      { v: 'after10', label: t('Finished Class 10', 'कक्षा 10 पूरी की'), desc: t('Choosing a stream for Class 11', 'कक्षा 11 के लिए स्ट्रीम चुन रहे हैं'), icon: 'flag' },
      { v: 'in11', label: t('In Class 11 or 12', 'कक्षा 11 या 12 में'), desc: t('Already in a stream', 'पहले से किसी स्ट्रीम में'), icon: 'book' },
      { v: 'after12', label: t('Finished Class 12', 'कक्षा 12 पूरी की'), desc: t('Choosing a course or college', 'कोर्स या कॉलेज चुन रहे हैं'), icon: 'school' },
      { v: 'exploring', label: t('Just exploring', 'बस देख रहे हैं'), desc: t('Curious about careers', 'करियर के बारे में जानना चाहते हैं'), icon: 'compass' },
    ] },
    { id: 'subjects', section: about, type: 'multi', min: 1, max: 4, short: t('Favourite subjects', 'पसंदीदा विषय'), title: t('Which subjects do you enjoy most?', 'आपको कौन-से विषय सबसे ज़्यादा पसंद हैं?'),
      help: t('Pick up to four. We use these to check which careers fit what you already like.', 'चार तक चुनें। इनसे हम देखते हैं कि कौन-से करियर आपकी पसंद से मेल खाते हैं।'), options: SUBJECTS.map(([v, label, icon]) => ({ v, label: subjectName(v, label), icon })) },
    { id: 'setting', section: about, type: 'choice', layout: 'tall three', short: t('Ideal workplace', 'पसंदीदा कार्यस्थल'), title: t('Picture a normal workday. Where would you like to be?', 'एक आम कामकाजी दिन सोचिए। आप कहाँ होना चाहेंगे?'), help: t('Go with your first instinct.', 'जो पहले मन में आए, वही चुनें।'), options: settings(hi) },
    ...quiz.questions.map((q, k): Step => ({ id: q.id, section: t('Your interests', 'आपकी रुचियाँ'), type: 'statement', labels, short: q.text, title: q.text,
      eyebrow: t(`Statement ${k + 1} of ${n}, part ${Math.floor(k / 10) + 1} of 3`, `कथन ${k + 1} / ${n}, भाग ${Math.floor(k / 10) + 1} / 3`), help: k === 0 ? t('How much does this sound like you?', 'यह आप पर कितना लागू होता है?') : undefined })),
    { id: 'review', section: t('Review', 'समीक्षा'), type: 'review', title: t('Check your answers', 'अपने जवाब जाँचें'), help: t('Change anything you like, then see your results.', 'जो चाहें बदलें, फिर अपने नतीजे देखें।') },
  ]
}

export default function Assessment() {
  const { lang, t } = useLang()
  const g = useGuide()
  useTitle(t('Career Interest Profile', 'करियर रुचि प्रोफ़ाइल'))
  const { quiz: result, setQuiz } = useStore()
  const [params, setParams] = useSearchParams()
  const quiz = useLoad((signal) => api.quiz(signal, lang), `quiz-${lang}`)
  const [answers, setAnswers] = useState<Answers>(() => draft.load<Answers>())
  const [mode, setMode] = useState<'intro' | 'flow' | 'result'>(() => (params.get('view') === 'result' && result ? 'result' : 'intro'))
  const [sending, setSending] = useState(false)
  const [problem, setProblem] = useState('')
  const profile = quizProfile.load()

  useEffect(() => { if (mode === 'result') window.scrollTo?.({ top: 0, behavior: 'smooth' }) }, [mode])

  const statements = (a: Answers) => (quiz.data?.questions ?? []).filter((q) => typeof a[q.id] === 'number')
  const canFinish = (a: Answers) => {
    if (!a.stage) return t('Please tell us where you are right now (About you).', 'कृपया बताएँ कि आप अभी कहाँ हैं (आपके बारे में)।')
    if (!(a.subjects as string[] | undefined)?.length) return t('Please pick at least one favourite subject.', 'कृपया कम से कम एक पसंदीदा विषय चुनें।')
    const n = statements(a).length
    return n < MIN ? t(`Answer at least ${MIN} of the ${quiz.data?.questions.length ?? 30} statements so the result is reliable. You have answered ${n}.`, `भरोसेमंद नतीजे के लिए ${quiz.data?.questions.length ?? 30} में से कम से कम ${MIN} कथनों का जवाब दें। आपने ${n} का जवाब दिया है।`) : ''
  }
  const change = (a: Answers) => { setAnswers(a); draft.save(a) }
  const start = (fresh: boolean) => {
    if (fresh) change({})
    setProblem('')
    setMode('flow')
    setParams({}, { replace: true })
  }
  async function finish() {
    setProblem('')
    setSending(true)
    try {
      const only = Object.fromEntries(statements(answers).map((q) => [q.id, answers[q.id] as number]))
      const r = await api.scoreQuiz(only)
      quizProfile.save({ name: String(answers.name ?? ''), stage: answers.stage as string, subjects: (answers.subjects as string[]) ?? [], setting: answers.setting as string, at: Date.now() })
      setQuiz(r)
      draft.save(null)
      setAnswers({})
      setMode('result')
      setParams({ view: 'result' }, { replace: true })
    } catch (e) {
      setProblem((e as Error).message)
    } finally {
      setSending(false)
    }
  }

  if (mode === 'result' && result) return <Results r={result} profile={profile} onRetake={() => { setQuiz(null); quizProfile.save(null); start(true) }} />

  const steps = quiz.data ? buildSteps(quiz.data, lang, g.subjectName) : []
  const started = Object.keys(answers).length > 0
  const firstOpen = steps.findIndex((s) => s.type !== 'review' && !s.optional && (answers[s.id] === undefined || (Array.isArray(answers[s.id]) && !(answers[s.id] as string[]).length)))

  return (
    <div className="pg-assessment">
      <PageHead crumbs={[[t('Career Advisor', 'करियर सलाहकार'), '/advisor'], [t('Assessments', 'आकलन'), '/assessments'], [t('Career Interest Profile', 'करियर रुचि प्रोफ़ाइल')]]}
        title={lang === 'hi' ? <>करियर रुचि <span className="grad-text">प्रोफ़ाइल</span></> : <>Career Interest <span className="grad-text">Profile</span></>}
        lede={t('Find out what kind of work you enjoy, which careers fit it, and which stream suits you. One question at a time.', 'जानिए आपको किस तरह का काम पसंद है, कौन-से करियर उससे मेल खाते हैं और कौन-सी स्ट्रीम आपके लिए सही है। एक बार में एक सवाल।')}
        art={[['brain2', 96, 90, 20, ''], ['bulb', 64, 230, 130, 't'], ['target', 56, 20, 160, '']]} />
      <section className="light page-body">
        <div className="wrap">
          {quiz.loading && <Loading>{t('Loading the questions…', 'सवाल लोड हो रहे हैं…')}</Loading>}
          {quiz.error && <Alert onRetry={quiz.retry}>{quiz.error}</Alert>}
          {quiz.data && mode === 'intro' && (
            <>
              {params.get('view') === 'result' && !result && <p className="note box" style={{ maxWidth: 980, margin: '0 auto 18px' }}>{t('No result yet. Take the profile below to get one.', 'अभी कोई नतीजा नहीं। नतीजा पाने के लिए नीचे प्रोफ़ाइल शुरू करें।')}</p>}
              {result && params.get('view') !== 'result' && (
                <p className="note box" style={{ maxWidth: 980, margin: '0 auto 18px' }}>{t('You already have a result, interest code', 'आपका पहले से एक नतीजा है, रुचि कोड')} <b style={{ color: 'var(--text)' }}>{result.top_code}</b>. <button type="button" className="link-btn" style={{ color: 'var(--orange-hi)' }} onClick={() => setMode('result')}>{t('See it', 'देखें')}</button></p>
              )}
              <div className="intro">
                <div className="card">
                  <span className="eyebrow">{t("What you'll get", 'आपको क्या मिलेगा')}</span>
                  <ul className="gets">
                    {([['star', t('Your interest code', 'आपका रुचि कोड'), t('Your three strongest interest types, from 30 short statements.', '30 छोटे कथनों से आपकी तीन सबसे मज़बूत रुचियाँ।')],
                      ['compass', t('Careers that fit', 'मेल खाते करियर'), t('Career paths ranked by how well they match your answers, with the reasons.', 'करियर, आपके जवाबों से मेल के क्रम में, कारणों के साथ।')],
                      ['book', t('A stream suggestion', 'स्ट्रीम का सुझाव'), t('Which Class 11 and 12 stream suits your interests best.', 'कक्षा 11 और 12 की कौन-सी स्ट्रीम आपकी रुचियों के लिए सबसे सही है।')],
                      ['route', t('Skills and next steps', 'कौशल और अगले क़दम'), t('Skills to build, areas to explore, and advice for your top career.', 'कौन-से कौशल बढ़ाएँ, क्या आज़माएँ, और आपके शीर्ष करियर के लिए सलाह।')]] as const).map(([i, h, p]) => (
                      <li key={h}><IconTile name={i} /><div><b>{h}</b><p>{p}</p></div></li>
                    ))}
                  </ul>
                </div>
                <div className="card start">
                  <div className="facts-v">
                    <span><Icon name="timer" />{t('About 7 minutes', 'लगभग 7 मिनट')}</span>
                    <span><Icon name="list" />{t(`4 questions about you, then ${quiz.data.questions.length} statements`, `आपके बारे में 4 सवाल, फिर ${quiz.data.questions.length} कथन`)}</span>
                    <span><Icon name="check" />{t('Review your answers before you finish', 'ख़त्म करने से पहले अपने जवाब देख सकते हैं')}</span>
                  </div>
                  <button type="button" className="btn" onClick={() => start(false)}>{started ? t('Continue where you left off', 'जहाँ छोड़ा था वहीं से आगे बढ़ें') : t('Start the profile', 'प्रोफ़ाइल शुरू करें')}</button>
                  {started && <button type="button" className="btn btn-soft" onClick={() => start(true)}>{t('Start over', 'फिर से शुरू करें')}</button>}
                  <p className="note">{quiz.data.instructions} {t('Your answers stay in this browser.', 'आपके जवाब इसी ब्राउज़र में रहते हैं।')}</p>
                </div>
              </div>
            </>
          )}
          {quiz.data && mode === 'flow' && (
            <Flow steps={steps} answers={answers} onChange={change} onFinish={() => void finish()} canFinish={canFinish} busy={sending}
              start={started && firstOpen >= 0 ? firstOpen : started ? steps.length - 1 : 0} problem={problem ? <Alert>{problem}</Alert> : null} />
          )}
        </div>
      </section>
    </div>
  )
}

const ZERO = { R: 0, I: 0, A: 0, S: 0, E: 0, C: 0 }
function hexPath(s: Record<string, number>, R = 110, cx = 150, cy = 150) {
  return TYPE_ORDER.map((t, i) => { const a = (-90 + i * 60) * Math.PI / 180, r = R * (s[t] ?? 0) / 100; return `${i ? 'L' : 'M'}${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)}` }).join(' ') + 'Z'
}

function Results({ r, profile, onRetake }: { r: QuizResult; profile: QuizProfile | null; onRetake: () => void }) {
  const { lang, t: tr } = useLang()
  const g = useGuide()
  const TYPES = g.types
  const careers = useLoad(api.careers, 'careers')
  const [grown, setGrown] = useState(false)
  const [picked, setPicked] = useState<TypeCode>(r.top_code[0] as TypeCode)
  useEffect(() => { const t = requestAnimationFrame(() => requestAnimationFrame(() => setGrown(true))); return () => cancelAnimationFrame(t) }, [])

  const top = [...r.top_code] as TypeCode[]
  const order = [...TYPE_ORDER].sort((a, b) => (r.scores[b] ?? 0) - (r.scores[a] ?? 0))
  const low = order.slice(-2).reverse()
  const subjRows = (profile?.subjects ?? []).map((s) => SUBJECTS.find((x) => x[0] === s)).filter((x): x is (typeof SUBJECTS)[number] => !!x)
  const best = (careers.data ?? []).map((c) => ({ ...c, f: fit(c.riasec, r.scores) })).sort((a, b) => b.f - a.f).slice(0, 6)
  // Streams: the interest scores, plus a little for each favourite subject in that stream, so a student
  // who loves Biology and Chemistry is not told "Arts" by a hair.
  const streamRank = (['science', 'commerce', 'arts', 'vocational'] as StreamCode[]).map((st) => {
    const likes = subjRows.filter((x) => x[3].includes(st)).length
    return { st, likes, sc: Math.min(100, streamScore(r.scores, st) + SUBJECT_BONUS * likes) }
  }).sort((a, b) => b.sc - a.sc).slice(0, 2)
  const finder = draft.load<Partial<StreamResult>>('eduniti.stream')
  const finderBest = finder.pts ? (Object.entries(finder.pts) as [StreamCode, number][]).sort((a, b) => b[1] - a[1])[0][0] : null
  const setting = profile?.setting as TypeCode | undefined
  const settingRank = setting ? order.indexOf(setting) : -1
  const name = profile?.name?.trim()

  return (
    <div className="pg-assessment">
      <PageHead crumbs={[[tr('Career Advisor', 'करियर सलाहकार'), '/advisor'], [tr('Assessments', 'आकलन'), '/assessments'], [tr('Your result', 'आपका नतीजा')]]}
        title={lang === 'hi'
          ? (name ? <>{name}, यह रही आपकी <span className="grad-text">प्रोफ़ाइल</span></> : <>आपकी करियर रुचि <span className="grad-text">प्रोफ़ाइल</span></>)
          : (name ? <>{name}, here's your <span className="grad-text">profile</span></> : <>Your career interest <span className="grad-text">profile</span></>)}
        lede={tr(`Based on ${r.answered} of 30 statements${profile?.at ? `, taken on ${new Date(profile.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })}` : ''}. Your scores were calculated by EduNiti's scoring service from your answers.`,
          `30 में से ${r.answered} कथनों पर आधारित${profile?.at ? `, ${new Date(profile.at).toLocaleDateString('hi-IN', { day: 'numeric', month: 'long' })} को दिया गया` : ''}। आपके स्कोर EduNiti की स्कोरिंग सेवा ने आपके जवाबों से निकाले हैं।`)}
        art={[['brain2', 96, 90, 20, ''], ['bulb', 64, 230, 130, 't'], ['target', 56, 20, 160, '']]} />
      <section className="light page-body">
        <div className="wrap">
          <div className="results show">
            <div className="card res-head">
              <div>
                <span className="eyebrow">{tr('Your interest code', 'आपका रुचि कोड')}</span>
                <div className="code-row">{top.map((t) => <div key={t}><b>{t}</b><small>{TYPES[t].name}</small></div>)}</div>
                <p className="lede" style={{ fontSize: '1.05rem' }}>{lang === 'hi'
                  ? <>आपका सबसे ज़्यादा झुकाव <b style={{ color: 'var(--text)' }}>{TYPES[top[0]].field}</b> की ओर है, फिर {TYPES[top[1]].field} और {TYPES[top[2]].field}।</>
                  : <>You lean most towards <b style={{ color: 'var(--text)' }}>{TYPES[top[0]].field.toLowerCase()}</b>, then {TYPES[top[1]].field.toLowerCase()} and {TYPES[top[2]].field.toLowerCase()}.</>}</p>
                {setting && TYPES[setting] && (
                  <p className="note" style={{ marginTop: 12 }}><Icon name="check" /> {lang === 'hi'
                    ? <>आपने ख़ुद को &ldquo;{settings(true).find((o) => o.v === setting)?.label}&rdquo; में देखा। यह आपका <b style={{ color: 'var(--text)' }}>{TYPES[setting].name}</b> पक्ष है, जो आपके स्कोर में <b style={{ color: 'var(--text)' }}>6 में से #{settingRank + 1}</b> है{settingRank < 3 ? ', यानी आपके जवाब मेल खाते हैं।' : '। आपके कथन किसी और दिशा में इशारा करते हैं, इसलिए दोनों पर सोचना अच्छा है।'}</>
                    : <>You pictured yourself in {settings(false).find((o) => o.v === setting)?.label.toLowerCase()}. That is your <b style={{ color: 'var(--text)' }}>{TYPES[setting].name}</b> side, ranked <b style={{ color: 'var(--text)' }}>#{settingRank + 1} of 6</b> in your scores{settingRank < 3 ? ', so your answers agree.' : '. Your statements point elsewhere, so it is worth thinking about both.'}</>}</p>
                )}
                <div className="res-actions" style={{ marginTop: 22 }}>
                  <Link className="btn" to="/profile" state={best[0] ? { interest: best[0].name } : undefined}>{tr('Get my advice', 'मेरी सलाह पाएँ')}</Link>
                  <button type="button" className="btn btn-soft" onClick={onRetake}>{tr('Retake', 'दोबारा दें')}</button>
                  <button type="button" className="btn btn-soft" onClick={() => print()}>{tr('Save as PDF', 'PDF में सेव करें')}</button>
                </div>
              </div>
              <div className="hex" aria-hidden="true">
                <svg viewBox="-40 -20 380 340">
                  {[25, 50, 75, 100].map((k) => <path key={k} className="ring" d={hexPath({ R: k, I: k, A: k, S: k, E: k, C: k })} />)}
                  {TYPE_ORDER.map((t, i) => { const a = (-90 + i * 60) * Math.PI / 180; return <line key={t} className="axis" x1="150" y1="150" x2={(150 + 110 * Math.cos(a)).toFixed(1)} y2={(150 + 110 * Math.sin(a)).toFixed(1)} /> })}
                  <path className="shape" d={hexPath(grown ? r.scores : ZERO)} />
                  {TYPE_ORDER.map((t, i) => {
                    const a = (-90 + i * 60) * Math.PI / 180, rr = 110 * (r.scores[t] ?? 0) / 100
                    return <g key={t}>
                      <circle className={`pt ${picked === t ? 'sel' : ''}`} r="5" cx={(150 + rr * Math.cos(a)).toFixed(1)} cy={(150 + rr * Math.sin(a)).toFixed(1)} />
                      <text className={picked === t ? 'sel' : ''} textAnchor="middle" x={(150 + 136 * Math.cos(a)).toFixed(1)} y={(154 + 136 * Math.sin(a)).toFixed(1)}>{TYPES[t].name}</text>
                    </g>
                  })}
                </svg>
              </div>
            </div>

            <div className="card" style={{ marginTop: 20 }}>
              <div className="scores">
                <div><h3 style={{ marginBottom: 6 }}>{tr('Your six interest scores', 'आपके छह रुचि स्कोर')}</h3><p className="note" style={{ marginBottom: 12 }}>{tr('Out of 100. Select one to read what it means.', '100 में से। किसी एक को चुनकर उसका मतलब पढ़ें।')}</p>
                  <div className="legend">{order.map((t) => (
                    <button key={t} type="button" aria-pressed={picked === t} onClick={() => setPicked(t)}>
                      <span>{TYPES[t].name}</span><i><b style={{ width: grown ? `${r.scores[t] ?? 0}%` : 0 }} /></i><em>{Math.round(r.scores[t] ?? 0)}</em>
                    </button>))}</div></div>
                <div className="type-panel" aria-live="polite">
                  <h4>{TYPES[picked].name}, {tr(`${Math.round(r.scores[picked] ?? 0)} of 100`, `100 में से ${Math.round(r.scores[picked] ?? 0)}`)}</h4>
                  <p>{TYPES[picked].description}</p>
                  <p style={{ marginTop: 8 }}>{lang === 'hi' ? <><b style={{ color: 'var(--text)' }}>{TYPES[picked].field}</b> की ओर इशारा करता है।</> : <>Points to <b style={{ color: 'var(--text)' }}>{TYPES[picked].field.toLowerCase()}</b>.</>}</p>
                </div>
              </div>
            </div>

            <section className="r-sec">
              <div className="sec-head"><span className="eyebrow">{tr('Your strengths', 'आपकी ताक़त')}</span><h2>{tr('What you enjoy, and the skills that go with it', 'आपको क्या पसंद है, और उससे जुड़े कौशल')}</h2></div>
              <div className="grid g3">{top.map((t, i) => (
                <article key={t} className="card strength rv" style={{ ['--d' as string]: `${i * 80}ms` }}>
                  <IconTile name={TYPES[t].icon} /><span className="rank">#{i + 1}, {tr(`${Math.round(r.scores[t] ?? 0)} of 100`, `100 में से ${Math.round(r.scores[t] ?? 0)}`)}</span>
                  <h3>{tr(`${TYPES[t].name}, the ${TYPES[t].short.toLowerCase()}`, `${TYPES[t].name}: ${TYPES[t].short}`)}</h3><p>{lang === 'hi' ? TYPES[t].description : r.top_types.find((x) => x.code === t)?.description ?? TYPES[t].description}</p>
                  <p style={{ color: 'var(--text)', fontWeight: 600, fontSize: '.86rem' }}>{tr('Skills to build', 'बढ़ाने लायक़ कौशल')}</p>
                  <div className="chips-s">{TYPES[t].skills.map((s) => <span key={s} className="tag">{s}</span>)}</div>
                </article>))}</div>
            </section>

            <section className="r-sec">
              <div className="sec-head"><span className="eyebrow">{tr('Careers that fit', 'मेल खाते करियर')}</span><h2>{tr('Your best matches', 'आपके सबसे अच्छे मेल')}</h2><p className="lede">{tr("Ranked by how closely each career's interest code matches your scores (fit out of 100).", 'हर करियर का रुचि कोड आपके स्कोर से कितना मिलता है, उसके क्रम में (100 में से मेल)।')}</p></div>
              {careers.loading && <Loading>{tr('Matching careers…', 'करियर मिलाए जा रहे हैं…')}</Loading>}
              {careers.error && <Alert onRetry={careers.retry}>{careers.error}</Alert>}
              <div className="grid g3">{best.map((c, i) => {
                const shared = [...c.riasec].filter((x) => top.includes(x as TypeCode)) as TypeCode[]
                const liked = subjRows.filter((x) => x[3].some((z) => c.streams.includes(z))).map((x) => g.subjectName(x[0], x[1]))
                return (
                  <article key={c.id} className="card hover match rv" style={{ ['--d' as string]: `${(i % 3) * 70}ms` }}>
                    <div className="top"><IconTile name={careerIcon(c.id, c.riasec)} soft /><div><h3>{g.careerName(c.id, c.name)}</h3><span className="note">{TYPES[c.riasec[0] as TypeCode]?.field}</span></div><span className="fit" title={tr('Fit out of 100', '100 में से मेल')}>{c.f}</span></div>
                    <ul className="why">
                      {shared.length > 0 && <li><Icon name="check" />{tr(`Matches your ${shared.map((x) => TYPES[x].name).join(' and ')} interests`, `आपकी ${shared.map((x) => TYPES[x].name).join(' और ')} रुचियों से मेल खाता है`)}</li>}
                      {liked.length ? <li><Icon name="check" />{tr(`Builds on ${liked.slice(0, 2).join(' and ')}`, `${liked.slice(0, 2).join(' और ')} पर आधारित`)}</li> : <li><Icon name="flag" />{tr(`Usually needs ${c.streams.map(g.streamName).join(' or ')}`, `आम तौर पर ${c.streams.map(g.streamName).join(' या ')} चाहिए`)}</li>}
                    </ul>
                    <div className="acts"><Link className="link" to={`/advisor?career=${encodeURIComponent(c.id)}`}>{tr('Career details', 'करियर विवरण')} <Icon name="arrow" /></Link><Link className="link" to="/profile" state={{ interest: c.name }}>{tr('Get advice', 'सलाह पाएँ')} <Icon name="arrow" /></Link></div>
                  </article>)
              })}</div>
            </section>

            <section className="r-sec">
              <div className="sec-head"><span className="eyebrow">{tr('Streams', 'स्ट्रीम')}</span><h2>{tr('Which stream suits you', 'कौन-सी स्ट्रीम आपके लिए सही है')}</h2><p className="lede">{tr(`Worked out from your six scores, plus ${SUBJECT_BONUS} points for each favourite subject in a stream.`, `आपके छह स्कोर से, और किसी स्ट्रीम के हर पसंदीदा विषय के लिए ${SUBJECT_BONUS} अंक जोड़कर निकाला गया।`)}</p></div>
              {finderBest && finderBest !== streamRank[0].st && (
                <p className="note box" role="note" style={{ marginBottom: 16 }}>
                  {tr(`Your Stream Finder suggested ${g.streams[finderBest]?.name}. The two look at different things: the Stream Finder weighs your subjects, Maths comfort and plans; this profile weighs what kind of work you enjoy. When they differ, choose the stream whose subjects you enjoy and can score well in, and talk it over with a teacher.`,
                    `आपके स्ट्रीम फ़ाइंडर ने ${g.streams[finderBest]?.name} सुझाई थी। दोनों अलग चीज़ें देखते हैं: स्ट्रीम फ़ाइंडर आपके विषय, गणित में सहजता और योजना देखता है; यह प्रोफ़ाइल देखती है कि आपको कैसा काम पसंद है। अलग नतीजे हों तो वह स्ट्रीम चुनें जिसके विषय आपको पसंद हों और जिनमें आप अच्छे अंक ला सकें, और किसी शिक्षक से बात करें।`)}
                </p>)}
              <div className="grid g2">{streamRank.map(({ st, sc, likes }, i) => {
                const s = st
                return (
                  <article key={s} className="card stream-card rv" style={{ ['--d' as string]: `${i * 80}ms` }}>
                    <span className={`tag ${i ? '' : 'grad'}`}>{i ? tr('Also a good fit', 'यह भी अच्छा मेल') : tr('Best fit', 'सबसे अच्छा मेल')}</span>
                    <h3 style={{ marginTop: 12 }}>{g.streams[st]?.name ?? s}</h3>
                    <div className="bar"><b style={{ width: `${sc}%` }} /></div>
                    <p className="note">{tr(`Stream score ${sc} of 100.`, `स्ट्रीम स्कोर 100 में से ${sc}।`)} {g.streams[st]?.note}</p>
                    {likes > 0 && <p className="note" style={{ marginTop: 8, color: 'var(--text)' }}>{tr(`${likes} of your favourite subjects ${likes > 1 ? 'belong' : 'belongs'} here.`, `आपके ${likes} पसंदीदा विषय इसी स्ट्रीम के हैं।`)}</p>}
                  </article>)
              })}</div>
            </section>

            <section className="r-sec">
              <div className="sec-head"><span className="eyebrow">{tr('Room to grow', 'आगे बढ़ने की जगह')}</span><h2>{tr("Areas you've explored less", 'जिन क्षेत्रों को आपने कम आज़माया है')}</h2><p className="lede">{tr("Your two lowest scores. They aren't weaknesses, just areas you haven't enjoyed much yet. Trying them is the best way to be sure.", 'आपके दो सबसे कम स्कोर। ये कमज़ोरी नहीं हैं, बस ऐसे क्षेत्र हैं जो अभी तक आपको ज़्यादा पसंद नहीं आए। पक्का जानने के लिए इन्हें आज़माएँ।')}</p></div>
              <div className="grid g2">{low.map((t) => (
                <article key={t} className="card explore-card rv"><IconTile name={TYPES[t].icon} soft /><div><h3>{TYPES[t].name}, {tr(`${Math.round(r.scores[t] ?? 0)} of 100`, `100 में से ${Math.round(r.scores[t] ?? 0)}`)}</h3><p style={{ marginTop: 6 }}>{TYPES[t].explore}</p></div></article>
              ))}</div>
            </section>

            <section className="r-sec">
              <div className="sec-head"><span className="eyebrow">{tr('Next steps', 'अगले क़दम')}</span><h2>{tr('What to do now', 'अब क्या करें')}</h2></div>
              <ol className="next">
                <li><Link className="card" to="/profile" state={best[0] ? { interest: best[0].name } : undefined}><span><b>{best[0] ? tr(`Get advice for ${best[0].name}`, `${g.careerName(best[0].id, best[0].name)} के लिए सलाह पाएँ`) : tr('Get advice', 'सलाह पाएँ')}</b><small>{tr('Careers, the best colleges across India, exams and scholarships, with reasons.', 'करियर, पूरे भारत के सबसे अच्छे कॉलेज, परीक्षाएँ और छात्रवृत्ति, कारणों के साथ।')}</small></span><Icon name="arrow" className="go" /></Link></li>
                <li><Link className="card" to="/advisor"><span><b>{tr('Compare all careers', 'सभी करियर की तुलना करें')}</b><small>{tr('Sorted by your fit, with streams, exams and skills.', 'आपके मेल के क्रम में, स्ट्रीम, परीक्षाओं और कौशल के साथ।')}</small></span><Icon name="arrow" className="go" /></Link></li>
                {profile?.stage === 'after10'
                  ? <li><Link className="card" to="/stream"><span><b>{tr('Take the Stream Finder', 'स्ट्रीम फ़ाइंडर दें')}</b><small>{tr('A 2-minute check: Science, Commerce, Arts or Vocational.', '2 मिनट की जाँच: विज्ञान, वाणिज्य, कला या व्यावसायिक।')}</small></span><Icon name="arrow" className="go" /></Link></li>
                  : <li><Link className="card" to="/scholarships"><span><b>{tr('Check scholarships', 'छात्रवृत्ति देखें')}</b><small>{tr('Central schemes you may qualify for.', 'केंद्र की योजनाएँ जिनके लिए आप योग्य हो सकते हैं।')}</small></span><Icon name="arrow" className="go" /></Link></li>}
                <li><Link className="card" to="/resources"><span><b>{tr('Start building your skills', 'अपने कौशल बढ़ाना शुरू करें')}</b><small>{tr('Free official courses and textbooks.', 'मुफ़्त सरकारी कोर्स और किताबें।')}</small></span><Icon name="arrow" className="go" /></Link></li>
              </ol>
            </section>
          </div>
        </div>
      </section>
    </div>
  )
}
