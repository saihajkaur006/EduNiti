import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { api, type Language, type Profile, type Stream } from '../api'
import { Alert, Field, Icon, IconTile, Loading, PageHead, Select, useTitle } from '../components/ui'
import { useLang } from '../i18n'
import { useStore } from '../store'
import { useLoad } from '../useLoad'

export const STREAMS: [string, string][] = [
  ['science', 'Science'], ['commerce', 'Commerce'], ['arts', 'Arts'], ['vocational', 'Vocational'],
]
export const CATEGORIES: [string, string][] = [
  ['general', 'General'], ['ews', 'EWS'], ['obc', 'OBC'], ['sc', 'SC'], ['st', 'ST'], ['minority', 'Minority'],
]
export const GENDERS: [string, string][] = [['female', 'Female'], ['male', 'Male'], ['other', 'Other']]
const APTITUDES: [string, string, string][] = [
  ['analytical', 'Solving problems and maths', 'सवाल हल करना और गणित'], ['creative', 'Creative work', 'रचनात्मक काम'],
  ['people', 'Working with people', 'लोगों के साथ काम'], ['practical', 'Hands-on, practical work', 'हाथ से, व्यावहारिक काम'],
]
/** Hindi labels for the option lists above (shared with the Scholarships page). */
export const OPTION_HI: Record<string, string> = {
  science: 'विज्ञान', commerce: 'वाणिज्य', arts: 'कला', vocational: 'व्यावसायिक',
  general: 'सामान्य', ews: 'EWS', obc: 'OBC', sc: 'SC', st: 'ST', minority: 'अल्पसंख्यक',
  female: 'महिला', male: 'पुरुष', other: 'अन्य',
}
export const localise = (list: [string, string][], hi: boolean): [string, string][] =>
  hi ? list.map(([v, l]) => [v, OPTION_HI[v] ?? l]) : list

interface Mark { subject: string; percent: string }

/** Whole rupees from a text box; undefined if left empty. */
export function parseRupees(text: string, hi = false): number | undefined {
  const t = text.replace(/[,\s₹]/g, '')
  if (!t) return undefined
  if (!/^\d{1,9}$/.test(t)) throw new Error(hi ? 'रक़म पूरे रुपयों में लिखें, जैसे 250000।' : 'Enter amounts as whole rupees, for example 250000.')
  return Number(t)
}

