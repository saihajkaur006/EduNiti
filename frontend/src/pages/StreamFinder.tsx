import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import Flow, { type Answers, type Option, type Step } from '../components/Flow'
import { IconTile, PageHead, useTitle } from '../components/ui'
import type { IconName } from '../components/icons'
import { CAREER_HI, type StreamCode } from '../guide'
import { useGuide, useLang } from '../i18n'
import { draft, useStore } from '../store'
import { useLoad } from '../useLoad'

/* A short, rule-based check for students choosing a stream after Class 10. Every option adds points to the
   streams it relates to, and the result shows exactly where each point came from. It runs in the browser. */

type Points = Partial<Record<StreamCode, number>>
const ST: StreamCode[] = ['science', 'commerce', 'arts', 'vocational']
// [id, English, icon, points, Hindi]
const SUBJ: [string, string, IconName, Points, string][] = [
  ['maths', 'Maths', 'calc', { science: 2, commerce: 2 }, 'गणित'], ['physchem', 'Physics and Chemistry', 'atom', { science: 3 }, 'भौतिकी और रसायन'],
  ['biology', 'Biology', 'leaf', { science: 3 }, 'जीव विज्ञान'], ['social', 'Social Science', 'landmark', { arts: 3 }, 'सामाजिक विज्ञान'],
  ['english', 'English', 'book', { arts: 2 }, 'अंग्रेज़ी'], ['languages', 'Hindi and other languages', 'chat', { arts: 2 }, 'हिन्दी और अन्य भाषाएँ'],
  ['computers', 'Computers', 'cpu', { science: 1, vocational: 2 }, 'कंप्यूटर'], ['art', 'Drawing and Art', 'palette', { arts: 2, vocational: 1 }, 'ड्रॉइंग और कला'],
  ['pe', 'Physical Education', 'ball', {}, 'शारीरिक शिक्षा'],
]
type PtsOption = Option & { pts: Points; hi: string; descHi?: string; like?: string }
const EXCITE: PtsOption[] = [
  { v: 'tech', label: 'Building machines and technology', hi: 'मशीनें और तकनीक बनाना', icon: 'cpu', pts: { science: 2, vocational: 2 }, like: 'RI' },
  { v: 'health', label: 'Treating patients and health', hi: 'मरीज़ों का इलाज और स्वास्थ्य', icon: 'heart', pts: { science: 3 }, like: 'SI' },
  { v: 'business', label: 'Running a business, handling money', hi: 'व्यवसाय चलाना, पैसा संभालना', icon: 'briefcase', pts: { commerce: 3 }, like: 'EC' },
  { v: 'society', label: 'Law, society and writing', hi: 'क़ानून, समाज और लेखन', icon: 'scale', pts: { arts: 3 }, like: 'SAE' },
  { v: 'design', label: 'Designing and creating', hi: 'डिज़ाइन करना और बनाना', icon: 'palette', pts: { arts: 2, vocational: 1 }, like: 'A' },
  { v: 'skill', label: 'Learning a trade and working soon', hi: 'कोई हुनर सीखकर जल्दी काम शुरू करना', icon: 'wrench', pts: { vocational: 3 }, like: 'R' },
]
const LEARN: PtsOption[] = [
  { v: 'exp', label: 'Experiments and solving problems', hi: 'प्रयोग और सवाल हल करना', icon: 'flask', pts: { science: 2 }, like: 'I' },
  { v: 'cases', label: 'Numbers and real business examples', hi: 'संख्याएँ और व्यापार के असली उदाहरण', icon: 'chart', pts: { commerce: 2 }, like: 'CE' },
  { v: 'read', label: 'Reading, discussing and debating', hi: 'पढ़ना, चर्चा और वाद-विवाद', icon: 'book', pts: { arts: 2 }, like: 'AS' },
  { v: 'hands', label: 'Hands-on practice', hi: 'हाथ से अभ्यास', icon: 'wrench', pts: { vocational: 2 }, like: 'R' },
]
const TIME: PtsOption[] = [
  { v: 'soon', label: 'I want to start earning in 2 to 3 years', hi: 'मैं 2 से 3 साल में कमाना शुरू करना चाहता/चाहती हूँ', desc: 'A diploma or skill course', descHi: 'डिप्लोमा या कौशल कोर्स', icon: 'timer', pts: { vocational: 3 } },
  { v: 'degree', label: 'A degree after Class 12 is fine', hi: 'कक्षा 12 के बाद डिग्री ठीक है', desc: '3 to 4 more years', descHi: '3 से 4 साल और', icon: 'school', pts: {} },
  { v: 'long', label: 'I am happy to study 5+ years', hi: 'मैं 5 साल से ज़्यादा पढ़ने को तैयार हूँ', desc: 'For example, to become a doctor', descHi: 'जैसे डॉक्टर बनने के लिए', icon: 'award', pts: { science: 1 } },
]
function buildSteps(hi: boolean): Step[] {
  const t = (en: string, h: string) => (hi ? h : en)
  const opts = (list: PtsOption[]): Option[] => list.map((o) => ({ ...o, label: hi ? o.hi : o.label, desc: hi ? o.descHi : o.desc }))
  const you = t('You', 'आप'), plans = t('Plans', 'योजना')
  const marks: Option[] = [
    { v: '90', label: t('90% or more', '90% या ज़्यादा'), icon: 'star' }, { v: '75', label: t('75 to 90%', '75 से 90%'), icon: 'chart' },
    { v: '60', label: t('60 to 75%', '60 से 75%'), icon: 'chart' }, { v: 'lt60', label: t('Below 60%', '60% से कम'), icon: 'chart' },
    { v: 'na', label: t('Prefer not to say', 'नहीं बताना चाहते'), icon: 'lock' },
  ]
  return [
    { id: 'subjects', section: you, type: 'multi', min: 1, max: 3, short: t('Favourite subjects', 'पसंदीदा विषय'), title: t('Which Class 9 and 10 subjects do you enjoy most?', 'कक्षा 9 और 10 के कौन-से विषय आपको सबसे ज़्यादा पसंद हैं?'), help: t('Pick up to three.', 'तीन तक चुनें।'), options: SUBJ.map(([v, label, icon, , h]) => ({ v, label: hi ? h : label, icon })) },
    { id: 'maths', section: you, type: 'scale', short: t('Maths comfort', 'गणित में सहजता'), title: t('How do you feel about Maths?', 'गणित के बारे में आप कैसा महसूस करते हैं?'), help: t('Science and Commerce both use a lot of it.', 'विज्ञान और वाणिज्य दोनों में इसका बहुत इस्तेमाल होता है।'),
      labels: hi ? { 1: 'मैं इससे बचता/बचती हूँ', 2: 'मेरे लिए कठिन है', 3: 'ठीक है', 4: 'मैं इसमें अच्छा/अच्छी हूँ', 5: 'मुझे बहुत पसंद है' } : { 1: 'I avoid it', 2: 'It is hard for me', 3: 'It is okay', 4: 'I am good at it', 5: 'I love it' } },
    { id: 'excite', section: you, type: 'choice', layout: 'tall three', short: t('Most exciting', 'सबसे रोमांचक'), title: t('Which of these sounds most exciting?', 'इनमें से सबसे रोमांचक क्या लगता है?'), options: opts(EXCITE) },
    { id: 'learn', section: you, type: 'choice', short: t('How you learn', 'आप कैसे सीखते हैं'), title: t('How do you learn best?', 'आप सबसे अच्छा कैसे सीखते हैं?'), options: opts(LEARN) },
    { id: 'time', section: plans, type: 'choice', short: t('Study plans', 'पढ़ाई की योजना'), title: t('How long would you like to study after school?', 'स्कूल के बाद आप कितने साल पढ़ना चाहेंगे?'), options: opts(TIME) },
    { id: 'marks', section: plans, type: 'choice', short: t('Recent marks', 'हाल के अंक'), title: t('Roughly what did you score in your last exams?', 'पिछली परीक्षाओं में आपके लगभग कितने अंक आए?'), help: t('This does not change your result. It only adds a note if a stream usually expects high marks.', 'इससे आपका नतीजा नहीं बदलता। अगर किसी स्ट्रीम में आम तौर पर ज़्यादा अंक चाहिए, तो बस एक नोट जुड़ जाता है।'), options: marks },
    { id: 'dream', section: plans, type: 'text', optional: true, max: 50, short: t('Career in mind', 'मन में करियर'), title: t('Is there a career you already have in mind?', 'क्या आपके मन में पहले से कोई करियर है?'), help: t('Optional. If it is in our list, we will tell you which stream it usually needs.', 'वैकल्पिक। अगर यह हमारी सूची में है, तो हम बताएँगे कि इसके लिए आम तौर पर कौन-सी स्ट्रीम चाहिए।'), placeholder: t('e.g. Doctor, Lawyer, Designer', 'जैसे डॉक्टर, वकील, डिज़ाइनर'),
      validate: (v) => (/^[\p{L}\p{M} ().&'-]*$/u.test(v) ? '' : t('Please use letters only.', 'कृपया सिर्फ़ अक्षर लिखें।')) },
    { id: 'review', section: t('Review', 'समीक्षा'), type: 'review', title: t('Check your answers', 'अपने जवाब जाँचें'), help: t('Change anything, then see your stream.', 'जो चाहें बदलें, फिर अपनी स्ट्रीम देखें।') },
  ]
}

/** Results keep English reasons (they are also saved to accounts); show them in Hindi when asked. */
function reasonHi(reason: string): string {
  const all: PtsOption[] = [...EXCITE, ...LEARN, ...TIME]
  const subj = SUBJ.find((x) => reason === `You enjoy ${x[1]}`)
  if (subj) return `आपको ${subj[4]} पसंद है`
  const fixed: Record<string, string> = { 'You are comfortable with Maths': 'आप गणित में सहज हैं', 'Maths is okay for you': 'गणित आपके लिए ठीक है', 'You prefer less Maths': 'आप कम गणित पसंद करते हैं' }
  if (fixed[reason]) return fixed[reason]
  const [label, rest] = reason.split(': ')
  const o = all.find((x) => x.label === rest)
  const head: Record<string, string> = { 'Most exciting': 'सबसे रोमांचक', 'How you learn': 'आप कैसे सीखते हैं', 'Study plans': 'पढ़ाई की योजना' }
  return o && head[label] ? `${head[label]}: ${o.hi}` : reason
}

export interface StreamResult { pts: Record<StreamCode, number>; why: [string, StreamCode, number][]; order: StreamCode[]; max: number; dream: string; marks: string; at: number
  /** Interest letters (RIASEC) from the "most exciting" and "how you learn" answers, used to order careers. */
  like?: Record<string, number> }

export function scoreStream(a: Answers): StreamResult {
  const pts: Record<StreamCode, number> = { science: 0, commerce: 0, arts: 0, vocational: 0 }
  const why: [string, StreamCode, number][] = []
  const add = (p: Points, reason: string) => (Object.entries(p) as [StreamCode, number][]).forEach(([k, v]) => { if (v) { pts[k] += v; why.push([reason, k, v]) } })
  for (const s of (a.subjects as string[] | undefined) ?? []) { const x = SUBJ.find((y) => y[0] === s); if (x) add(x[3], `You enjoy ${x[1]}`) }
  const m = a.maths as number | undefined
  if (m && m >= 4) add({ science: 2, commerce: 1 }, 'You are comfortable with Maths')
  else if (m === 3) add({ commerce: 1 }, 'Maths is okay for you')
  else if (m) add({ arts: 2, vocational: 1 }, 'You prefer less Maths')
  for (const [id, opts, label] of [['excite', EXCITE, 'Most exciting'], ['learn', LEARN, 'How you learn'], ['time', TIME, 'Study plans']] as const) {
    const o = opts.find((x) => x.v === a[id]); if (o) add(o.pts, `${label}: ${o.label}`)
  }
  const like: Record<string, number> = {}
  for (const [id, opts, w] of [['excite', EXCITE, 2], ['learn', LEARN, 1]] as const) {
    const o = opts.find((x) => x.v === a[id]); [...(o?.like ?? '')].forEach((c, i) => { like[c] = (like[c] ?? 0) + (i ? w / 2 : w) })
  }
  const order = [...ST].sort((x, y) => pts[y] - pts[x])
  return { pts, why, order, max: Math.max(...Object.values(pts)), dream: String(a.dream ?? '').trim(), marks: String(a.marks ?? ''), at: Date.now(), like }
}

export default function StreamFinder() {
  const { lang, t } = useLang()
  const g = useGuide()
  useTitle(t('Stream Finder', 'स्ट्रीम फ़ाइंडर'))
  const { user } = useStore()
  const [params, setParams] = useSearchParams()
  const saved = draft.load<StreamResult | Record<string, never>>('eduniti.stream')
  const [result, setResult] = useState<StreamResult | null>(() => (params.get('view') === 'result' && 'order' in saved ? saved as StreamResult : null))
  const [answers, setAnswers] = useState<Answers>(() => draft.load<Answers>('eduniti.streamDraft'))
  const change = (a: Answers) => { setAnswers(a); draft.save(a, 'eduniti.streamDraft') }
  useEffect(() => { if (result) window.scrollTo?.({ top: 0, behavior: 'smooth' }) }, [result])
  const canFinish = (a: Answers) => (!(a.subjects as string[] | undefined)?.length || !a.maths || !a.excite || !a.learn || !a.time || !a.marks) ? t('Please answer every question except the last one.', 'कृपया आख़िरी को छोड़कर हर सवाल का जवाब दें।') : ''

  return (
    <div className="pg-stream">
      <PageHead crumbs={[[t('Career Advisor', 'करियर सलाहकार'), '/advisor'], [t('Assessments', 'आकलन'), '/assessments'], [t('Stream Finder', 'स्ट्रीम फ़ाइंडर')]]}
        title={result ? <>{t('Your stream:', 'आपकी स्ट्रीम:')} <span className="grad-text">{result.order.filter((s) => result.pts[s] === result.max).map((s) => g.streams[s].name).join(t(' or ', ' या '))}</span></> : lang === 'hi' ? <>स्ट्रीम <span className="grad-text">फ़ाइंडर</span></> : <>Stream <span className="grad-text">Finder</span></>}
        lede={result ? t('Here is how your answers add up, and what that stream leads to.', 'यहाँ देखें आपके जवाब कैसे जुड़ते हैं, और वह स्ट्रीम किस ओर ले जाती है।') : t('Seven quick questions for students choosing a stream after Class 10. About 2 minutes.', 'कक्षा 10 के बाद स्ट्रीम चुनने वाले छात्रों के लिए सात छोटे सवाल। लगभग 2 मिनट।')}
        art={[['route', 96, 90, 20, ''], ['flask', 62, 230, 120, 't'], ['coin', 56, 30, 170, '']]} />
      <section className="light page-body">
        <div className="wrap">
          {result
            ? <StreamResultView r={result} onAgain={() => { change({}); setResult(null); setParams({}, { replace: true }) }} />
            : <Flow steps={buildSteps(lang === 'hi')} answers={answers} onChange={change} canFinish={canFinish} finishLabel={t('See my stream', 'मेरी स्ट्रीम देखें')}
                onFinish={() => { const r = scoreStream(answers); draft.save(r, 'eduniti.stream'); draft.save(null, 'eduniti.streamDraft'); if (user) api.saveStream(r).catch(() => { /* kept in this browser */ }); setResult(r); setParams({ view: 'result' }, { replace: true }) }} />}
        </div>
      </section>
    </div>
  )
}

function StreamResultView({ r, onAgain }: { r: StreamResult; onAgain: () => void }) {
  const { lang, t } = useLang()
  const g = useGuide()
  const STREAM_INFO = g.streams
  const careers = useLoad(api.careers, 'careers')
  const [grown, setGrown] = useState(false)
  useEffect(() => { const t = requestAnimationFrame(() => requestAnimationFrame(() => setGrown(true))); return () => cancelAnimationFrame(t) }, [])
  const tie = r.order.filter((s) => r.pts[s] === r.max)
  const best = r.order[0]
  const q = r.dream.toLowerCase()
  // Whole-word match, so "IAS officer" doesn't match "Bank Officer".
  const words = q.split(/\s+/).filter((w) => w.length > 2)
  const hiName = (id: string) => (CAREER_HI[id] ?? '').toLowerCase()
  const dream = q.length > 2 ? careers.data?.find((c) => c.name.toLowerCase() === q || hiName(c.id).includes(q) || words.every((w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '')}`).test(c.name.toLowerCase()))) : undefined
  // Careers that start from this stream, closest to what the student said excites them first.
  const closeness = (code: string) => [...code.slice(0, 3)].reduce((n, c, i) => n + (r.like?.[c] ?? 0) * (3 - i), 0)
  const leads = (careers.data ?? []).filter((c) => c.streams[0] === best)
    .map((c) => ({ c, n: closeness(c.riasec) })).sort((a, b) => b.n - a.n || a.c.name.localeCompare(b.c.name)).slice(0, 8).map((x) => x.c)
  return (
    <div className="results show">
      <div className="card win">
        <div>
          <span className="eyebrow">{tie.length > 1 ? t('A tie', 'बराबरी') : t('Best fit', 'सबसे अच्छा मेल')}</span>
          <h2>{STREAM_INFO[best].name}</h2>
          <p className="lede" style={{ fontSize: '1rem' }}>{tie.length > 1 ? t('Your answers point equally to more than one stream. Read both and talk them over with a teacher.', 'आपके जवाब एक से ज़्यादा स्ट्रीम की ओर बराबर इशारा करते हैं। दोनों के बारे में पढ़ें और किसी शिक्षक से बात करें।') : STREAM_INFO[best].note}</p>
          {best === 'science' && (r.marks === 'lt60' || r.marks === '60') && <p className="note box" style={{ marginTop: 16 }}>{t("Many schools ask for good marks in Maths and Science for the Science stream. Check your school's admission rules early.", 'कई स्कूल विज्ञान स्ट्रीम के लिए गणित और विज्ञान में अच्छे अंक माँगते हैं। अपने स्कूल के प्रवेश नियम जल्दी देख लें।')}</p>}
          {r.dream && dream && <p className="note box" style={{ marginTop: 16 }}><b style={{ color: 'var(--text)' }}>{g.careerName(dream.id, dream.name)}</b> {t('usually needs', 'के लिए आम तौर पर चाहिए:')} {dream.streams.map((s) => STREAM_INFO[s as StreamCode]?.name ?? s).join(t(' or ', ' या '))}{dream.streams.includes(best) ? t(', which matches your result.', ', जो आपके नतीजे से मेल खाता है।') : t('. That is different from your result, so look at both before you decide.', '। यह आपके नतीजे से अलग है, इसलिए फ़ैसला करने से पहले दोनों को देखें।')}</p>}
          {r.dream && careers.data && !dream && <p className="note box" style={{ marginTop: 16 }}>{lang === 'hi' ? <>&ldquo;{r.dream}&rdquo; अभी हमारी करियर सूची में नहीं है। इसके बारे में सवाल-जवाब में पूछें।</> : <>&ldquo;{r.dream}&rdquo; isn&apos;t in our career list yet. Ask about it in Q&amp;A.</>}</p>}
          <div className="res-actions"><Link className="btn" to="/assessment">{t('Take the Interest Profile', 'रुचि प्रोफ़ाइल दें')}</Link><button type="button" className="btn btn-soft" onClick={onAgain}>{t('Retake', 'दोबारा दें')}</button></div>
        </div>
        <div>
          <h3 style={{ marginBottom: 14 }}>{t('Points for each stream', 'हर स्ट्रीम के अंक')}</h3>
          <div className="bars">{r.order.map((s) => (
            <div key={s} className={tie.includes(s) ? 'top' : ''}><span>{STREAM_INFO[s].name}</span><i><b style={{ width: grown && r.max ? `${r.pts[s] / r.max * 100}%` : 0 }} /></i><em>{r.pts[s]}</em></div>
          ))}</div>
          <p className="note" style={{ marginTop: 14 }}>{t('Each answer adds points to the streams it relates to. Here is where they came from:', 'हर जवाब उससे जुड़ी स्ट्रीम में अंक जोड़ता है। अंक यहाँ से आए:')}</p>
          <ul className="why" style={{ marginTop: 10 }}>{r.why.map(([reason, st, v], i) => <li key={i}><span>{lang === 'hi' ? reasonHi(reason) : reason}</span><b>{STREAM_INFO[st].name} +{v}</b></li>)}</ul>
        </div>
      </div>
      <section className="r-sec">
        <div className="sec-head"><span className="eyebrow">{t('Where it leads', 'यह कहाँ ले जाती है')}</span><h2>{t(`Careers that usually start from ${STREAM_INFO[best].name}`, `${STREAM_INFO[best].name} से आम तौर पर शुरू होने वाले करियर`)}</h2></div>
        <div className="clist">{leads.map((c) => <Link key={c.id} to={`/advisor?career=${encodeURIComponent(c.id)}`}><span className="tag">{g.careerName(c.id, c.name)}</span></Link>)}</div>
      </section>
      <section className="r-sec">
        <div className="sec-head"><span className="eyebrow">{t('Next steps', 'अगले क़दम')}</span><h2>{t('Make the choice with confidence', 'भरोसे के साथ चुनाव करें')}</h2></div>
        <div className="grid g3">
          {([['target', t('Interest Profile', 'रुचि प्रोफ़ाइल'), t('Check which careers fit your interests, not just your subjects.', 'देखें कौन-से करियर आपकी रुचियों से मेल खाते हैं, सिर्फ़ विषयों से नहीं।'), '/assessment'],
            ['compass', t('Explore careers', 'करियर देखें'), t('See streams, exams and skills for each career.', 'हर करियर की स्ट्रीम, परीक्षाएँ और कौशल देखें।'), '/advisor'],
            ['chat', t('Ask a question', 'सवाल पूछें'), t('Unsure about switching streams later? Ask in Q&A.', 'बाद में स्ट्रीम बदलने को लेकर उलझन? सवाल-जवाब में पूछें।'), '/qna']] as const).map(([ic, h, p, to]) => (
            <Link key={to} className="card hover" to={to}><IconTile name={ic} /><h3 style={{ margin: '14px 0 6px' }}>{h}</h3><p className="note">{p}</p></Link>
          ))}
        </div>
      </section>
    </div>
  )
}
