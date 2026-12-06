import { useEffect, useState } from 'react'
import { api, type Scholarship } from '../api'
import { Alert, Field, Loading, PageHead, ScholarshipCard, Select, useTitle } from '../components/ui'
import { useLoad } from '../useLoad'
import { useLang } from '../i18n'
import { CATEGORIES, GENDERS, localise, parseRupees } from './Profile'

export default function Scholarships() {
  const { lang, t } = useLang()
  const hi = lang === 'hi'
  useTitle(t('Scholarships', 'छात्रवृत्ति'))
  const states = useLoad(api.states, 'states')
  const [f, setF] = useState({ state: '', level: '', category: '', gender: '', income: '' })
  const [income, setIncome] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setIncome(f.income), 400)
    return () => clearTimeout(timer)
  }, [f.income])

  // POST, so category, gender and income never appear in a web address.
  const { data, error, loading, retry } = useLoad<Scholarship[]>(async (signal) => api.matchScholarships({
    state: f.state || undefined,
    level: f.level || undefined,
    category: f.category || undefined,
    gender: f.gender || undefined,
    family_income_inr: parseRupees(income, hi),
  }, signal), JSON.stringify([f.state, f.level, f.category, f.gender, income]))

  return (
    <div className="pg-scholarships">
      <PageHead eyebrow={t('Scholarships', 'छात्रवृत्ति')} title={hi ? <>छात्रवृत्तियाँ <span className="grad-text">जिनके आप योग्य हो सकते हैं।</span></> : <>Scholarships <span className="grad-text">you may qualify for.</span></>}
        lede={t('Central government schemes, checked against official sources. Add your level, and optionally category and gender, to see only the ones meant for you. These details are used for this search and not saved.', 'केंद्र सरकार की योजनाएँ, आधिकारिक स्रोतों से जाँची गईं। अपना स्तर, और चाहें तो वर्ग और लिंग जोड़ें, ताकि सिर्फ़ आपके लिए बनी योजनाएँ दिखें। ये जानकारी सिर्फ़ इस खोज के लिए है, सेव नहीं होती।')}
        art={[['award', 100, 80, 20, ''], ['coin', 64, 232, 124, 't'], ['cap', 56, 24, 170, '']]} />
      <section className="light page-body">
        <div className="wrap">
          {states.error && <Alert onRetry={states.retry}>{states.error}</Alert>}
          <div className="card filters">
            <Field label={t('State', 'राज्य')}><Select value={f.state} onChange={(state) => setF({ ...f, state })} empty={t('Any state', 'कोई भी राज्य')} options={(states.data ?? []).map((s) => [s.code, s.name])} /></Field>
            <Field label={t('You will study', 'आप पढ़ेंगे')}><Select value={f.level} onChange={(level) => setF({ ...f, level })} empty={t('Anything', 'कुछ भी')} options={[['class11', t('Class 11 or 12', 'कक्षा 11 या 12')], ['diploma', t('Diploma', 'डिप्लोमा')], ['ug', t('Degree (UG)', 'डिग्री (UG)')], ['pg', t('Postgraduate', 'स्नातकोत्तर')]]} /></Field>
            <Field label={t('Category', 'वर्ग')}><Select value={f.category} onChange={(category) => setF({ ...f, category })} empty={t('Prefer not to say', 'नहीं बताना चाहते')} options={localise(CATEGORIES, hi)} /></Field>
            <Field label={t('Gender', 'लिंग')}><Select value={f.gender} onChange={(gender) => setF({ ...f, gender })} empty={t('Prefer not to say', 'नहीं बताना चाहते')} options={localise(GENDERS, hi)} /></Field>
            <Field label={t('Family income a year (₹)', 'सालाना पारिवारिक आय (₹)')}><input className="input" inputMode="numeric" autoComplete="off" value={f.income} onChange={(e) => setF({ ...f, income: e.target.value })} /></Field>
          </div>
          {error && <Alert onRetry={retry}>{error}</Alert>}
          {loading && <Loading>{t('Matching schemes…', 'योजनाएँ मिलाई जा रही हैं…')}</Loading>}
          {data && !loading && !error && (
            <>
              <p role="status" className="count">{data.length === 0 ? t('No schemes match these details.', 'इस जानकारी से कोई योजना मेल नहीं खाती।') : t(`${data.length} scheme${data.length === 1 ? '' : 's'} to check`, `देखने के लिए ${data.length} योजनाएँ`)}</p>
              {(!f.category || !f.gender) && (
                <p className="note box more-schemes">{t('Some schemes are only for a category (SC, ST, OBC, EWS, minority) or only for girls. Choose your category and gender above to see those too.', 'कुछ योजनाएँ सिर्फ़ किसी वर्ग (SC, ST, OBC, EWS, अल्पसंख्यक) या सिर्फ़ लड़कियों के लिए हैं। उन्हें भी देखने के लिए ऊपर अपना वर्ग और लिंग चुनें।')}</p>)}
              <h2 className="sr">{t('Matching scholarships', 'मेल खाती छात्रवृत्तियाँ')}</h2>
              <ul className="list-reset" style={{ display: 'grid', gap: 16 }}>{data.map((s) => <ScholarshipCard key={s.id} s={s} />)}</ul>
            </>
          )}
          <p className="note box" style={{ marginTop: 26 }}>{t('Your state has its own scholarships too. Many are on the ', 'आपके राज्य की अपनी छात्रवृत्तियाँ भी हैं। कई ')}<a href="https://scholarships.gov.in" target="_blank" rel="noreferrer">{t('National Scholarship Portal', 'राष्ट्रीय छात्रवृत्ति पोर्टल')}</a>{t("; others are on your state's own scholarship website.", ' पर हैं; बाक़ी आपके राज्य की अपनी छात्रवृत्ति वेबसाइट पर।')}</p>
          <p className="note box" style={{ marginTop: 12 }}>{t('Income limits and dates change. Always check the official portal before you apply. Scheme details are shown in English, as published.', 'आय सीमा और तारीख़ें बदलती रहती हैं। आवेदन से पहले हमेशा आधिकारिक पोर्टल देखें। योजनाओं का विवरण अंग्रेज़ी में है, जैसा प्रकाशित हुआ है।')}</p>
        </div>
      </section>
    </div>
  )
}