export default function ProfilePage() {
  const { quiz, setResult } = useStore()
  const navigate = useNavigate()
  const { lang, t } = useLang()
  const hi = lang === 'hi'
  useTitle(t('Get my advice', 'मेरी सलाह पाएँ'))
  // A career chosen in the Path Gallery or Dream Career Search arrives as the first interest.
  const wanted = (useLocation().state as { interest?: string } | null)?.interest ?? ''
  const states = useLoad(api.states, 'states')
  const [classLevel, setClassLevel] = useState<'10' | '12'>('12')
  const [state, setState] = useState('')
  const [district, setDistrict] = useState('')
  const [stream, setStream] = useState('')
  const [interests, setInterests] = useState(wanted)
  const [marks, setMarks] = useState<Mark[]>([{ subject: '', percent: '' }, { subject: '', percent: '' }, { subject: '', percent: '' }])
  const [aptitude, setAptitude] = useState<Record<string, number>>({ analytical: 5, creative: 5, people: 5, practical: 5 })
  const [language, setLanguage] = useState<Language>(lang)
  const [category, setCategory] = useState('')
  const [gender, setGender] = useState('')
  const [income, setIncome] = useState('')
  const [budget, setBudget] = useState('')
  const [sending, setSending] = useState(false)
  const [problem, setProblem] = useState('')

  const districts = states.data?.find((s) => s.code === state)?.districts ?? []

  function build(): Profile {
    if (!state) throw new Error(t('Choose your state.', 'अपना राज्य चुनें।'))
    if (classLevel === '12' && !stream) throw new Error(t('Choose the stream you studied in Class 12.', 'कक्षा 12 में पढ़ी गई स्ट्रीम चुनें।'))
    const filled: Record<string, number> = {}
    for (const m of marks) {
      const subject = m.subject.trim()
      if (!subject && !m.percent.trim()) continue
      const percent = Number(m.percent)
      if (!subject || !m.percent.trim() || Number.isNaN(percent) || percent < 0 || percent > 100) {
        throw new Error(t('For each mark, enter a subject and a percentage from 0 to 100.', 'हर अंक के लिए विषय और 0 से 100 के बीच प्रतिशत लिखें।'))
      }
      filled[subject] = percent
    }
    return {
      class_level: classLevel,
      state,
      district: district || undefined,
      interests: interests.split(',').map((i) => i.trim()).filter(Boolean).slice(0, 10),
      ...(quiz ? { riasec: quiz.scores } : { aptitude }),
      ...(classLevel === '12' ? { current_stream: stream as Stream } : { preferred_stream: (stream || undefined) as Stream | undefined }),
      marks: filled,
      language,
      category: category || undefined,
      gender: gender || undefined,
      family_income_inr: parseRupees(income, hi),
      max_annual_fee_inr: parseRupees(budget, hi),
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setProblem('')
    let profile: Profile
    try {
      profile = build()
    } catch (err) {
      setProblem((err as Error).message)
      return
    }
    setSending(true)
    try {
      setResult(await api.recommend(profile))
      navigate('/results')
    } catch (err) {
      setProblem((err as Error).message)
      setSending(false)
    }
  }

  return (
    <div className="pg-profile">
      <PageHead crumbs={[[t('My Plan', 'मेरी योजना')]]} title={t('Get my advice', 'मेरी सलाह पाएँ')}
        lede={quiz
          ? (hi
            ? <>आपकी रुचि प्रोफ़ाइल के नतीजे <b style={{ color: 'var(--text)' }}>{quiz.top_code}</b> के आधार पर। EduNiti साफ़ नियमों से करियर और कॉलेज क्रम में लगाता है, फिर AI उन्हें समझाता है। इसमें कुछ सेकंड लगते हैं।</>
            : <>Using your Interest Profile result <b style={{ color: 'var(--text)' }}>{quiz.top_code}</b>. EduNiti ranks careers and colleges with clear rules, then the AI explains them. It takes a few seconds.</>)
          : (hi
            ? <>बताइए आप अभी कहाँ हैं। अगर आप पहले <Link className="link" to="/assessment">रुचि प्रोफ़ाइल</Link> दें, तो बेहतर मेल मिलेंगे।</>
            : <>Tell us where you are. You'll get better matches if you <Link className="link" to="/assessment">take the Interest Profile</Link> first.</>)}
        art={[['route', 100, 80, 20, ''], ['flag', 64, 232, 124, 't'], ['trend', 56, 24, 170, '']]} />
      <section className="light page-body">
        <div className="wrap advice-layout">
          <div>
            {states.error && <Alert onRetry={states.retry}>{states.error}</Alert>}
            {states.loading && <Loading />}
            {states.data && (
              <form noValidate onSubmit={submit} className="advice-form">
                <fieldset className="card">
                  <legend className="sr">{t('About you', 'आपके बारे में')}</legend>
                  <h2 className="form-h">{t('About you', 'आपके बारे में')}</h2>
                  <div className="field">
                    <span id="class-label">{t('Class you have finished', 'आपने कौन-सी कक्षा पूरी की है')}</span>
                    <div role="radiogroup" aria-labelledby="class-label" className="seg">
                      {(['10', '12'] as const).map((c) => (
                        <label key={c} className="seg-opt">
                          <input type="radio" name="class" className="sr" checked={classLevel === c} onChange={() => { setClassLevel(c); setStream('') }} /> {t('Class', 'कक्षा')} {c}
                        </label>
                      ))}
                    </div>
                  </div>
                  <div className="two">
                    <Field label={t('State', 'राज्य')}>
                      <Select value={state} onChange={(v) => { setState(v); setDistrict('') }} empty={t('Choose a state', 'राज्य चुनें')} options={states.data.map((s) => [s.code, s.name])} />
                    </Field>
                    <Field label={t('District (optional)', 'ज़िला (वैकल्पिक)')}>
                      <Select value={district} onChange={setDistrict} empty={t('Any district', 'कोई भी ज़िला')} options={districts.map((d) => [d, d])} />
                    </Field>
                    <Field label={classLevel === '12' ? t('Your Class 12 stream', 'आपकी कक्षा 12 की स्ट्रीम') : t('Stream you prefer (optional)', 'पसंदीदा स्ट्रीम (वैकल्पिक)')}>
                      <Select value={stream} onChange={setStream} empty={classLevel === '12' ? t('Choose a stream', 'स्ट्रीम चुनें') : t('Not sure yet', 'अभी पक्का नहीं')} options={localise(STREAMS, hi)} />
                    </Field>
                    <Field label={t('Write my advice in', 'मेरी सलाह इस भाषा में लिखें')}>
                      <Select value={language} onChange={(v) => setLanguage(v as Language)} options={[['en', 'English'], ['hi', 'हिन्दी (Hindi)']]} />
                    </Field>
                  </div>
                  <p className="note">{states.data.length > 10
                    ? t(`Colleges from all ${states.data.length} states and union territories, from the government's AISHE directory.`, `सरकार की AISHE सूची से, सभी ${states.data.length} राज्यों और केंद्र शासित प्रदेशों के कॉलेज।`)
                    : t(`EduNiti covers ${states.data.map((s) => s.name).join(' and ')} so far. More states are coming.`, `EduNiti अभी ${states.data.map((s) => s.name).join(' और ')} को कवर करता है। और राज्य आ रहे हैं।`)}</p>
                  <Field label={t('Your interests (optional)', 'आपकी रुचियाँ (वैकल्पिक)')} hint={t('Separate with commas. English words match careers best.', 'कॉमा से अलग करें। अंग्रेज़ी शब्द करियर से सबसे अच्छा मेल खाते हैं।')}>
                    <input className="input" value={interests} onChange={(e) => setInterests(e.target.value)} placeholder={t('computer, business, drawing', 'computer, business, drawing')} maxLength={200} />
                  </Field>
                </fieldset>

                <fieldset className="card">
                  <legend className="sr">{t('Marks (optional)', 'अंक (वैकल्पिक)')}</legend>
                  <h2 className="form-h">{t('Marks', 'अंक')} <small>{t('(optional)', '(वैकल्पिक)')}</small></h2>
                  <div className="marks">
                    {marks.map((m, i) => {
                      const set = (patch: Partial<Mark>) => setMarks(marks.map((x, j) => (j === i ? { ...x, ...patch } : x)))
                      return (
                        <div key={i} className="mark-row">
                          <input className="input" aria-label={t(`Subject ${i + 1}`, `विषय ${i + 1}`)} placeholder={t('Subject', 'विषय')} maxLength={60} value={m.subject} onChange={(e) => set({ subject: e.target.value })} />
                          <input className="input" aria-label={t(`Percent ${i + 1}`, `प्रतिशत ${i + 1}`)} placeholder="%" inputMode="decimal" value={m.percent} onChange={(e) => set({ percent: e.target.value })} />
                        </div>
                      )
                    })}
                    {marks.length < 8 && <button type="button" className="link-btn" style={{ color: 'var(--orange-hi)', justifySelf: 'start' }} onClick={() => setMarks([...marks, { subject: '', percent: '' }])}>{t('Add a subject', 'विषय जोड़ें')}</button>}
                  </div>
                </fieldset>

                {!quiz && (
                  <fieldset className="card">
                    <legend className="sr">{t('How much do you enjoy these?', 'आपको ये कितना पसंद हैं?')}</legend>
                    <h2 className="form-h">{t('How much do you enjoy these?', 'आपको ये कितना पसंद हैं?')}</h2>
                    <div className="two">
                      {APTITUDES.map(([key, label, labelHi]) => (
                        <Field key={key} label={hi ? `${labelHi}: 10 में से ${aptitude[key]}` : `${label}: ${aptitude[key]} out of 10`}>
                          <input type="range" min="0" max="10" className="range" value={aptitude[key]} onChange={(e) => setAptitude({ ...aptitude, [key]: Number(e.target.value) })} />
                        </Field>
                      ))}
                    </div>
                  </fieldset>
                )}

                <details className="card private">
                  <summary>{t('Private details for scholarships (optional)', 'छात्रवृत्ति के लिए निजी जानकारी (वैकल्पिक)')}</summary>
                  <p className="note" style={{ margin: '10px 0 14px' }}>{t("We use these to match scholarships and score fees. They are not saved and are never written into the AI's instructions.", 'इनसे हम छात्रवृत्ति मिलाते हैं और फ़ीस का हिसाब लगाते हैं। ये सेव नहीं होतीं और AI के निर्देशों में कभी नहीं लिखी जातीं।')}</p>
                  <div className="two">
                    <Field label={t('Category', 'वर्ग')}><Select value={category} onChange={setCategory} empty={t('Prefer not to say', 'नहीं बताना चाहते')} options={localise(CATEGORIES, hi)} /></Field>
                    <Field label={t('Gender', 'लिंग')}><Select value={gender} onChange={setGender} empty={t('Prefer not to say', 'नहीं बताना चाहते')} options={localise(GENDERS, hi)} /></Field>
                    <Field label={t('Family income a year (₹)', 'सालाना पारिवारिक आय (₹)')}><input className="input" inputMode="numeric" autoComplete="off" value={income} onChange={(e) => setIncome(e.target.value)} placeholder="250000" /></Field>
                    <Field label={t('Most you can pay in fees a year (₹)', 'सालाना अधिकतम फ़ीस जो दे सकते हैं (₹)')}><input className="input" inputMode="numeric" autoComplete="off" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="50000" /></Field>
                  </div>
                </details>

                {problem && <Alert>{problem}</Alert>}
                <button type="submit" className="btn submit" disabled={sending}>{sending ? t('Preparing your advice…', 'आपकी सलाह तैयार हो रही है…') : t('Get my advice', 'मेरी सलाह पाएँ')}</button>
                {sending && <Loading>{t('Ranking careers and colleges, then writing your steps. This usually takes a few seconds.', 'करियर और कॉलेज क्रम में लगाए जा रहे हैं, फिर आपके क़दम लिखे जाएँगे। आम तौर पर कुछ सेकंड लगते हैं।')}</Loading>}
              </form>
            )}
          </div>
          <div className="advice-side">
            <div className="card">
              <h3>{t("What you'll get", 'आपको क्या मिलेगा')}</h3>
              <ul className="reasons" style={{ marginTop: 12 }}>
                <li><Icon name="check" />{t('A recommended stream or course, with reasons', 'सुझाई गई स्ट्रीम या कोर्स, कारणों के साथ')}</li>
                <li><Icon name="check" />{t('2 to 3 careers ranked for you, each with a roadmap', 'आपके लिए 2 से 3 करियर, हर एक का रोडमैप')}</li>
                <li><Icon name="check" />{t('The best colleges across India for them, scored out of 100, and why', 'उनके लिए पूरे भारत के सबसे अच्छे कॉलेज, 100 में से स्कोर और कारण')}</li>
                <li><Icon name="check" />{t('Entrance exams and scholarships to check', 'देखने लायक़ प्रवेश परीक्षाएँ और छात्रवृत्तियाँ')}</li>
                <li><Icon name="check" />{t('What to do in the next 2 weeks and 3 months', 'अगले 2 हफ़्तों और 3 महीनों में क्या करें')}</li>
              </ul>
            </div>
            {!quiz && <Link className="card hover side-cta" to="/assessment"><IconTile name="target" /><b>{t('Take the Interest Profile first', 'पहले रुचि प्रोफ़ाइल दें')}</b><small className="note">{t('7 minutes. Your matches get much better.', '7 मिनट। आपके मेल काफ़ी बेहतर हो जाते हैं।')}</small></Link>}
          </div>
        </div>
      </section>
    </div>
  )
}
